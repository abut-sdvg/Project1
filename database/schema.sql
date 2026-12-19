-- AutoChronic: схема базы данных.
-- Подходит для MySQL 5.7+ и MariaDB 10.3+ (OpenServer 5: phpMyAdmin → Импорт).
--
-- Скрипт ПЕРЕСОЗДАЕТ таблицы: все добавленные отзывы удалятся.
-- Порядок импорта: сначала schema.sql, затем seed.sql.

-- Кодировка соединения на время импорта. Без этой строки клиент может прочитать файл
-- как latin1, и кириллица сохранится «кракозябрами».
SET NAMES utf8mb4;

CREATE DATABASE IF NOT EXISTS autochronic
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE autochronic;

-- Сначала удаляем таблицу, которая ссылается на другую (reviews → brands).
DROP TABLE IF EXISTS reviews;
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

-- Отзывы: каждый отзыв относится ровно к одной марке (связь «многие к одному»).
CREATE TABLE reviews (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  brand_id INT UNSIGNED NOT NULL,
  author VARCHAR(50) NOT NULL,               -- имя автора (без пароля и почты)
  rating TINYINT UNSIGNED NOT NULL,          -- оценка 1–5
  text VARCHAR(500) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_reviews_brand (brand_id),
  -- Внешний ключ: нельзя сохранить отзыв о несуществующей марке
  -- и нельзя удалить марку, у которой есть отзывы.
  CONSTRAINT fk_reviews_brand
    FOREIGN KEY (brand_id) REFERENCES brands (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  -- CHECK соблюдают MySQL 8.0.16+ и MariaDB 10.2+; то же правило есть и в PHP.
  CONSTRAINT chk_reviews_rating CHECK (rating BETWEEN 1 AND 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;