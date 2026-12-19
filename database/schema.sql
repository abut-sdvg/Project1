-- AutoChronic: схема базы данных.
-- Подходит для MySQL 5.7+ и MariaDB 10.3+ (OpenServer 5: phpMyAdmin → Импорт).
--
-- Скрипт ПЕРЕСОЗДАЕТ таблицы: все добавленные отзывы и аккаунты удалятся.
-- Только для новой или учебной базы. Для существующей базы практики №7 используйте
-- database/migrations/008_auth.sql (он ничего не удаляет).
-- Порядок импорта: сначала schema.sql, затем seed.sql.

-- Кодировка соединения на время импорта. Без этой строки клиент может прочитать файл
-- как latin1, и кириллица сохранится «кракозябрами».
SET NAMES utf8mb4;

CREATE DATABASE IF NOT EXISTS autochronic
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE autochronic;

-- Сначала удаляем таблицы, которые ссылаются на другие (reviews → users, brands; users → brands).
DROP TABLE IF EXISTS reviews;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS brands;

-- Марки: справочник. Раньше эти данные лежали в data/cars.json.
CREATE TABLE brands (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(50) NOT NULL,                 -- название марки
  country VARCHAR(50) NOT NULL,              -- страна происхождения (на сайте пока не выводится)
  founded SMALLINT UNSIGNED NOT NULL,        -- год основания
  icon VARCHAR(255) NOT NULL,                -- путь к иконке относительно страницы
  PRIMARY KEY (id),
  UNIQUE KEY uq_brands_name (name)           -- две одинаковые марки не нужны
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Пользователи (практика №8). Идентификатор входа — email в нижнем регистре, он уникален.
-- В базе хранится только хеш пароля (password_hash()); исходный пароль не сохраняется нигде.
CREATE TABLE users (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  email VARCHAR(254) NOT NULL,               -- логин, нормализован: trim + нижний регистр
  name VARCHAR(50) NOT NULL,                 -- отображаемое имя; оно же автор отзывов
  password_hash VARCHAR(255) NOT NULL,       -- результат password_hash(): алгоритм может смениться, длину берем с запасом
  favorite_brand_id INT UNSIGNED NULL,       -- «Любимая марка» из формы регистрации (необязательно)
  interest ENUM('classic','modern','electric') NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email),         -- вторая регистрация с тем же email невозможна даже при гонке запросов
  CONSTRAINT fk_users_brand
    FOREIGN KEY (favorite_brand_id) REFERENCES brands (id)
    ON UPDATE CASCADE
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Отзывы: каждый отзыв относится ровно к одной марке (связь «многие к одному»).
CREATE TABLE reviews (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  brand_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NULL,                 -- кто оставил отзыв; берется из сессии на сервере. NULL — старые отзывы до практики №8
  author VARCHAR(50) NOT NULL,               -- имя автора на момент записи (копия users.name)
  rating TINYINT UNSIGNED NOT NULL,          -- оценка 1–5
  text VARCHAR(500) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_reviews_brand (brand_id),
  KEY idx_reviews_user (user_id),
  -- Внешний ключ: нельзя сохранить отзыв о несуществующей марке
  -- и нельзя удалить марку, у которой есть отзывы.
  CONSTRAINT fk_reviews_brand
    FOREIGN KEY (brand_id) REFERENCES brands (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_reviews_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON UPDATE CASCADE
    ON DELETE SET NULL,
  -- CHECK соблюдают MySQL 8.0.16+ и MariaDB 10.2+; то же правило есть и в PHP.
  CONSTRAINT chk_reviews_rating CHECK (rating BETWEEN 1 AND 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;