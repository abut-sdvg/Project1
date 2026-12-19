<?php

declare(strict_types=1);

/*
  Вход.

  POST api/login.php (JSON: email, password)
    → 200 {"user": {id, name, email}, "csrfToken": "<новый>"}; ID сессии и токен заменены
    → 401 {"error": "Неверный email или пароль"} — одно и то же сообщение для неверного
          email и неверного пароля: по ответу нельзя узнать, есть ли такой аккаунт
    → 403 нет верного CSRF-токена
    → 422 email или пароль не переданы или имеют неверный тип
*/

require __DIR__ . '/../server/json.php';
require __DIR__ . '/../server/auth.php';

require_method(['POST']);
start_session();
require_csrf();

$input = read_json_body();
$email = normalize_email($input['email'] ?? null);
$password = $input['password'] ?? null;

$errors = [];
if ($email === null) {
    $errors['email'] = 'Введите адрес вида name@example.com';
}
if (!is_string($password) || $password === '') {
    $errors['password'] = 'Введите пароль';
}
if ($errors !== []) {
    send_error(422, 'Проверьте данные входа', $errors);
}

$user = find_user_by_email(db(), $email);

// Всегда выполняем password_verify, даже если аккаунта нет (см. DUMMY_HASH).
$valid = password_verify($password, $user['password_hash'] ?? DUMMY_HASH)
    && $user !== null
    && strlen($password) <= PASSWORD_MAX_BYTES;

if (!$valid) {
    send_error(401, 'Неверный email или пароль');
}

login_user($user);

send_json(200, ['user' => public_user($user), 'csrfToken' => csrf_token()]);
