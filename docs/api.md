# API AutoChronic

Все адреса отдают JSON (`Content-Type: application/json; charset=utf-8`), в том числе при ошибках.
Ошибка всегда имеет вид `{"error": "сообщение"}`; при коде 422 добавляется `"errors"` — сообщения по полям.

## Коды ответа

| Код | Когда |
| --- | --- |
| 200 | успешное чтение |
| 201 | запись создана |
| 400 | неверный запрос: неправильный параметр в адресе или тело POST — не JSON-объект (массив `[...]`, число, строка, битый JSON) |
| 404 | запись с таким `id` не найдена |
| 405 | метод не поддерживается этим адресом (в заголовке `Allow` — допустимые) |
| 415 | в POST не указан `Content-Type: application/json` |
| 422 | данные не прошли проверку на сервере |
| 500 | сбой сервера (нет `config.php`, база недоступна, ошибка SQL); в теле всегда один и тот же общий текст, подробности только в журнале сервера |

## GET `api/brands.php` — марки

Ответ `200`: массив марок. Таблицы `brands` и `reviews` соединяются через `LEFT JOIN`, поэтому марка без отзывов тоже попадает в список (`reviewsCount: 0`).

```json
[
  { "id": 1, "brand": "Mercedes-Benz", "founded": 1926, "icon": "assets/images/icons/mercedes-benz-256.png", "reviewsCount": 1 }
]
```

`GET api/brands.php?id=3` — одна марка (объект). Нет такой марки или `id` не положительное целое → `404 {"error": "Марка не найдена"}`.

## GET `api/reviews.php` — отзывы

Ответ `200`: массив последних отзывов (до 20), новые первыми. Таблицы `reviews` и `brands` соединяются через `JOIN`.

```json
[
  {
    "id": 5, "brandId": 5, "brand": "Toyota", "author": "Денис Л.", "rating": 4,
    "text": "Раздел про Prius интересный…", "createdAt": "2026-12-03 12:40:00"
  }
]
```

| Параметр | Пример | Результат |
| --- | --- | --- |
| `brand_id` | `?brand_id=1` | отзывы только об этой марке; не целое число → `400` |
| `id` | `?id=5` | один отзыв (объект); нет такого → `404` |

## POST `api/reviews.php` — новый отзыв

Заголовок: `Content-Type: application/json`. Тело:

```json
{ "author": "Иван", "brand_id": 2, "rating": 5, "text": "Отличная статья про BMW!" }
```

| Поле | Тип | Правило |
| --- | --- | --- |
| `author` | строка | после обрезки пробелов 2–50 символов |
| `brand_id` | **целое число** | марка с таким `id` существует в базе (знает только сервер) |
| `rating` | **целое число** | от 1 до 5 |
| `text` | строка | после обрезки пробелов 10–500 символов; такой же отзыв (марка + автор + текст) уже не опубликован (знает только сервер) |

Строки `"2"` и `"5"` вместо чисел не принимаются.

**Успех — `201 Created`**, заголовок `Location: reviews.php?id=…`, тело — сохраненный отзыв (формат как в GET).

**Ошибка проверки — `422`**:

```json
{
  "error": "Проверьте данные отзыва",
  "errors": { "brand_id": "Такой марки нет в каталоге", "text": "Отзыв — от 10 до 500 символов" }
}
```

Имена ключей в `errors` совпадают с именами полей формы, поэтому страница показывает сообщение у нужного поля.

## Проверка в обход формы

Console браузера (на странице проекта):

```js
fetch('api/reviews.php', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ author: '', brand_id: 999, rating: 10, text: 'x' }),
}).then((r) => r.json().then((body) => console.log(r.status, body)));
// 422 { error: "...", errors: { author, brand_id, rating, text } }
```

curl:

```bash
curl -i -X POST http://localhost:8080/api/reviews.php \
  -H 'Content-Type: application/json' \
  -d '{"author":"","brand_id":999,"rating":10,"text":"x"}'
```

Строка с кавычками, SQL и `<script>` сохраняется как обычный текст и выводится на странице через `textContent`:

```bash
curl -i -X POST http://localhost:8080/api/reviews.php \
  -H 'Content-Type: application/json' \
  -d '{"author":"Тест","brand_id":2,"rating":3,"text":"'"'"'; DROP TABLE reviews; -- <script>alert(1)</script>"}'
```
