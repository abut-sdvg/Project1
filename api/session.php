<?php

declare(strict_types=1);

/*
  Состояние входа.

  GET api/session.php → 200 {"authenticated": bool, "user": {id, name, email} | null, "csrfToken": "..."}

  Страница вызывает его при загрузке: после обновления браузер ничего не помнит о входе,
  а сервер помнит. Токен нужен для всех POST (регистрация, вход, выход, отзыв).
  GET ничего не меняет в данных приложения.
*/

require __DIR__ . '/../server/json.php';
require __DIR__ . '/../server/auth.php';

require_method(['GET']);
start_session();

send_json(200, [
    'authenticated' => ($user = current_user(db())) !== null,
    'user' => $user,
    'csrfToken' => csrf_token(),
]);
