# AutoChronic

Учебный проект курса веб-программирования: сайт об истории автомобилей (бренды, хронология, отзывы, форма входа и регистрации). Проект развивается поэтапно вместе с лекциями и практическими работами.


## Текущий этап
 
Практическая работа №5 — JavaScript: DOM, события и состояние интерфейса. Ветка `lab/05-js-dom`.
 
На странице добавлены три интерактивных сценария. Весь код находится в одном внешнем файле `scripts/script.js`, который подключён с атрибутом `defer`. Каждый блок сначала проверяет, что нужные элементы найдены, и только потом назначает обработчики, поэтому отсутствие элемента не вызывает ошибку. Используются `addEventListener` и `const`/`let`, `var` не применяется. JavaScript отвечает за поведение, CSS (`css/interaction.css`) — за оформление: скрипт меняет атрибуты и классы-состояния, а вид определяют стили.

Подробное описание каждого сценария (действие, начальное состояние, изменение интерфейса, способ проверки): [`docs/scenarios.md`](docs/scenarios.md).

## Структура проекта

```
project/
├── README.md
├── index.html
├── css/
│   ├── style.css
│   ├── normalize.css
│   ├── base.css
│   ├── header.css
│   ├── hero.css
│   ├── card.css
│   ├── form.css
│   ├── footer.css
│   ├── button.css
│   ├── interaction.css
│   └── responsive/
│       └── responsive.css
├── scripts/
│   └── script.js
├── assets/
│   └── images/
│       ├── Logo.png
│       ├── hero-car.jpg
│       ├── eye.png
│       └── icons/
└── docs/
    ├── project-brief.md
    ├── request-analysis.md
    ├── semantic-map.md
    ├── explanation-of-breakpoint.md
    └── scenarios.md
```








## Технологии

На текущем этапе:

- HTML;
- CSS;
- JavaScript
- Git/GitHub;


## Запуск
 
Проект не использует сборщик. Запускать лучше через локальный HTTP-сервер:
 
1. Клонировать репозиторий.
2. В папке проекта выполнить `python -m http.server 8000` (или открыть через Live Server в VS Code).
3. Открыть `http://localhost:8000`.



## Автор
Галлов Максим СИ-35