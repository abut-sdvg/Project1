<?php

/*
  Пример настроек подключения к базе данных.

  1. Скопируйте этот файл в config/config.php (рядом).
  2. Укажите в config.php значения своего окружения (таблица ниже).

  config/config.php перечислен в .gitignore и в репозиторий не попадает:
  пароли и адреса реальных серверов не хранят в Git.

  | Окружение               | host      | port | user | password |
  |-------------------------|-----------|------|------|----------|
  | GitHub Codespaces       | 127.0.0.1 | 3306 | root | ''       |
  | OpenServer 5 (Windows)  | 127.0.0.1 | 3306 | root | ''       |
  | MAMP (macOS)            | 127.0.0.1 | 8889 | root | 'root'   |

  Значения OpenServer и MAMP — настройки по умолчанию; если подключение не проходит,
  сверьте их с настройками MySQL в своей программе. Указывайте 127.0.0.1, а не localhost:
  с localhost PHP подключается через сокет и номер порта не учитывает.
*/

return [
    'db' => [
        'host' => '127.0.0.1',
        'port' => 3306,
        'name' => 'autochronic',
        'user' => 'root',
        'password' => '',
    ],
    // Cookie сессии (практика №8).
    // cookie_secure: true — cookie отправляется только по HTTPS. В Codespaces адрес сайта —
    // https://…app.github.dev, поэтому true.
    // Если ключ убрать, Secure включится только при настоящем HTTPS ($_SERVER['HTTPS']).
    'session' => [
        'cookie_secure' => true,
    ],
];
