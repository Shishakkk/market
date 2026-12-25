# Красноярск Техника — БД на MS SQL Server и слоистый бэкенд (Express 5)

Полноценный проект интернет-магазина электроники **«Красноярск Техника»**, подготовленный для защиты на демо-экзамене.
Состоит из реляционной базы данных **Microsoft SQL Server (T-SQL, 3НФ)**, слоистого REST API на **Node.js 20+ / Express 5** с чистым параметризованным SQL и миграциями, а также готовых фронтендов — витрины на **React 19** (`web/`) и админ-панели на **Angular 20** (`admin/`).

---

## 1. Архитектура серверной части

Сервер разделён на независимые слои с внедрением зависимостей (DI), что обеспечивает читаемость, безопасность и тестируемость без привязки к конкретной БД:

```mermaid
flowchart LR
    Client["Витрина (React 19) / Админка (Angular 20) / Swagger UI"]
    MW["Middleware: Security Headers (CSP), Rate Limiter, JWT Auth, RBAC, Zod Validation"]
    Routes["Routes (server/src/routes)"]
    Ctrl["Controllers (server/src/controllers)"]
    Svc["Services (server/src/services)"]
    Repo["Repositories (server/src/repositories)"]
    DB[("MS SQL Server 2022
17 таблиц · 12 индексов · 6 VIEW
5 триггеров · 3 SP · 1 функция")]

    Client --> MW --> Routes --> Ctrl --> Svc --> Repo --> DB
```

### Структура каталогов `server/`
- `server/db/migrations/` — последовательные T-SQL миграции (`001`–`005`)
- `server/db/full_schema_ssms.sql` — единый автономный скрипт для SSMS (нажать **F5**)
- `server/src/config/` — загрузка и валидация переменных окружения (`HOST=127.0.0.1` по умолчанию)
- `server/src/db/` — пул соединений `mssql`, транзакции, мигратор с разбиением батчей `GO`, идемпотентный сидер
- `server/src/validators/` — строгие схемы валидации **Zod**
- `server/src/middleware/` — CSP/CORS, ограниченный по памяти rate-limiter с автоочисткой, JWT-аутентификация с проверкой сессии и `token_version`, RBAC, логирование запросов, единый `errorHandler` (включая маппинг кодов ошибок MSSQL `2627`, `2601`, `547`, `50000+`)
- `server/src/repositories/` — 100% параметризованные T-SQL запросы и вызовы хранимых процедур
- `server/src/services/` — бизнес-логика, расчёт доставки, аудит, управление пользователями и заказами
- `server/src/controllers/` и `server/src/routes/` — тонкий HTTP-слой
- `server/src/docs/openapi.js` — спецификация **OpenAPI 3.0.3** и интерактивный **Swagger UI** (`/api/docs`)
- `server/test/` — модульные (`unit.test.js`), API-интеграционные (`api.test.js`) и live MSSQL (`mssql.integration.test.js`) тесты

---

## 2. Проектирование базы данных (MS SQL Server, 3НФ)

### ER-диаграмма

```mermaid
erDiagram
    roles ||--o{ role_permissions : has
    permissions ||--o{ role_permissions : granted_to
    roles ||--o{ users : assigned
    cities ||--o{ users : lives_in
    users ||--o{ user_sessions : owns
    users ||--o{ user_favorites : saves
    users ||--o{ orders : places
    users ||--o{ audit_logs : acts

    cities ||--o{ warehouses : hosts
    cities ||--o{ pickup_points : has
    categories ||--o{ products : contains
    products ||--o{ warehouse_stocks : stocked_in
    warehouses ||--o{ warehouse_stocks : stores
    products ||--o{ user_favorites : favorited_by

    cities ||--o{ orders : delivered_to
    pickup_points ||--o{ orders : pickup_at
    orders ||--o{ order_items : includes
    products ||--o{ order_items : ordered_as
    orders ||--o{ order_status_history : tracks
    orders ||--o{ payments : paid_by
```

### Каталог объектов T-SQL

| Категория | Кол-во | Объекты |
|---|---:|---|
| **Таблицы (3НФ)** | **17** (+ `schema_migrations`) | `roles`, `permissions`, `role_permissions`, `cities`, `users`, `user_sessions`, `warehouses`, `pickup_points`, `categories`, `products` (с `CHECK ISJSON`), `warehouse_stocks` (с `CHECK reserved <= quantity`), `user_favorites`, `orders`, `order_items`, `order_status_history`, `payments`, `audit_logs` |
| **Индексы** | **12** | Покрывающие, композитные и фильтруемые (`WHERE is_active = 1`, `WHERE revoked_at IS NULL`, `WHERE quantity <= 5`) |
| **Представления (VIEW)** | **6** | `vw_catalog_products`, `vw_warehouse_inventory`, `vw_order_details`, `vw_daily_sales_krasnoyarsk` (группировка в **UTC+7**), `vw_top_products`, `vw_audit_feed` |
| **Триггеры** | **5** | `trg_users_updated_at`, `trg_products_updated_at`, `trg_orders_updated_at`, `trg_orders_status_history`, `trg_users_protect_last_admin` |
| **Хранимые процедуры** | **3** | `sp_create_order` (атомарное списание с `UPDLOCK, ROWLOCK`, агрегация дублей и лимит 10 шт./товар, приоритет склада города клиента), `sp_update_order_status` (машина состояний + возврат остатков при отмене), `sp_get_dashboard_stats` (5 наборов данных для дашборда в UTC+7) |
| **Функции** | **1** | `fn_product_available_stock(@product_id INT)` |

