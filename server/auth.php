<?php

declare(strict_types=1);

/*
  Пользователи, сессия и CSRF.

  Здесь нет JSON-ответов, кроме отказов (send_error): api/register.php, login.php,
  logout.php и session.php только вызывают эти функции. Сессия — единственное место,
  где сервер помнит, кто вошел: user_id и CSRF-токен живут в $_SESSION на сервере,
  а в браузер уходит только случайный идентификатор в cookie.
*/

require_once __DIR__ . '/autochronic.php'; // brand_exists(), AUTHOR_MIN/MAX

const PASSWORD_MIN_LENGTH = 12; // символов
const PASSWORD_MAX_BYTES = 72;  // bcrypt молча отбрасывает все, что длиннее 72 байт
const EMAIL_MAX = 254;
const INTERESTS = ['classic', 'modern', 'electric'];

// Хеш заранее известного пароля. Если email не найден, проверяем пароль против него:
// время ответа не выдает, есть ли такой аккаунт.
const DUMMY_HASH = '$2y$10$DBEHJwEFJfynOT4404moRO1VXdzlnaV7KyFYlgdDnRebvHuG9ztkq';

/* ---------- Сессия ---------- */

// Cookie настраиваем ДО session_start(): после него заголовок уже сформирован.
function start_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }

    // Secure: берем из config.php (в Codespaces true: браузер ходит по HTTPS через прокси,
    // а сам php -S видит обычный HTTP). Заголовку X-Forwarded-Proto не верим: его может
    // прислать кто угодно. Если ключа нет в config, Secure включается только при настоящем HTTPS.
    $configured = load_config()['session']['cookie_secure'] ?? null;
    $secure = is_bool($configured)
        ? $configured
        : (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off');

    session_name('autochronic_sid');
    ini_set('session.use_strict_mode', '1');   // сервер не принимает чужой, придуманный клиентом ID
    ini_set('session.use_only_cookies', '1');  // ID сессии не передается в URL
    session_set_cookie_params([
        'lifetime' => 0,           // до закрытия браузера
        'path' => '/',
        'secure' => $secure,
        'httponly' => true,        // JavaScript не читает cookie
        'samesite' => 'Lax',       // cookie не уходит с межсайтовых POST
    ]);

    session_start();
}

function new_csrf_token(): string
{
    return bin2hex(random_bytes(32));
}

// Токен привязан к сессии. Гость тоже его получает: он нужен уже для входа и регистрации.
function csrf_token(): string
{
    if (!isset($_SESSION['csrf']) || !is_string($_SESSION['csrf'])) {
        $_SESSION['csrf'] = new_csrf_token();
    }

    return $_SESSION['csrf'];
}

// 403 до любых изменений данных, если токен не пришел или не совпал с токеном сессии.
function require_csrf(): void
{
    $sent = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';

    // hash_equals сравнивает за постоянное время
    if (!is_string($sent) || $sent === '' || !hash_equals(csrf_token(), $sent)) {
        send_error(403, 'Недействительный токен защиты. Обновите страницу и повторите');
    }
}

// Только безопасные поля: хеш пароля и служебные данные в ответ не попадают.
function public_user(array $row): array
{
    return [
        'id' => (int) $row['id'],
        'name' => $row['name'],
        'email' => $row['email'],
    ];
}

// Пользователь из сессии. Каждый раз читаем из базы: удаленный аккаунт сразу теряет доступ.
function current_user(PDO $pdo): ?array
{
    $id = $_SESSION['user_id'] ?? null;

    if (!is_int($id)) {
        return null;
    }

    $statement = $pdo->prepare('SELECT id, name, email FROM users WHERE id = :id');
    $statement->execute(['id' => $id]);
    $row = $statement->fetch();

    if ($row === false) {
        unset($_SESSION['user_id']);
        return null;
    }

    return public_user($row);
}

// 401, если не вошли. Вызывается ДО проверки данных и до записи в базу.
function require_login(PDO $pdo): array
{
    $user = current_user($pdo);

    if ($user === null) {
        send_error(401, 'Требуется вход в аккаунт');
    }

    return $user;
}

function login_user(array $user): void
{
    // Новый ID сессии: старый (возможно, подсунутый злоумышленником) перестает работать.
    session_regenerate_id(true);
    $_SESSION['user_id'] = (int) $user['id'];
    $_SESSION['csrf'] = new_csrf_token(); // после входа токен тоже новый
}

function logout_user(): void
{
    $_SESSION = [];

    $params = session_get_cookie_params();
    setcookie(session_name(), '', [
        'expires' => time() - 3600,
        'path' => $params['path'],
        'domain' => $params['domain'],
        'secure' => $params['secure'],
        'httponly' => $params['httponly'],
        'samesite' => $params['samesite'],
    ]);

    session_destroy(); // данные сессии удалены на сервере: старый ID доступа не вернет
}

