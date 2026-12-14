# Рядом

«Рядом» — веб-симулятор знакомств с персонажами. Персонажи — только женщины 18–45 лет. Сейчас в репозитории каркас: светлая страница-заготовка и проверка `GET /api/health`. Анкет, свайпов и чата здесь ещё нет.

## Требования

- Node.js 22 (см. `.nvmrc`)
- npm
- Для контейнера: Docker и Docker Compose

## Локально

```bash
cp .env.example .env
npm ci
npm run dev
```

Откройте http://localhost:3000. Проверка живости: http://localhost:3000/api/health — ответ `{"status":"ok"}`.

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

Приложение слушает порт 3000. Образ запускает процесс не от root. Проверка контейнера ходит в `/api/health`. Том `ryadom-data` смонтирован в `/data` внутри контейнера; эта версия туда ничего не пишет — место оставлено под будущие данные.

Секреты не коммитьте. `.env` перечислен в `.gitignore` и `.dockerignore`.
