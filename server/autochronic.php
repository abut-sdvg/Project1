<?php

declare(strict_types=1);

/*
  Работа с марками и отзывами: чтение, проверка и сохранение.

  Здесь нет ни HTML, ни JSON: функции возвращают обычные массивы PHP.
  api/*.php превращают их в JSON.
*/

const AUTHOR_MIN = 2;
const AUTHOR_MAX = 50;
const REVIEW_TEXT_MIN = 10;
const REVIEW_TEXT_MAX = 500;
const RATING_MIN = 1;
const RATING_MAX = 5;

/* ---------- Марки ---------- */

// Строка из базы → марка для ответа. Имена полей те же, что были в data/cars.json
// (id, brand, founded, icon), поэтому JavaScript на странице почти не менялся.
function format_brand(array $row): array
{
    return [
        'id' => (int) $row['id'],
        'brand' => $row['name'],
        'founded' => (int) $row['founded'],
        'icon' => $row['icon'],
        'reviewsCount' => (int) $row['reviews_count'],
    ];
}

// LEFT JOIN: марки без отзывов тоже попадут в список (с нулём), а не пропадут.
const BRAND_SELECT = '
    SELECT b.id, b.name, b.founded, b.icon, COUNT(r.id) AS reviews_count
    FROM brands AS b
    LEFT JOIN reviews AS r ON r.brand_id = b.id
';

function find_brands(PDO $pdo): array
{
    // Данных пользователя в запросе нет, поэтому prepare() не обязателен.
    $rows = $pdo->query(BRAND_SELECT . ' GROUP BY b.id, b.name, b.founded, b.icon ORDER BY b.id')->fetchAll();

    return array_map('format_brand', $rows);
}

function find_brand(PDO $pdo, int $id): ?array
{
    $statement = $pdo->prepare(BRAND_SELECT . ' WHERE b.id = :id GROUP BY b.id, b.name, b.founded, b.icon');
    $statement->execute(['id' => $id]);
    $row = $statement->fetch();

    return $row === false ? null : format_brand($row);
}

function brand_exists(PDO $pdo, int $id): bool
{
    $statement = $pdo->prepare('SELECT 1 FROM brands WHERE id = :id');
    $statement->execute(['id' => $id]);

    return $statement->fetchColumn() !== false;
}

/* ---------- Отзывы ---------- */

function format_review(array $row): array
{
    return [
        'id' => (int) $row['id'],
        'brandId' => (int) $row['brand_id'],
        'brand' => $row['brand_name'],
        'author' => $row['author'],
        'rating' => (int) $row['rating'],
        'text' => $row['text'],
        'createdAt' => $row['created_at'],
    ];
}

// JOIN двух связанных таблиц: у отзыва есть brand_id, название марки берём из brands.
const REVIEW_SELECT = '
    SELECT r.id, r.brand_id, b.name AS brand_name, r.author, r.rating, r.text, r.created_at
    FROM reviews AS r
    JOIN brands AS b ON b.id = r.brand_id
';

// Последние отзывы; если передан id марки — только о ней.
function find_reviews(PDO $pdo, ?int $brandId = null, int $limit = 20): array
{
    $sql = REVIEW_SELECT;
    $params = [];

    if ($brandId !== null) {
        // :brand_id — именованный параметр. Значение передается отдельно от текста SQL,
        // поэтому строка пользователя не может изменить сам запрос.
        $sql .= ' WHERE r.brand_id = :brand_id';
        $params['brand_id'] = $brandId;
    }

    // LIMIT подставляем числом из кода, а не из запроса пользователя.
    $sql .= ' ORDER BY r.created_at DESC, r.id DESC LIMIT ' . $limit;

    $statement = $pdo->prepare($sql);
    $statement->execute($params);

    return array_map('format_review', $statement->fetchAll());
}