---

## 3. Безопасность и исправленные недочёты

- **JWT Access + Refresh с отзывом в БД (`dbo.user_sessions`):** ротация refresh-токена при `POST /api/auth/refresh`, реальный отзыв при `POST /api/auth/logout`, завершение всех сессий (`POST /api/auth/logout-all`) и смена пароля (`POST /api/auth/change-password`) с инкрементом `token_version`.
- **Защита паролей:** `scrypt` с индивидуальной солью, constant-time сравнение и жёсткий лимит длины пароля (**128 символов**) для защиты CPU от DoS.
- **RBAC и блокировка пользователей:** живая проверка роли, прав и статуса `active/blocked` в БД на каждый запрос; защита последнего активного администратора на уровне сервиса **и** триггера `trg_users_protect_last_admin`.
- **Заголовки и Rate Limiting:** `Content-Security-Policy`, `X-Content-Type-Options`, `X-Frame-Options`, ограниченный по памяти rate-limiter с периодической очисткой просроченных бакетов.
- **Закрытые баги MVP:**
  - Город **Красноярск** корректно валидируется и перечислен в текстах ошибок `PATCH /api/auth/profile`.
  - Обход лимита **10 шт. на товар** через дублирующиеся `productId` заблокирован в Zod-схеме, сервисе и процедуре `sp_create_order`.
  - Дневная статистика продаж считается в часовом поясе **Красноярска (UTC+7)** (`vw_daily_sales_krasnoyarsk`).
  - `POST /api/events` закрыт авторизацией, валидируется через Zod и ограничивает размер `meta`.
  - Демо-пароли не печатаются в консоль по умолчанию (`SHOW_DEMO_CREDENTIALS=false`), сервер слушает `127.0.0.1`.

---

## 4. Запуск проекта

### Вариант А. Развёртывание БД в SSMS (для демонстрации на экзамене)
1. Откройте **SQL Server Management Studio (SSMS)** и подключитесь к экземпляру MS SQL Server.
2. Откройте файл `server/db/full_schema_ssms.sql`.
3. Нажмите **F5 (Execute)** — скрипт создаст базу `KrasTechMarket`, все 17 таблиц, 12 индексов, 6 представлений, 5 триггеров, 3 хранимые процедуры, 1 функцию и заполнит справочники (роли, права, 5 городов, 5 складов, 15 ПВЗ, 8 категорий).
4. Заполните товары, остатки и пользователей командой:
   ```bash
   cp .env.example .env
   # укажите DB_SERVER, DB_USER, DB_PASSWORD в .env
   npm run seed
   ```

### Вариант Б. Через Docker Compose (MS SQL Server 2022 + API)
```bash
cp .env.example .env
docker compose up -d --build
# После старта примените сиды товаров и пользователей:
docker compose exec api node src/db/seed.js
```
После запуска откройте:
- **Swagger UI (OpenAPI 3.0):** `http://127.0.0.1:4000/api/docs`
- **OpenAPI JSON:** `http://127.0.0.1:4000/api/openapi.json`
- **Healthcheck:** `http://127.0.0.1:4000/api/health`

### Вариант В. Локальный запуск (Node.js 20.19+)
```bash
cd server && npm install && cd ..
cp .env.example .env
npm run migrate   # применить миграции 001..005
npm run seed      # загрузить 16 товаров, остатки и демо-пользователей
npm run dev       # запуск сервера
```

---

## 5. Тестирование

```bash
# Модульные и полные API-интеграционные тесты (работают автономно без живого SQL Server)
npm test

# Интеграционные тесты против живого экземпляра MS SQL Server (при заданном DB_PASSWORD)
npm run test:mssql
```

---

## 6. Ключевые эндпоинты API

| Группа | Эндпоинты |
|---|---|
| **System & Docs** | `GET /api/health`, `GET /api/docs`, `GET /api/openapi.json` |
| **Auth** | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `POST /api/auth/logout-all`, `POST /api/auth/change-password`, `GET /api/auth/me`, `PATCH /api/auth/profile` |
| **Catalog & Favorites** | `GET /api/categories`, `GET /api/products`, `GET /api/products/:id`, `GET/POST/DELETE /api/favorites` |
| **Delivery** | `GET /api/delivery/points`, `GET /api/delivery/estimate` |
| **Orders** | `POST /api/orders`, `GET /api/orders`, `GET /api/orders/:id`, `POST /api/orders/:id/cancel`, `PATCH /api/orders/:id/status` |
| **Events** | `POST /api/events` (авторизованный аудит клиентских событий) |
| **Admin** | `/api/admin/products` (+ `PATCH /:id/archive`), `/api/admin/warehouses`, `/api/admin/delivery/map`, `/api/admin/users` (+ `PATCH /:id/role`, `PATCH /:id/status`), `/api/admin/logs`, `/api/admin/stats` |