/* ---------- Пользователи ---------- */

function find_user_by_email(PDO $pdo, string $email): ?array
{
    $statement = $pdo->prepare('SELECT id, name, email, password_hash FROM users WHERE email = :email');
    $statement->execute(['email' => $email]);
    $row = $statement->fetch();

    return $row === false ? null : $row;
}

// Строка → нормализованный email или null. Логин не зависит от регистра и пробелов по краям.
function normalize_email(mixed $value): ?string
{
    if (!is_string($value)) {
        return null;
    }

    $email = mb_strtolower(trim($value));

    if ($email === '' || strlen($email) > EMAIL_MAX || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
        return null;
    }

    return $email;
}

/*
  Проверка регистрации. Возвращает [чистые данные, ошибки по полям].
  Пароль НЕ обрезается trim(): пробелы в начале и конце — часть пароля.
*/
function validate_registration(PDO $pdo, array $input): array
{
    $errors = [];
    $data = [];

    $name = $input['name'] ?? null;

    if (!is_string($name) || trim($name) === '') {
        $errors['name'] = 'Введите имя';
    } else {
        $name = trim($name);
        $length = mb_strlen($name);

        if ($length < AUTHOR_MIN || $length > AUTHOR_MAX) {
            $errors['name'] = sprintf('Имя — от %d до %d символов', AUTHOR_MIN, AUTHOR_MAX);
        } else {
            $data['name'] = $name;
        }
    }

    $email = normalize_email($input['email'] ?? null);

    if ($email === null) {
        $errors['email'] = 'Введите адрес вида name@example.com';
    } else {
        $data['email'] = $email;
    }

    $password = $input['password'] ?? null;

    if (!is_string($password) || $password === '') {
        $errors['password'] = 'Введите пароль';
    } elseif (mb_strlen($password) < PASSWORD_MIN_LENGTH) {
        $errors['password'] = sprintf('Пароль — не менее %d символов', PASSWORD_MIN_LENGTH);
    } elseif (strlen($password) > PASSWORD_MAX_BYTES) {
        // strlen считает байты: русская буква — 2 байта, эмодзи — 4
        $errors['password'] = sprintf('Пароль слишком длинный: не более %d байт (кириллица — 2 байта на букву)', PASSWORD_MAX_BYTES);
    }

    $confirm = $input['password_confirm'] ?? null;

    if (!is_string($confirm) || $confirm === '') {
        $errors['password_confirm'] = 'Повторите пароль';
    } elseif (is_string($password) && !hash_equals($password, $confirm)) {
        $errors['password_confirm'] = 'Пароли не совпадают';
    }

    // Любимая марка необязательна: null допустим, но число должно быть id существующей марки.
    $brandId = $input['brand_id'] ?? null;

    if ($brandId === null) {
        $data['favorite_brand_id'] = null;
    } elseif (!is_int($brandId) || !brand_exists($pdo, $brandId)) {
        $errors['brand_id'] = 'Выберите марку из списка';
    } else {
        $data['favorite_brand_id'] = $brandId;
    }

    $interest = $input['interest'] ?? null;

    if (!is_string($interest) || !in_array($interest, INTERESTS, true)) {
        $errors['interest'] = 'Выберите один из вариантов';
    } else {
        $data['interest'] = $interest;
    }

    if (($input['agreement'] ?? null) !== true) {
        $errors['agreement'] = 'Чтобы продолжить, примите условия использования';
    }

    // Занятый email проверяем последним и только если сам адрес корректен.
    if (!isset($errors['email']) && find_user_by_email($pdo, $data['email']) !== null) {
        $errors['email'] = 'Этот адрес уже зарегистрирован';
    }

    return [$data, $errors];
}

// Возвращает id нового пользователя или null, если email успели занять между проверкой и INSERT.
function create_user(PDO $pdo, array $data, string $password): ?int
{
    $statement = $pdo->prepare(
        'INSERT INTO users (email, name, password_hash, favorite_brand_id, interest)
         VALUES (:email, :name, :password_hash, :favorite_brand_id, :interest)'
    );

    try {
        $statement->execute([
            'email' => $data['email'],
            'name' => $data['name'],
            'password_hash' => password_hash($password, PASSWORD_DEFAULT),
            'favorite_brand_id' => $data['favorite_brand_id'],
            'interest' => $data['interest'],
        ]);
    } catch (PDOException $error) {
        // 1062 — нарушение UNIQUE: UNIQUE-индекс закрывает гонку двух одновременных регистраций.
        if (($error->errorInfo[1] ?? 0) === 1062) {
            return null;
        }

        throw $error;
    }

    return (int) $pdo->lastInsertId();
}
