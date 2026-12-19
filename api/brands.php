<?php

declare(strict_types=1);

/*
  Марки автомобилей.

  GET api/brands.php         → 200, JSON-массив марок (с числом отзывов)
  GET api/brands.php?id=3    → 200, одна марка или 404

  Формат совпадает с прежним data/cars.json (id, brand, founded, icon)
  плюс поле reviewsCount. Описание всех адресов — в docs/api.md.
*/

require __DIR__ . '/../server/json.php';
require __DIR__ . '/../server/autochronic.php';

require_method(['GET']);
$pdo = db();

if (isset($_GET['id'])) {
    // filter_var вернет false для «abc», «1.5» или «-3» — такие id не ищем.
    $id = filter_var($_GET['id'], FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    $found = $id === false ? null : find_brand($pdo, $id);

    if ($found === null) {
        send_error(404, 'Марка не найдена');
    }

    send_json(200, $found);
}

send_json(200, find_brands($pdo));
