<?php

declare(strict_types=1);

/*
  Выход.

  POST api/logout.php → 200 {"ok": true}; сессия уничтожена на сервере, cookie удалена
                      → 403 нет верного CSRF-токена

  Выход — POST, а не GET: ссылка или картинка на чужом сайте не должна выбрасывать человека.
*/

require __DIR__ . '/../server/json.php';
require __DIR__ . '/../server/auth.php';

require_method(['POST']);
start_session();
require_csrf();
logout_user();

send_json(200, ['ok' => true]);
