<?php

declare(strict_types=1);

/*
  Регистрация.

  POST api/register.php (JSON: name, email, password, password_confirm, brand_id, interest, agreement)
    → 201 и безопасные поля нового пользователя (вход не выполняется)
    → 403 нет верного CSRF-токена
    → 422 ошибки по полям (в том числе «email уже занят»)
*/

require __DIR__ . '/../server/json.php';
require __DIR__ . '/../server/auth.php';

require_method(['POST']);
start_session();
require_csrf();

$pdo = db();
$input = read_json_body();
[$data, $errors] = validate_registration($pdo, $input);

if ($errors !== []) {
    send_error(422, 'Проверьте данные регистрации', $errors);
}

$id = create_user($pdo, $data, $input['password']);

if ($id === null) {
    send_error(422, 'Проверьте данные регистрации', ['email' => 'Этот адрес уже зарегистрирован']);
}

send_json(201, ['id' => $id, 'name' => $data['name'], 'email' => $data['email']]);
