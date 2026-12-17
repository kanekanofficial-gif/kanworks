# KANWORKS

Сайт KANWORKS и серверная часть для заявок на разработку.

## Структура

- `index.html` — существующая разметка сайта.
- `style.css` — существующий дизайн сайта (не изменён).
- `script.js` — существующая клиентская логика (не изменена).
- `server.js` — Express-сервер и API.
- `db/schema.sql` — схема PostgreSQL; применяется автоматически при запуске.
- `package.json` — зависимости и команды запуска.

## Локальный запуск

Требуется Node.js 20+ и PostgreSQL.

1. Установить зависимости: `npm install`.
2. Создать локальную базу PostgreSQL.
3. Скопировать `.env.example` в `.env` и заполнить переменные.
4. Запустить сервер: `npm start`.

Проверка синтаксиса: `npm run check`.

## Render

Этот проект должен работать как **Web Service**, а не Static Site, потому что API и PostgreSQL требуют постоянно работающего Node.js-процесса.

- Build Command: `npm install`
- Start Command: `npm start`
- Environment: `DATABASE_URL` — Internal Database URL существующей базы Render `kanworks-db`.
- Environment: `SESSION_SECRET` — случайная строка не короче 32 символов (Render Generate).
- Environment: `ADMIN_SETUP_KEY` — отдельный случайный секрет для однократной первоначальной настройки администратора.
- Environment: `PUBLIC_BASE_URL=https://kanworks.ru`
- Environment: `TELEGRAM_USERNAME=KANEKANKAN`
- Environment: `NODE_ENV=production`

Не добавляйте реальные пароли, URL базы или `.env` в Git.

## Первоначальная настройка администратора

После запуска сервера проверьте:

`GET /api/admin/setup-status`

Если ответ содержит `{"setupRequired":true}`, отправьте один раз:

`POST /api/admin/setup`

Передайте также заголовок `X-Admin-Setup-Key` со значением переменной `ADMIN_SETUP_KEY`. Это не позволяет постороннему посетителю перехватить первую регистрацию администратора.

JSON body:

```json
{
  "password": "ваш-длинный-уникальный-пароль"
}
```

Первый пароль администратора хешируется через bcrypt. Повторно выполнить первоначальную настройку нельзя.

Вход: `POST /api/admin/login` с JSON `{"password":"..."}`. Сессия хранится в PostgreSQL.

## API

- `GET /api/health` — проверка сервера и БД.
- `GET /api/services` — активные услуги с настроенными ценами.
- `POST /api/orders` — создать заказ по `serviceId` и `description`; возвращает персональную ссылку и Telegram Deep Link.
- `GET /api/orders/:token` — получить заказ по секретной ссылке; требуется сессия администратора.
- `GET /api/admin/orders` — список заказов; требуется авторизация.
- `PATCH /api/admin/orders/:id/status` — изменить статус; требуется авторизация.
- `GET /api/admin/services` и `POST /api/admin/services` — просмотр и настройка услуг; требуется авторизация.
- `POST /api/admin/logout` — завершить сессию.

Статусы заказов: `new`, `in_progress`, `waiting_payment`, `completed`, `cancelled`.

## Важно о текущем этапе

Схема базы и серверный API подготовлены. В существующем репозитории пока нет формы заказа и интерфейса админ-панели; текущие HTML/CSS/JS-файлы оставлены без изменений. Следующий этап — подключить API к существующему интерфейсу без изменения его визуального оформления и создать отдельный интерфейс администратора.
