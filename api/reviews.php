<?php

declare(strict_types=1);

/*
  Отзывы.

  GET  api/reviews.php                → 200, последние отзывы (JOIN с марками)
  GET  api/reviews.php?brand_id=3     → 200, отзывы об одной марке
  GET  api/reviews.php?id=5           → 200, один отзыв или 404
  POST api/reviews.php (JSON-объект)  → 201 и сохраненный отзыв
                                      → 422 и ошибки по полям, если данные не прошли проверку

  Описание всех адресов — в docs/api.md.
*/

require __DIR__ . '/../server/json.php';
require __DIR__ . '/../server/autochronic.php';

$method = require_method(['GET', 'POST']);
$pdo = db();

if ($method === 'GET' && isset($_GET['id'])) {
    $id = filter_var($_GET['id'], FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    $found = $id === false ? null : find_review($pdo, $id);

    if ($found === null) {
        send_error(404, 'Отзыв не найден');
    }

    send_json(200, $found);
}

if ($method === 'GET') {
    $brandId = null;

    if (isset($_GET['brand_id']) && $_GET['brand_id'] !== '') {
        $brandId = filter_var($_GET['brand_id'], FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);

        if ($brandId === false) {
            send_error(400, 'Параметр brand_id должен быть положительным целым числом');
        }
    }

    send_json(200, find_reviews($pdo, $brandId));
}

// POST: создание отзыва.
$input = read_json_body();
[$review, $errors] = validate_review($pdo, $input);

if ($errors !== []) {
    // 422 Unprocessable Content: запрос понятен, но данные не прошли проверку.
    send_error(422, 'Проверьте данные отзыва', $errors);
}

$id = insert_review($pdo, $review);

// 201 Created + Location: где теперь «живет» новая запись.
header('Location: reviews.php?id=' . $id);
send_json(201, find_review($pdo, $id));
