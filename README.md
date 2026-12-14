# Рядом

«Рядом» — веб-симулятор знакомств с персонажами. Персонажи — только женщины 18–45 лет. Сейчас есть база, миграции и вход по одному паролю. Анкет, свайпов и чата здесь ещё нет.

## Требования

- Node.js 22 (см. `.nvmrc`)
- npm
- Для контейнера: Docker и Docker Compose

## Переменные

Имена — в `.env.example`. Значения задаёте сами, файл `.env` не коммитится.

- `DATABASE_URL` — Postgres для `npm run dev`
- `POSTGRES_PASSWORD` — пароль базы в Docker Compose
- `APP_PASSWORD` — пароль входа
- `SESSION_SECRET` — подпись сессии, не короче 16 символов
- `COOKIE_SECURE` — `1`, если сайт открыт по HTTPS
- `DATA_DIR` — каталог файлов, в контейнере `/data`
- `XAI_API_KEY` — ключ xAI. Без него генерация и чат отвечают ошибкой, подмены нет
- `XAI_CHAT_MODEL`, `XAI_IMAGE_MODEL` — необязательная замена моделей по умолчанию

## Локально

Нужен запущенный Postgres. Создайте базу и пользователя, затем:

```bash
cp .env.example .env
npm ci
npm run db:migrate
npm run dev
```

Откройте http://localhost:3000 — страница входа. Проверка живости: http://localhost:3000/api/health — ответ `{"status":"ok"}`.

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm start
```

`npm run lint` запускает ESLint и проверку Prettier. `npm start` поднимает уже собранное приложение.

## Docker

Файл `.env` в репозиторий не входит. Скопируйте пример (в нём только имена переменных) и соберите контейнер:

```bash
cp .env.example .env
docker compose up --build
```

Приложение слушает порт 3000. Образ запускает процесс не от root. Проверка контейнера ходит в `/api/health`. При старте сервер применяет миграции. Том `ryadom-pg` хранит базу, том `ryadom-data` смонтирован в `/data`. Postgres в compose доступен на порту 5432 — его же можно указать в `DATABASE_URL` для `npm run dev`.

Секреты не коммитьте. `.env` перечислен в `.gitignore` и `.dockerignore`.