function find_review(PDO $pdo, int $id): ?array
{
    $statement = $pdo->prepare(REVIEW_SELECT . ' WHERE r.id = :id');
    $statement->execute(['id' => $id]);
    $row = $statement->fetch();

    return $row === false ? null : format_review($row);
}

// Есть ли уже точно такой же отзыв (та же марка, автор и текст) — защита от дубликатов.
function review_exists(PDO $pdo, array $review): bool
{
    $statement = $pdo->prepare(
        'SELECT 1 FROM reviews WHERE brand_id = :brand_id AND author = :author AND text = :text LIMIT 1'
    );
    $statement->execute([
        'brand_id' => $review['brand_id'],
        'author' => $review['author'],
        'text' => $review['text'],
    ]);

    return $statement->fetchColumn() !== false;
}

/*
  Проверка данных отзыва на сервере.

  Правила те же, что в форме, но сервер не доверяет браузеру: запрос можно отправить
  из Console, curl или Postman в обход любой проверки на странице.
  Дополнительно два правила, которые знает только сервер: марка должна существовать
  в базе, а такой же отзыв не должен быть опубликован повторно.

  Возвращает [чистые данные, ошибки по полям]. Если ошибок нет, второй элемент — пустой массив.
*/
function validate_review(PDO $pdo, array $input): array
{
    $errors = [];
    $review = [];

    // Автор: строка без пробелов по краям; длина в символах (mb_strlen: кириллица — 2 байта).
    $author = $input['author'] ?? null;

    if (!is_string($author) || trim($author) === '') {
        $errors['author'] = 'Введите имя';
    } else {
        $author = trim($author);
        $length = mb_strlen($author);

        if ($length < AUTHOR_MIN || $length > AUTHOR_MAX) {
            $errors['author'] = sprintf('Имя — от %d до %d символов', AUTHOR_MIN, AUTHOR_MAX);
        } else {
            $review['author'] = $author;
        }
    }

    // Марка: целое число и такая запись должна быть в базе. Список марок знает только сервер.
    $brandId = $input['brand_id'] ?? null;

    if (!is_int($brandId)) {
        $errors['brand_id'] = 'Выберите марку из списка';
    } elseif (!brand_exists($pdo, $brandId)) {
        $errors['brand_id'] = 'Такой марки нет в каталоге';
    } else {
        $review['brand_id'] = $brandId;
    }

    // Оценка: целое число 1–5. Строка "5" или 4.5 не подходят.
    $rating = $input['rating'] ?? null;

    if (!is_int($rating)) {
        $errors['rating'] = 'Выберите оценку';
    } elseif ($rating < RATING_MIN || $rating > RATING_MAX) {
        $errors['rating'] = sprintf('Оценка — от %d до %d', RATING_MIN, RATING_MAX);
    } else {
        $review['rating'] = $rating;
    }

    // Текст отзыва.
    $text = $input['text'] ?? null;

    if (!is_string($text) || trim($text) === '') {
        $errors['text'] = 'Напишите отзыв';
    } else {
        $text = trim($text);
        $length = mb_strlen($text);

        if ($length < REVIEW_TEXT_MIN || $length > REVIEW_TEXT_MAX) {
            $errors['text'] = sprintf('Отзыв — от %d до %d символов', REVIEW_TEXT_MIN, REVIEW_TEXT_MAX);
        } else {
            $review['text'] = $text;
        }
    }

    // Правило только для сервера: повтор того же отзыва (двойная отправка, повторный запрос).
    if ($errors === [] && review_exists($pdo, $review)) {
        $errors['text'] = 'Такой отзыв уже опубликован';
    }

    return [$review, $errors];
}

// Сохраняет проверенный отзыв и возвращает его id.
function insert_review(PDO $pdo, array $review): int
{
    $statement = $pdo->prepare(
        'INSERT INTO reviews (brand_id, author, rating, text)
         VALUES (:brand_id, :author, :rating, :text)'
    );

    $statement->execute($review);

    return (int) $pdo->lastInsertId();
}
