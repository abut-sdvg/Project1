-- Практика №8: миграция существующей базы autochronic (после практики №7).
-- Ничего не удаляет: старые марки и отзывы остаются, у старых отзывов user_id = NULL.
--
-- ПЕРЕД ЗАПУСКОМ сделайте резервную копию:
--   mariadb-dump -h 127.0.0.1 -u root autochronic > backup-before-lab08.sql
-- Запускать ОДИН раз: повторный запуск остановится на ALTER TABLE (колонка уже есть).
--   mariadb -h 127.0.0.1 -u root < database/migrations/008_auth.sql
-- Откат: восстановить базу из резервной копии
--   mariadb -h 127.0.0.1 -u root autochronic < backup-before-lab08.sql
-- (копия содержит DROP/CREATE таблиц, поэтому откат вернет базу к состоянию до миграции).

SET NAMES utf8mb4;
USE autochronic;

CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  email VARCHAR(254) NOT NULL,
  name VARCHAR(50) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  favorite_brand_id INT UNSIGNED NULL,
  interest ENUM('classic','modern','electric') NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email),
  CONSTRAINT fk_users_brand
    FOREIGN KEY (favorite_brand_id) REFERENCES brands (id)
    ON UPDATE CASCADE
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE reviews
  ADD COLUMN user_id INT UNSIGNED NULL AFTER brand_id,
  ADD KEY idx_reviews_user (user_id),
  ADD CONSTRAINT fk_reviews_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON UPDATE CASCADE
    ON DELETE SET NULL;
