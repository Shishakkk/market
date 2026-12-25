-- ============================================================================
-- Полный скрипт развёртывания БД «Красноярск Техника» для SSMS (F5)
-- СУБД: Microsoft SQL Server 2019 / 2022 (чистый T-SQL)
-- Содержит: 17 таблиц (3НФ), 12 индексов, 6 представлений, 5 триггеров,
--           1 скалярную функцию, 3 хранимые процедуры и справочные данные.
-- ============================================================================
IF DB_ID(N'KrasTechMarket') IS NULL
BEGIN
    CREATE DATABASE KrasTechMarket;
END
GO

USE KrasTechMarket;
GO

-- Таблица учёта применённых миграций (совместима с server/src/db/migrator.js)
IF OBJECT_ID(N'dbo.schema_migrations', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.schema_migrations (
        id         INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        filename   NVARCHAR(200)     NOT NULL UNIQUE,
        applied_at DATETIME2(0)      NOT NULL DEFAULT (SYSUTCDATETIME())
    );
END
GO

-- ============================================================================
-- Миграция 001: Инициализация реляционной схемы БД «Красноярск Техника» (3НФ)
-- СУБД: Microsoft SQL Server 2019 / 2022 (T-SQL)
-- ============================================================================
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- 1. Роли пользователей (RBAC)
IF OBJECT_ID(N'dbo.roles', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.roles (
        id          INT IDENTITY(1,1) NOT NULL,
        code        NVARCHAR(30)      NOT NULL,
        label       NVARCHAR(100)     NOT NULL,
        description NVARCHAR(250)     NOT NULL CONSTRAINT DF_roles_description DEFAULT (N''),
        created_at  DATETIME2(0)      NOT NULL CONSTRAINT DF_roles_created_at  DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_roles      PRIMARY KEY CLUSTERED (id),
        CONSTRAINT UQ_roles_code UNIQUE (code)
    );
END
GO

-- 2. Разрешения (Permissions)
IF OBJECT_ID(N'dbo.permissions', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.permissions (
        id          INT IDENTITY(1,1) NOT NULL,
        code        NVARCHAR(64)      NOT NULL,
        description NVARCHAR(200)     NOT NULL CONSTRAINT DF_permissions_desc DEFAULT (N''),
        CONSTRAINT PK_permissions      PRIMARY KEY CLUSTERED (id),
        CONSTRAINT UQ_permissions_code UNIQUE (code)
    );
END
GO

-- 3. Связь ролей и разрешений (M:N)
IF OBJECT_ID(N'dbo.role_permissions', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.role_permissions (
        role_id       INT NOT NULL,
        permission_id INT NOT NULL,
        CONSTRAINT PK_role_permissions PRIMARY KEY CLUSTERED (role_id, permission_id),
        CONSTRAINT FK_role_permissions_role FOREIGN KEY (role_id)
            REFERENCES dbo.roles (id) ON DELETE CASCADE,
        CONSTRAINT FK_role_permissions_permission FOREIGN KEY (permission_id)
            REFERENCES dbo.permissions (id) ON DELETE CASCADE
    );
END
GO

-- 4. Города присутствия и доставки
IF OBJECT_ID(N'dbo.cities', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.cities (
        id                 INT IDENTITY(1,1) NOT NULL,
        code               NVARCHAR(20)      NOT NULL,
        name               NVARCHAR(100)     NOT NULL,
        region             NVARCHAR(120)     NOT NULL,
        lat                DECIMAL(9,6)      NOT NULL,
        lng                DECIMAL(9,6)      NOT NULL,
        timezone_offset    SMALLINT          NOT NULL CONSTRAINT DF_cities_tz   DEFAULT (7),
        delivery_base_days TINYINT           NOT NULL CONSTRAINT DF_cities_days DEFAULT (1),
        CONSTRAINT PK_cities      PRIMARY KEY CLUSTERED (id),
        CONSTRAINT UQ_cities_code UNIQUE (code),
        CONSTRAINT UQ_cities_name UNIQUE (name),
        CONSTRAINT CK_cities_lat  CHECK (lat BETWEEN -90 AND 90),
        CONSTRAINT CK_cities_lng  CHECK (lng BETWEEN -180 AND 180),
        CONSTRAINT CK_cities_tz   CHECK (timezone_offset BETWEEN -12 AND 14),
        CONSTRAINT CK_cities_days CHECK (delivery_base_days BETWEEN 0 AND 30)
    );
END
GO

-- 5. Пользователи (покупатели, менеджеры, администраторы)
IF OBJECT_ID(N'dbo.users', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.users (
        id                 INT IDENTITY(1,1) NOT NULL,
        public_id          NVARCHAR(40)      NOT NULL,
        role_id            INT               NOT NULL,
        city_id            INT               NULL,
        name               NVARCHAR(100)     NOT NULL,
        email              NVARCHAR(160)     NOT NULL,
        password_hash      NVARCHAR(255)     NOT NULL,
        phone              NVARCHAR(32)      NOT NULL CONSTRAINT DF_users_phone         DEFAULT (N''),
        address            NVARCHAR(250)     NOT NULL CONSTRAINT DF_users_address       DEFAULT (N''),
        lat                DECIMAL(9,6)      NULL,
        lng                DECIMAL(9,6)      NULL,
        location_label     NVARCHAR(250)     NULL,
        location_precision NVARCHAR(20)      NULL,
        status             NVARCHAR(20)      NOT NULL CONSTRAINT DF_users_status        DEFAULT (N'active'),
        token_version      INT               NOT NULL CONSTRAINT DF_users_token_version DEFAULT (1),
        last_login_at      DATETIME2(0)      NULL,
        created_at         DATETIME2(0)      NOT NULL CONSTRAINT DF_users_created_at    DEFAULT (SYSUTCDATETIME()),
        updated_at         DATETIME2(0)      NOT NULL CONSTRAINT DF_users_updated_at    DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_users               PRIMARY KEY CLUSTERED (id),
        CONSTRAINT UQ_users_public_id     UNIQUE (public_id),
        CONSTRAINT UQ_users_email         UNIQUE (email),
        CONSTRAINT FK_users_role          FOREIGN KEY (role_id) REFERENCES dbo.roles (id),
        CONSTRAINT FK_users_city          FOREIGN KEY (city_id) REFERENCES dbo.cities (id) ON DELETE SET NULL,
        CONSTRAINT CK_users_status        CHECK (status IN (N'active', N'blocked')),
        CONSTRAINT CK_users_token_version CHECK (token_version >= 1)
    );
END
GO

-- 6. Пользовательские сессии и отзываемые refresh-токены
IF OBJECT_ID(N'dbo.user_sessions', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.user_sessions (
        id                 INT IDENTITY(1,1) NOT NULL,
        user_id            INT               NOT NULL,
        jti                NVARCHAR(64)      NOT NULL,
        refresh_token_hash NVARCHAR(128)     NOT NULL,
        ip_address         NVARCHAR(64)      NULL,
        user_agent         NVARCHAR(255)     NULL,
        expires_at         DATETIME2(0)      NOT NULL,
        revoked_at         DATETIME2(0)      NULL,
        created_at         DATETIME2(0)      NOT NULL CONSTRAINT DF_user_sessions_created_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_user_sessions        PRIMARY KEY CLUSTERED (id),
        CONSTRAINT UQ_user_sessions_jti    UNIQUE (jti),
        CONSTRAINT UQ_user_sessions_rhash  UNIQUE (refresh_token_hash),
        CONSTRAINT FK_user_sessions_user   FOREIGN KEY (user_id)
            REFERENCES dbo.users (id) ON DELETE CASCADE
    );
END
GO

-- 7. Склады
IF OBJECT_ID(N'dbo.warehouses', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.warehouses (
        id               INT IDENTITY(1,1) NOT NULL,
        code             NVARCHAR(40)      NOT NULL,
        city_id          INT               NOT NULL,
        name             NVARCHAR(140)     NOT NULL,
        address          NVARCHAR(250)     NOT NULL,
        lat              DECIMAL(9,6)      NOT NULL,
        lng              DECIMAL(9,6)      NOT NULL,
        handling_minutes SMALLINT          NOT NULL CONSTRAINT DF_warehouses_handling DEFAULT (60),
        cutoff_time      NVARCHAR(10)      NOT NULL CONSTRAINT DF_warehouses_cutoff   DEFAULT (N'20:00'),
        phone            NVARCHAR(32)      NOT NULL CONSTRAINT DF_warehouses_phone    DEFAULT (N''),
        is_active        BIT               NOT NULL CONSTRAINT DF_warehouses_active   DEFAULT (1),
        CONSTRAINT PK_warehouses          PRIMARY KEY CLUSTERED (id),
        CONSTRAINT UQ_warehouses_code     UNIQUE (code),
        CONSTRAINT FK_warehouses_city     FOREIGN KEY (city_id) REFERENCES dbo.cities (id),
        CONSTRAINT CK_warehouses_handling CHECK (handling_minutes > 0 AND handling_minutes <= 1440)
    );
END
GO

-- 8. Пункты выдачи заказов (ПВЗ)
IF OBJECT_ID(N'dbo.pickup_points', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.pickup_points (
        id            INT IDENTITY(1,1) NOT NULL,
        code          NVARCHAR(60)      NOT NULL,
        city_id       INT               NOT NULL,
        warehouse_id  INT               NOT NULL,
        name          NVARCHAR(160)     NOT NULL,
        address       NVARCHAR(250)     NOT NULL,
        lat           DECIMAL(9,6)      NOT NULL,
        lng           DECIMAL(9,6)      NOT NULL,
        working_hours NVARCHAR(60)      NOT NULL CONSTRAINT DF_pickup_hours    DEFAULT (N'10:00–21:00'),
        phone         NVARCHAR(32)      NOT NULL CONSTRAINT DF_pickup_phone    DEFAULT (N''),
        features_json NVARCHAR(500)     NOT NULL CONSTRAINT DF_pickup_features DEFAULT (N'[]'),
        is_active     BIT               NOT NULL CONSTRAINT DF_pickup_active   DEFAULT (1),
        CONSTRAINT PK_pickup_points           PRIMARY KEY CLUSTERED (id),
        CONSTRAINT UQ_pickup_points_code      UNIQUE (code),
        CONSTRAINT FK_pickup_points_city      FOREIGN KEY (city_id) REFERENCES dbo.cities (id),
        CONSTRAINT FK_pickup_points_warehouse FOREIGN KEY (warehouse_id) REFERENCES dbo.warehouses (id),
        CONSTRAINT CK_pickup_features_json    CHECK (ISJSON(features_json) = 1)
    );
END
GO

-- 9. Категории товаров
IF OBJECT_ID(N'dbo.categories', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.categories (
        id   INT IDENTITY(1,1) NOT NULL,
        slug NVARCHAR(60)      NOT NULL,
        name NVARCHAR(100)     NOT NULL,
        icon NVARCHAR(40)      NOT NULL CONSTRAINT DF_categories_icon DEFAULT (N'package'),
        CONSTRAINT PK_categories      PRIMARY KEY CLUSTERED (id),
        CONSTRAINT UQ_categories_slug UNIQUE (slug)
    );
END
GO

-- 10. Товары каталога
IF OBJECT_ID(N'dbo.products', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.products (
        id                INT IDENTITY(1,1) NOT NULL,
        slug              NVARCHAR(80)      NOT NULL,
        sku               NVARCHAR(40)      NOT NULL,
        category_id       INT               NOT NULL,
        title             NVARCHAR(180)     NOT NULL,
        brand             NVARCHAR(80)      NOT NULL,
        price             DECIMAL(12,2)     NOT NULL,
        old_price         DECIMAL(12,2)     NULL,
        rating            DECIMAL(3,2)      NOT NULL CONSTRAINT DF_products_rating     DEFAULT (4.50),
        reviews_count     INT               NOT NULL CONSTRAINT DF_products_reviews    DEFAULT (0),
        badge             NVARCHAR(40)      NULL,
        is_new            BIT               NOT NULL CONSTRAINT DF_products_is_new     DEFAULT (0),
        is_hit            BIT               NOT NULL CONSTRAINT DF_products_is_hit     DEFAULT (0),
        color             NVARCHAR(16)      NOT NULL CONSTRAINT DF_products_color      DEFAULT (N'#f26a3d'),
        colors_json       NVARCHAR(300)     NOT NULL CONSTRAINT DF_products_colors     DEFAULT (N'[]'),
        short_description NVARCHAR(300)     NOT NULL CONSTRAINT DF_products_short      DEFAULT (N''),
        description       NVARCHAR(2000)    NOT NULL CONSTRAINT DF_products_desc       DEFAULT (N''),
        specs_json        NVARCHAR(MAX)     NOT NULL CONSTRAINT DF_products_specs      DEFAULT (N'[]'),
        image_url         NVARCHAR(300)     NOT NULL CONSTRAINT DF_products_image      DEFAULT (N'/media/products/placeholder.svg'),
        warranty_months   SMALLINT          NOT NULL CONSTRAINT DF_products_warranty   DEFAULT (12),
        is_active         BIT               NOT NULL CONSTRAINT DF_products_active     DEFAULT (1),
        created_at        DATETIME2(0)      NOT NULL CONSTRAINT DF_products_created_at DEFAULT (SYSUTCDATETIME()),
        updated_at        DATETIME2(0)      NOT NULL CONSTRAINT DF_products_updated_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_products             PRIMARY KEY CLUSTERED (id),
        CONSTRAINT UQ_products_slug        UNIQUE (slug),
        CONSTRAINT UQ_products_sku         UNIQUE (sku),
        CONSTRAINT FK_products_category    FOREIGN KEY (category_id) REFERENCES dbo.categories (id),
        CONSTRAINT CK_products_price       CHECK (price > 0),
        CONSTRAINT CK_products_old_price   CHECK (old_price IS NULL OR old_price > price),
        CONSTRAINT CK_products_rating      CHECK (rating BETWEEN 0 AND 5),
        CONSTRAINT CK_products_reviews     CHECK (reviews_count >= 0),
        CONSTRAINT CK_products_warranty    CHECK (warranty_months >= 0 AND warranty_months <= 120),
        CONSTRAINT CK_products_colors_json CHECK (ISJSON(colors_json) = 1),
        CONSTRAINT CK_products_specs_json  CHECK (ISJSON(specs_json) = 1)
    );
END
GO

-- 11. Остатки товаров на складах с учётом резерва
IF OBJECT_ID(N'dbo.warehouse_stocks', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.warehouse_stocks (
        warehouse_id INT          NOT NULL,
        product_id   INT          NOT NULL,
        quantity     INT          NOT NULL CONSTRAINT DF_ws_quantity   DEFAULT (0),
        reserved     INT          NOT NULL CONSTRAINT DF_ws_reserved   DEFAULT (0),
        updated_at   DATETIME2(0) NOT NULL CONSTRAINT DF_ws_updated_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_warehouse_stocks PRIMARY KEY CLUSTERED (warehouse_id, product_id),
        CONSTRAINT FK_ws_warehouse FOREIGN KEY (warehouse_id)
            REFERENCES dbo.warehouses (id) ON DELETE CASCADE,
        CONSTRAINT FK_ws_product   FOREIGN KEY (product_id)
            REFERENCES dbo.products (id) ON DELETE CASCADE,
        CONSTRAINT CK_ws_quantities CHECK (quantity >= 0 AND reserved >= 0 AND reserved <= quantity)
    );
END
GO

-- 12. Избранные товары пользователей
IF OBJECT_ID(N'dbo.user_favorites', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.user_favorites (
        user_id    INT          NOT NULL,
        product_id INT          NOT NULL,
        created_at DATETIME2(0) NOT NULL CONSTRAINT DF_user_favorites_created_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_user_favorites PRIMARY KEY CLUSTERED (user_id, product_id),
        CONSTRAINT FK_uf_user FOREIGN KEY (user_id)
            REFERENCES dbo.users (id) ON DELETE CASCADE,
        CONSTRAINT FK_uf_product FOREIGN KEY (product_id)
            REFERENCES dbo.products (id) ON DELETE CASCADE
    );
END
GO

-- 13. Заказы
IF OBJECT_ID(N'dbo.orders', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.orders (
        id                     INT IDENTITY(1,1) NOT NULL,
        public_id              NVARCHAR(40)      NOT NULL,
        order_number           NVARCHAR(30)      NOT NULL,
        user_id                INT               NOT NULL,
        city_id                INT               NOT NULL,
        pickup_point_id        INT               NULL,
        customer_name          NVARCHAR(100)     NOT NULL,
        customer_email         NVARCHAR(160)     NOT NULL,
        customer_phone         NVARCHAR(32)      NOT NULL,
        delivery_address       NVARCHAR(250)     NOT NULL,
        customer_comment       NVARCHAR(500)     NOT NULL CONSTRAINT DF_orders_comment    DEFAULT (N''),
        delivery_mode          NVARCHAR(20)      NOT NULL,
        payment_method         NVARCHAR(20)      NOT NULL,
        status                 NVARCHAR(20)      NOT NULL CONSTRAINT DF_orders_status     DEFAULT (N'new'),
        promo_code             NVARCHAR(30)      NULL,
        subtotal               DECIMAL(12,2)     NOT NULL,
        discount               DECIMAL(12,2)     NOT NULL CONSTRAINT DF_orders_discount   DEFAULT (0),
        delivery_price         DECIMAL(12,2)     NOT NULL CONSTRAINT DF_orders_delivery   DEFAULT (0),
        total                  DECIMAL(12,2)     NOT NULL,
        delivery_estimate_json NVARCHAR(MAX)     NULL,
        allocations_json       NVARCHAR(MAX)     NULL,
        stock_restored_at      DATETIME2(0)      NULL,
        created_at             DATETIME2(0)      NOT NULL CONSTRAINT DF_orders_created_at DEFAULT (SYSUTCDATETIME()),
        updated_at             DATETIME2(0)      NOT NULL CONSTRAINT DF_orders_updated_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_orders                  PRIMARY KEY CLUSTERED (id),
        CONSTRAINT UQ_orders_public_id        UNIQUE (public_id),
        CONSTRAINT UQ_orders_number           UNIQUE (order_number),
        CONSTRAINT FK_orders_user             FOREIGN KEY (user_id) REFERENCES dbo.users (id),
        CONSTRAINT FK_orders_city             FOREIGN KEY (city_id) REFERENCES dbo.cities (id),
        CONSTRAINT FK_orders_pickup_point     FOREIGN KEY (pickup_point_id) REFERENCES dbo.pickup_points (id),
        CONSTRAINT CK_orders_delivery_mode    CHECK (delivery_mode IN (N'courier', N'pickup')),
        CONSTRAINT CK_orders_payment_method   CHECK (payment_method IN (N'card', N'sbp', N'on_delivery')),
        CONSTRAINT CK_orders_status           CHECK (status IN (N'new', N'processing', N'shipped', N'done', N'cancelled')),
        CONSTRAINT CK_orders_amounts          CHECK (subtotal >= 0 AND discount >= 0 AND delivery_price >= 0 AND total >= 0),
        CONSTRAINT CK_orders_estimate_json    CHECK (delivery_estimate_json IS NULL OR ISJSON(delivery_estimate_json) = 1),
        CONSTRAINT CK_orders_allocations_json CHECK (allocations_json IS NULL OR ISJSON(allocations_json) = 1)
    );
END
GO

-- 14. Позиции заказа (с вычисляемым сохраняемым столбцом line_total)
IF OBJECT_ID(N'dbo.order_items', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.order_items (
        id           INT IDENTITY(1,1) NOT NULL,
        order_id     INT               NOT NULL,
        product_id   INT               NULL,
        product_slug NVARCHAR(80)      NOT NULL,
        title        NVARCHAR(180)     NOT NULL,
        brand        NVARCHAR(80)      NOT NULL,
        image_url    NVARCHAR(300)     NOT NULL,
        unit_price   DECIMAL(12,2)     NOT NULL,
        quantity     INT               NOT NULL,
        line_total   AS (CAST(unit_price * quantity AS DECIMAL(14,2))) PERSISTED,
        CONSTRAINT PK_order_items         PRIMARY KEY CLUSTERED (id),
        CONSTRAINT FK_order_items_order   FOREIGN KEY (order_id)
            REFERENCES dbo.orders (id) ON DELETE CASCADE,
        CONSTRAINT FK_order_items_product FOREIGN KEY (product_id)
            REFERENCES dbo.products (id) ON DELETE SET NULL,
        CONSTRAINT CK_order_items_price   CHECK (unit_price > 0),
        CONSTRAINT CK_order_items_qty     CHECK (quantity BETWEEN 1 AND 10)
    );
END
GO

-- 15. История смены статусов заказа
IF OBJECT_ID(N'dbo.order_status_history', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.order_status_history (
        id             INT IDENTITY(1,1) NOT NULL,
        order_id       INT               NOT NULL,
        from_status    NVARCHAR(20)      NULL,
        to_status      NVARCHAR(20)      NOT NULL,
        changed_by     NVARCHAR(160)     NOT NULL,
        restored_units INT               NOT NULL CONSTRAINT DF_osh_restored   DEFAULT (0),
        created_at     DATETIME2(0)      NOT NULL CONSTRAINT DF_osh_created_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_order_status_history PRIMARY KEY CLUSTERED (id),
        CONSTRAINT FK_osh_order FOREIGN KEY (order_id)
            REFERENCES dbo.orders (id) ON DELETE CASCADE,
        CONSTRAINT CK_osh_to_status CHECK (to_status IN (N'new', N'processing', N'shipped', N'done', N'cancelled')),
        CONSTRAINT CK_osh_restored  CHECK (restored_units >= 0)
    );
END
GO

-- 16. Платежи по заказам (1:1 с заказом)
IF OBJECT_ID(N'dbo.payments', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.payments (
        id         INT IDENTITY(1,1) NOT NULL,
        order_id   INT               NOT NULL,
        method     NVARCHAR(20)      NOT NULL,
        status     NVARCHAR(20)      NOT NULL CONSTRAINT DF_payments_status     DEFAULT (N'pending'),
        amount     DECIMAL(12,2)     NOT NULL,
        paid_at    DATETIME2(0)      NULL,
        updated_at DATETIME2(0)      NOT NULL CONSTRAINT DF_payments_updated_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_payments        PRIMARY KEY CLUSTERED (id),
        CONSTRAINT UQ_payments_order  UNIQUE (order_id),
        CONSTRAINT FK_payments_order  FOREIGN KEY (order_id)
            REFERENCES dbo.orders (id) ON DELETE CASCADE,
        CONSTRAINT CK_payments_method CHECK (method IN (N'card', N'sbp', N'on_delivery')),
        CONSTRAINT CK_payments_status CHECK (status IN (N'pending', N'paid', N'refunded', N'failed')),
        CONSTRAINT CK_payments_amount CHECK (amount >= 0)
    );
END
GO

-- 17. Журнал аудита и безопасности
IF OBJECT_ID(N'dbo.audit_logs', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.audit_logs (
        id            BIGINT IDENTITY(1,1) NOT NULL,
        event_uuid    NVARCHAR(40)         NOT NULL,
        level         NVARCHAR(20)         NOT NULL CONSTRAINT DF_audit_level      DEFAULT (N'info'),
        action        NVARCHAR(120)        NOT NULL,
        source        NVARCHAR(20)         NOT NULL CONSTRAINT DF_audit_source     DEFAULT (N'server'),
        actor_user_id INT                  NULL,
        actor_name    NVARCHAR(100)        NULL,
        actor_email   NVARCHAR(160)        NULL,
        actor_role    NVARCHAR(30)         NULL,
        http_method   NVARCHAR(10)         NULL,
        route_path    NVARCHAR(255)        NULL,
        status_code   SMALLINT             NULL,
        duration_ms   INT                  NULL,
        ip_address    NVARCHAR(64)         NULL,
        user_agent    NVARCHAR(255)        NULL,
        meta_json     NVARCHAR(MAX)        NULL,
        created_at    DATETIME2(0)         NOT NULL CONSTRAINT DF_audit_created_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_audit_logs          PRIMARY KEY CLUSTERED (id),
        CONSTRAINT UQ_audit_logs_uuid     UNIQUE (event_uuid),
        CONSTRAINT FK_audit_logs_actor    FOREIGN KEY (actor_user_id)
            REFERENCES dbo.users (id) ON DELETE SET NULL,
        CONSTRAINT CK_audit_logs_level    CHECK (level IN (N'info', N'warn', N'security', N'error')),
        CONSTRAINT CK_audit_logs_source   CHECK (source IN (N'server', N'client')),
        CONSTRAINT CK_audit_logs_meta     CHECK (meta_json IS NULL OR ISJSON(meta_json) = 1)
    );
END
GO

-- ============================================================================
-- Миграция 002: Некластеризованные и фильтруемые индексы
-- ============================================================================
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- Каталог: фильтрация по категории, бренду и цене среди активных товаров
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_products_active_catalog' AND object_id = OBJECT_ID(N'dbo.products'))
CREATE NONCLUSTERED INDEX IX_products_active_catalog
    ON dbo.products (category_id, price)
    INCLUDE (slug, title, brand, rating, reviews_count, is_hit, is_new)
    WHERE is_active = 1;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_products_brand' AND object_id = OBJECT_ID(N'dbo.products'))
CREATE NONCLUSTERED INDEX IX_products_brand
    ON dbo.products (brand)
    WHERE is_active = 1;
GO

-- Склады и остатки: быстрый поиск остатков по товару и по дефициту
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_warehouse_stocks_product' AND object_id = OBJECT_ID(N'dbo.warehouse_stocks'))
CREATE NONCLUSTERED INDEX IX_warehouse_stocks_product
    ON dbo.warehouse_stocks (product_id, warehouse_id)
    INCLUDE (quantity, reserved);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_warehouse_stocks_low' AND object_id = OBJECT_ID(N'dbo.warehouse_stocks'))
CREATE NONCLUSTERED INDEX IX_warehouse_stocks_low
    ON dbo.warehouse_stocks (quantity, product_id)
    WHERE quantity <= 5;
GO

-- Заказы: выборка по пользователю, статусу и дате создания
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_orders_user_created' AND object_id = OBJECT_ID(N'dbo.orders'))
CREATE NONCLUSTERED INDEX IX_orders_user_created
    ON dbo.orders (user_id, created_at DESC)
    INCLUDE (public_id, order_number, status, total);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_orders_status_created' AND object_id = OBJECT_ID(N'dbo.orders'))
CREATE NONCLUSTERED INDEX IX_orders_status_created
    ON dbo.orders (status, created_at DESC)
    INCLUDE (total, city_id);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_order_items_order' AND object_id = OBJECT_ID(N'dbo.order_items'))
CREATE NONCLUSTERED INDEX IX_order_items_order
    ON dbo.order_items (order_id)
    INCLUDE (product_id, product_slug, title, quantity, unit_price, line_total);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_order_status_history_order' AND object_id = OBJECT_ID(N'dbo.order_status_history'))
CREATE NONCLUSTERED INDEX IX_order_status_history_order
    ON dbo.order_status_history (order_id, created_at ASC);
GO

-- Активные пользовательские сессии (фильтруемый индекс по неотзванным)
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_user_sessions_active' AND object_id = OBJECT_ID(N'dbo.user_sessions'))
CREATE NONCLUSTERED INDEX IX_user_sessions_active
    ON dbo.user_sessions (user_id, expires_at)
    INCLUDE (jti)
    WHERE revoked_at IS NULL;
GO

-- Пользователи: поиск по роли и статусу
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_users_role_status' AND object_id = OBJECT_ID(N'dbo.users'))
CREATE NONCLUSTERED INDEX IX_users_role_status
    ON dbo.users (role_id, status)
    INCLUDE (public_id, email, name);
GO

-- Журнал аудита: фильтрация по дате, уровню и действию
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_audit_logs_created' AND object_id = OBJECT_ID(N'dbo.audit_logs'))
CREATE NONCLUSTERED INDEX IX_audit_logs_created
    ON dbo.audit_logs (created_at DESC)
    INCLUDE (level, action, actor_user_id, status_code);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_audit_logs_level_action' AND object_id = OBJECT_ID(N'dbo.audit_logs'))
CREATE NONCLUSTERED INDEX IX_audit_logs_level_action
    ON dbo.audit_logs (level, action, created_at DESC);
GO

-- ============================================================================
-- Миграция 003: Представления (Views) для витрины, логистики, аналитики и аудита
-- ============================================================================
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- 1. Витринный каталог с категорией и суммарным доступным остатком
CREATE OR ALTER VIEW dbo.vw_catalog_products
AS
SELECT
    p.id,
    p.slug,
    p.sku,
    p.title,
    p.brand,
    c.slug                 AS category_slug,
    c.name                 AS category_name,
    p.price,
    p.old_price,
    p.rating,
    p.reviews_count,
    p.badge,
    p.is_new,
    p.is_hit,
    p.color,
    p.colors_json,
    p.short_description,
    p.description,
    p.specs_json,
    p.image_url,
    p.warranty_months,
    p.is_active,
    ISNULL(st.total_quantity, 0)  AS total_stock,
    ISNULL(st.total_reserved, 0)  AS total_reserved,
    ISNULL(st.available_stock, 0) AS available_stock,
    p.created_at,
    p.updated_at
FROM dbo.products p
INNER JOIN dbo.categories c ON c.id = p.category_id
OUTER APPLY (
    SELECT
        SUM(ws.quantity)               AS total_quantity,
        SUM(ws.reserved)               AS total_reserved,
        SUM(ws.quantity - ws.reserved) AS available_stock
    FROM dbo.warehouse_stocks ws
    WHERE ws.product_id = p.id
) st;
GO

-- 2. Складские остатки с флагом низкого остатка и стоимостью запасов
CREATE OR ALTER VIEW dbo.vw_warehouse_inventory
AS
SELECT
    w.id                                      AS warehouse_id,
    w.code                                    AS warehouse_code,
    w.name                                    AS warehouse_name,
    ci.name                                   AS city_name,
    p.id                                      AS product_id,
    p.slug                                    AS product_slug,
    p.sku,
    p.title                                   AS product_title,
    p.brand,
    p.price,
    ws.quantity,
    ws.reserved,
    (ws.quantity - ws.reserved)               AS available_qty,
    CAST(CASE WHEN (ws.quantity - ws.reserved) <= 3 THEN 1 ELSE 0 END AS BIT) AS is_low_stock,
    CAST(ws.quantity * p.price AS DECIMAL(16,2)) AS inventory_value,
    ws.updated_at
FROM dbo.warehouse_stocks ws
INNER JOIN dbo.warehouses w ON w.id = ws.warehouse_id
INNER JOIN dbo.cities ci    ON ci.id = w.city_id
INNER JOIN dbo.products p   ON p.id = ws.product_id;
GO

-- 3. Детализация заказов (клиент, город, ПВЗ, оплата, количество позиций)
CREATE OR ALTER VIEW dbo.vw_order_details
AS
SELECT
    o.id,
    o.public_id,
    o.order_number,
    o.user_id,
    u.public_id            AS user_public_id,
    o.customer_name,
    o.customer_email,
    o.customer_phone,
    ci.name                AS city_name,
    o.delivery_address,
    o.customer_comment,
    o.delivery_mode,
    o.payment_method,
    o.status,
    o.promo_code,
    o.subtotal,
    o.discount,
    o.delivery_price,
    o.total,
    pp.code                AS pickup_point_code,
    pp.name                AS pickup_point_name,
    pp.address             AS pickup_point_address,
    pay.status             AS payment_status,
    pay.paid_at,
    ISNULL(agg.items_count, 0) AS items_count,
    ISNULL(agg.total_units, 0) AS total_units,
    o.created_at,
    o.updated_at
FROM dbo.orders o
INNER JOIN dbo.users u       ON u.id = o.user_id
INNER JOIN dbo.cities ci     ON ci.id = o.city_id
LEFT JOIN dbo.pickup_points pp ON pp.id = o.pickup_point_id
LEFT JOIN dbo.payments pay   ON pay.order_id = o.id
OUTER APPLY (
    SELECT
        COUNT(*)         AS items_count,
        SUM(oi.quantity) AS total_units
    FROM dbo.order_items oi
    WHERE oi.order_id = o.id
) agg;
GO

-- 4. Продажи по дням в часовом поясе Красноярска (UTC+7) — исправление бага UTC
CREATE OR ALTER VIEW dbo.vw_daily_sales_krasnoyarsk
AS
SELECT
    CAST(DATEADD(HOUR, 7, o.created_at) AS DATE) AS sale_date,
    COUNT(*)                                     AS orders_count,
    SUM(o.total)                                 AS revenue,
    CAST(AVG(o.total) AS DECIMAL(12,2))          AS avg_order_value
FROM dbo.orders o
WHERE o.status <> N'cancelled'
GROUP BY CAST(DATEADD(HOUR, 7, o.created_at) AS DATE);
GO

-- 5. Топ продаваемых товаров (без учёта отменённых заказов)
CREATE OR ALTER VIEW dbo.vw_top_products
AS
SELECT
    oi.product_slug                               AS product_id,
    MAX(oi.title)                                 AS title,
    MAX(oi.brand)                                 AS brand,
    SUM(oi.quantity)                              AS total_qty,
    SUM(oi.line_total)                            AS total_revenue,
    COUNT(DISTINCT oi.order_id)                   AS orders_count
FROM dbo.order_items oi
INNER JOIN dbo.orders o ON o.id = oi.order_id
WHERE o.status <> N'cancelled'
GROUP BY oi.product_slug;
GO

-- 6. Лента аудита с обогащённой информацией о пользователе
CREATE OR ALTER VIEW dbo.vw_audit_feed
AS
SELECT
    a.id,
    a.event_uuid,
    a.created_at,
    a.level,
    a.action,
    a.source,
    a.actor_user_id,
    COALESCE(u.public_id, N'')  AS actor_public_id,
    COALESCE(a.actor_name, u.name)   AS actor_name,
    COALESCE(a.actor_email, u.email) AS actor_email,
    a.actor_role,
    a.http_method,
    a.route_path,
    a.status_code,
    a.duration_ms,
    a.ip_address,
    a.user_agent,
    a.meta_json
FROM dbo.audit_logs a
LEFT JOIN dbo.users u ON u.id = a.actor_user_id;
GO

-- ============================================================================
-- Миграция 004: Триггеры, скалярная функция и хранимые процедуры (T-SQL)
-- ============================================================================
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- ----------------------------------------------------------------------------
-- 1. Скалярная функция: доступный остаток товара по всем складам
-- ----------------------------------------------------------------------------
CREATE OR ALTER FUNCTION dbo.fn_product_available_stock (@product_id INT)
RETURNS INT
AS
BEGIN
    DECLARE @available INT;
    SELECT @available = ISNULL(SUM(ws.quantity - ws.reserved), 0)
    FROM dbo.warehouse_stocks ws
    WHERE ws.product_id = @product_id;

    RETURN ISNULL(@available, 0);
END
GO

-- ----------------------------------------------------------------------------
-- 2. Триггеры автоматического обновления updated_at
-- ----------------------------------------------------------------------------
CREATE OR ALTER TRIGGER dbo.trg_users_updated_at
ON dbo.users
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF TRIGGER_NESTLEVEL() > 1 OR NOT EXISTS (SELECT 1 FROM inserted) RETURN;

    UPDATE u
    SET u.updated_at = SYSUTCDATETIME()
    FROM dbo.users u
    INNER JOIN inserted i ON i.id = u.id;
END
GO

CREATE OR ALTER TRIGGER dbo.trg_products_updated_at
ON dbo.products
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF TRIGGER_NESTLEVEL() > 1 OR NOT EXISTS (SELECT 1 FROM inserted) RETURN;

    UPDATE p
    SET p.updated_at = SYSUTCDATETIME()
    FROM dbo.products p
    INNER JOIN inserted i ON i.id = p.id;
END
GO

CREATE OR ALTER TRIGGER dbo.trg_orders_updated_at
ON dbo.orders
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF TRIGGER_NESTLEVEL() > 1 OR NOT EXISTS (SELECT 1 FROM inserted) RETURN;

    UPDATE o
    SET o.updated_at = SYSUTCDATETIME()
    FROM dbo.orders o
    INNER JOIN inserted i ON i.id = o.id;
END
GO

-- ----------------------------------------------------------------------------
-- 3. Триггер автоматической фиксации переходов статусов заказов
-- ----------------------------------------------------------------------------
CREATE OR ALTER TRIGGER dbo.trg_orders_status_history
ON dbo.orders
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT UPDATE(status) RETURN;

    DECLARE @actor NVARCHAR(160) = ISNULL(
        CAST(SESSION_CONTEXT(N'actor_email') AS NVARCHAR(160)),
        SYSTEM_USER
    );
    DECLARE @restored INT = ISNULL(
        TRY_CAST(SESSION_CONTEXT(N'restored_units') AS INT),
        0
    );

    INSERT INTO dbo.order_status_history (order_id, from_status, to_status, changed_by, restored_units)
    SELECT
        i.id,
        d.status,
        i.status,
        @actor,
        CASE WHEN i.status = N'cancelled' THEN @restored ELSE 0 END
    FROM inserted i
    INNER JOIN deleted d ON d.id = i.id
    WHERE i.status <> d.status;
END
GO

-- ----------------------------------------------------------------------------
-- 4. Триггер защиты последнего активного администратора на уровне БД
-- ----------------------------------------------------------------------------
CREATE OR ALTER TRIGGER dbo.trg_users_protect_last_admin
ON dbo.users
AFTER UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @admin_role_id INT;
    SELECT @admin_role_id = id FROM dbo.roles WHERE code = N'admin';
    IF @admin_role_id IS NULL RETURN;

    -- Проверяем только если затронут хотя бы один активный администратор
    IF EXISTS (
        SELECT 1
        FROM deleted d
        WHERE d.role_id = @admin_role_id AND d.status = N'active'
    )
    BEGIN
        IF NOT EXISTS (
            SELECT 1
            FROM dbo.users u
            WHERE u.role_id = @admin_role_id AND u.status = N'active'
        )
        BEGIN
            ROLLBACK TRANSACTION;
            THROW 50010, N'Нельзя удалить, разжаловать или заблокировать последнего активного администратора', 1;
        END
    END
END
GO

-- ----------------------------------------------------------------------------
-- 5. Хранимая процедура: атомарное создание заказа со списанием остатков
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE dbo.sp_create_order
    @public_id              NVARCHAR(40),
    @user_id                INT,
    @city_name              NVARCHAR(100),
    @customer_name          NVARCHAR(100),
    @customer_email         NVARCHAR(160),
    @customer_phone         NVARCHAR(32),
    @delivery_address       NVARCHAR(250),
    @customer_comment       NVARCHAR(500) = N'',
    @delivery_mode          NVARCHAR(20),
    @payment_method         NVARCHAR(20),
    @promo_code             NVARCHAR(30)  = NULL,
    @pickup_point_code      NVARCHAR(60)  = NULL,
    @items_json             NVARCHAR(MAX),
    @delivery_estimate_json NVARCHAR(MAX) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF ISJSON(@items_json) <> 1
        THROW 50001, N'Некорректный формат списка товаров (ожидается JSON)', 1;

    DECLARE @city_id INT;
    SELECT @city_id = id FROM dbo.cities WHERE name = @city_name;
    IF @city_id IS NULL
        THROW 50002, N'Доставка в указанный город недоступна', 1;

    DECLARE @pickup_point_id INT = NULL;
    IF @delivery_mode = N'pickup'
    BEGIN
        IF @pickup_point_code IS NULL OR LTRIM(RTRIM(@pickup_point_code)) = N''
            THROW 50003, N'Для самовывоза необходимо выбрать пункт выдачи', 1;

        SELECT @pickup_point_id = pp.id
        FROM dbo.pickup_points pp
        WHERE pp.code = @pickup_point_code AND pp.city_id = @city_id AND pp.is_active = 1;

        IF @pickup_point_id IS NULL
            THROW 50004, N'Выбранный пункт выдачи недоступен в указанном городе', 1;
    END

    IF @promo_code IS NOT NULL AND @promo_code <> N'' AND UPPER(@promo_code) <> N'KT10'
        THROW 50005, N'Промокод не найден', 1;

    -- Агрегируем дубликаты productId и проверяем лимит 1..10 шт. на товар
    DECLARE @requested TABLE (
        product_slug NVARCHAR(80) NOT NULL PRIMARY KEY,
        qty          INT          NOT NULL
    );

    INSERT INTO @requested (product_slug, qty)
    SELECT
        LTRIM(RTRIM(j.productId)) AS product_slug,
        SUM(j.qty)                AS qty
    FROM OPENJSON(@items_json)
    WITH (
        productId NVARCHAR(80) '$.productId',
        qty       INT          '$.qty'
    ) j
    WHERE j.productId IS NOT NULL AND LTRIM(RTRIM(j.productId)) <> N''
    GROUP BY LTRIM(RTRIM(j.productId));

    IF NOT EXISTS (SELECT 1 FROM @requested)
        THROW 50006, N'Корзина пуста', 1;

    IF EXISTS (SELECT 1 FROM @requested WHERE qty < 1 OR qty > 10)
        THROW 50007, N'Количество одного товара в заказе должно быть от 1 до 10 штук', 1;

    BEGIN TRY
        BEGIN TRANSACTION;

        -- Проверяем активность товаров и фиксируем цены
        DECLARE @lines TABLE (
            product_id   INT           NOT NULL PRIMARY KEY,
            product_slug NVARCHAR(80)  NOT NULL,
            title        NVARCHAR(180) NOT NULL,
            brand        NVARCHAR(80)  NOT NULL,
            image_url    NVARCHAR(300) NOT NULL,
            unit_price   DECIMAL(12,2) NOT NULL,
            qty          INT           NOT NULL
        );

        INSERT INTO @lines (product_id, product_slug, title, brand, image_url, unit_price, qty)
        SELECT p.id, p.slug, p.title, p.brand, p.image_url, p.price, r.qty
        FROM @requested r
        INNER JOIN dbo.products p ON p.slug = r.product_slug AND p.is_active = 1;

        IF (SELECT COUNT(*) FROM @lines) <> (SELECT COUNT(*) FROM @requested)
            THROW 50008, N'Один или несколько товаров недоступны для заказа', 1;

        -- Блокируем строки остатков для атомарного списания (UPDLOCK, ROWLOCK)
        DECLARE @stock_pool TABLE (
            warehouse_id   INT           NOT NULL,
            warehouse_code NVARCHAR(40)  NOT NULL,
            warehouse_name NVARCHAR(140) NOT NULL,
            city_name      NVARCHAR(100) NOT NULL,
            priority_rank  INT           NOT NULL,
            product_id     INT           NOT NULL,
            available_qty  INT           NOT NULL,
            PRIMARY KEY (warehouse_id, product_id)
        );

        INSERT INTO @stock_pool (warehouse_id, warehouse_code, warehouse_name, city_name, priority_rank, product_id, available_qty)
        SELECT
            ws.warehouse_id,
            w.code,
            w.name,
            ci.name,
            CASE WHEN w.city_id = @city_id THEN 0 ELSE 1 END,
            ws.product_id,
            (ws.quantity - ws.reserved)
        FROM dbo.warehouse_stocks ws WITH (UPDLOCK, ROWLOCK)
        INNER JOIN dbo.warehouses w ON w.id = ws.warehouse_id AND w.is_active = 1
        INNER JOIN dbo.cities ci    ON ci.id = w.city_id
        INNER JOIN @lines l         ON l.product_id = ws.product_id;

        -- Проверяем достаточность суммарных остатков по каждому товару
        IF EXISTS (
            SELECT 1
            FROM @lines l
            LEFT JOIN (
                SELECT product_id, SUM(available_qty) AS total_avail
                FROM @stock_pool
                GROUP BY product_id
            ) s ON s.product_id = l.product_id
            WHERE ISNULL(s.total_avail, 0) < l.qty
        )
            THROW 50009, N'Недостаточно товара на складах', 1;

        -- Распределяем списание по складам (сначала склад города покупателя)
        DECLARE @alloc TABLE (
            warehouse_id   INT           NOT NULL,
            warehouse_code NVARCHAR(40)  NOT NULL,
            warehouse_name NVARCHAR(140) NOT NULL,
            city_name      NVARCHAR(100) NOT NULL,
            product_id     INT           NOT NULL,
            product_slug   NVARCHAR(80)  NOT NULL,
            title          NVARCHAR(180) NOT NULL,
            image_url      NVARCHAR(300) NOT NULL,
            price          DECIMAL(12,2) NOT NULL,
            qty            INT           NOT NULL
        );

        DECLARE @cur_pid INT, @cur_need INT, @cur_slug NVARCHAR(80), @cur_title NVARCHAR(180), @cur_img NVARCHAR(300), @cur_price DECIMAL(12,2);
        DECLARE cur_lines CURSOR LOCAL FAST_FORWARD FOR
            SELECT product_id, qty, product_slug, title, image_url, unit_price FROM @lines;

        OPEN cur_lines;
        FETCH NEXT FROM cur_lines INTO @cur_pid, @cur_need, @cur_slug, @cur_title, @cur_img, @cur_price;

        WHILE @@FETCH_STATUS = 0
        BEGIN
            DECLARE @wh_id INT, @wh_code NVARCHAR(40), @wh_name NVARCHAR(140), @wh_city NVARCHAR(100), @wh_avail INT;
            DECLARE cur_wh CURSOR LOCAL FAST_FORWARD FOR
                SELECT warehouse_id, warehouse_code, warehouse_name, city_name, available_qty
                FROM @stock_pool
                WHERE product_id = @cur_pid AND available_qty > 0
                ORDER BY priority_rank ASC, warehouse_id ASC;

            OPEN cur_wh;
            FETCH NEXT FROM cur_wh INTO @wh_id, @wh_code, @wh_name, @wh_city, @wh_avail;

            WHILE @@FETCH_STATUS = 0 AND @cur_need > 0
            BEGIN
                DECLARE @take INT = CASE WHEN @wh_avail >= @cur_need THEN @cur_need ELSE @wh_avail END;

                UPDATE dbo.warehouse_stocks
                SET quantity = quantity - @take,
                    updated_at = SYSUTCDATETIME()
                WHERE warehouse_id = @wh_id AND product_id = @cur_pid;

                INSERT INTO @alloc (warehouse_id, warehouse_code, warehouse_name, city_name, product_id, product_slug, title, image_url, price, qty)
                VALUES (@wh_id, @wh_code, @wh_name, @wh_city, @cur_pid, @cur_slug, @cur_title, @cur_img, @cur_price, @take);

                SET @cur_need = @cur_need - @take;
                FETCH NEXT FROM cur_wh INTO @wh_id, @wh_code, @wh_name, @wh_city, @wh_avail;
            END

            CLOSE cur_wh;
            DEALLOCATE cur_wh;

            FETCH NEXT FROM cur_lines INTO @cur_pid, @cur_need, @cur_slug, @cur_title, @cur_img, @cur_price;
        END

        CLOSE cur_lines;
        DEALLOCATE cur_lines;

        -- Расчёт итогов
        DECLARE @subtotal DECIMAL(12,2) = (SELECT SUM(unit_price * qty) FROM @lines);
        DECLARE @normalized_promo NVARCHAR(30) = NULLIF(UPPER(LTRIM(RTRIM(ISNULL(@promo_code, N'')))), N'');
        DECLARE @discount DECIMAL(12,2) = CASE WHEN @normalized_promo = N'KT10' THEN ROUND(@subtotal * 0.10, 0) ELSE 0 END;
        DECLARE @delivery_price DECIMAL(12,2) = CASE
            WHEN @delivery_mode = N'pickup' THEN 0
            WHEN @subtotal >= 5000 THEN 0
            ELSE 490
        END;
        DECLARE @total DECIMAL(12,2) = @subtotal - @discount + @delivery_price;

        -- Генерация следующего номера заказа KT-XXXXX под блокировкой
        DECLARE @max_num INT = 10239;
        SELECT @max_num = ISNULL(MAX(TRY_CAST(SUBSTRING(order_number, 4, 20) AS INT)), 10239)
        FROM dbo.orders WITH (UPDLOCK, HOLDLOCK)
        WHERE order_number LIKE N'KT-%';

        DECLARE @order_number NVARCHAR(30) = CONCAT(N'KT-', @max_num + 1);

        -- Сериализуем план отгрузки по складам в JSON
        DECLARE @allocations_json NVARCHAR(MAX) = (
            SELECT
                w.warehouse_code AS warehouseId,
                w.warehouse_name AS warehouseName,
                w.city_name      AS city,
                SUM(w.qty)       AS units,
                (
                    SELECT
                        a2.product_slug AS productId,
                        a2.title        AS title,
                        a2.image_url    AS image,
                        a2.price        AS price,
                        a2.qty          AS qty
                    FROM @alloc a2
                    WHERE a2.warehouse_id = w.warehouse_id
                    FOR JSON PATH
                ) AS items
            FROM @alloc w
            GROUP BY w.warehouse_id, w.warehouse_code, w.warehouse_name, w.city_name
            FOR JSON PATH
        );

        DECLARE @order_id INT;

        INSERT INTO dbo.orders (
            public_id, order_number, user_id, city_id, pickup_point_id,
            customer_name, customer_email, customer_phone, delivery_address, customer_comment,
            delivery_mode, payment_method, status, promo_code,
            subtotal, discount, delivery_price, total,
            delivery_estimate_json, allocations_json
        )
        VALUES (
            @public_id, @order_number, @user_id, @city_id, @pickup_point_id,
            @customer_name, @customer_email, @customer_phone, @delivery_address, ISNULL(@customer_comment, N''),
            @delivery_mode, @payment_method, N'new', @normalized_promo,
            @subtotal, @discount, @delivery_price, @total,
            @delivery_estimate_json, @allocations_json
        );

        SET @order_id = SCOPE_IDENTITY();

        INSERT INTO dbo.order_items (order_id, product_id, product_slug, title, brand, image_url, unit_price, quantity)
        SELECT @order_id, product_id, product_slug, title, brand, image_url, unit_price, qty
        FROM @lines;

        INSERT INTO dbo.payments (order_id, method, status, amount, paid_at)
        VALUES (
            @order_id,
            @payment_method,
            CASE WHEN @payment_method IN (N'card', N'sbp') THEN N'paid' ELSE N'pending' END,
            @total,
            CASE WHEN @payment_method IN (N'card', N'sbp') THEN SYSUTCDATETIME() ELSE NULL END
        );

        INSERT INTO dbo.order_status_history (order_id, from_status, to_status, changed_by, restored_units)
        VALUES (@order_id, NULL, N'new', @customer_email, 0);

        COMMIT TRANSACTION;

        SELECT @order_id AS id, @public_id AS public_id, @order_number AS order_number;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END
GO

-- ----------------------------------------------------------------------------
-- 6. Хранимая процедура: смена статуса заказа с возвратом остатков при отмене
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE dbo.sp_update_order_status
    @order_key   NVARCHAR(40),
    @new_status  NVARCHAR(20),
    @actor_email NVARCHAR(160)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF @new_status NOT IN (N'new', N'processing', N'shipped', N'done', N'cancelled')
        THROW 50020, N'Неизвестный статус заказа', 1;

    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @order_id INT, @current_status NVARCHAR(20), @allocations_json NVARCHAR(MAX);
        SELECT
            @order_id = id,
            @current_status = status,
            @allocations_json = allocations_json
        FROM dbo.orders WITH (UPDLOCK, ROWLOCK)
        WHERE public_id = @order_key OR order_number = @order_key;

        IF @order_id IS NULL
            THROW 50021, N'Заказ не найден', 1;

        -- Проверка допустимости перехода по графу состояний
        DECLARE @allowed BIT = CASE
            WHEN @current_status = N'new'        AND @new_status IN (N'processing', N'cancelled') THEN 1
            WHEN @current_status = N'processing' AND @new_status IN (N'shipped', N'cancelled')    THEN 1
            WHEN @current_status = N'shipped'    AND @new_status = N'done'                        THEN 1
            ELSE 0
        END;

        IF @allowed = 0
        BEGIN
            DECLARE @msg NVARCHAR(200) = CONCAT(N'Нельзя перевести заказ из «', @current_status, N'» в «', @new_status, N'»');
            THROW 50022, @msg, 1;
        END

        DECLARE @restored_units INT = 0;

        IF @new_status = N'cancelled' AND @allocations_json IS NOT NULL AND ISJSON(@allocations_json) = 1
        BEGIN
            DECLARE @restore TABLE (
                warehouse_code NVARCHAR(40) NOT NULL,
                product_slug   NVARCHAR(80) NOT NULL,
                qty            INT          NOT NULL
            );

            INSERT INTO @restore (warehouse_code, product_slug, qty)
            SELECT
                a.warehouseId,
                it.productId,
                it.qty
            FROM OPENJSON(@allocations_json)
            WITH (
                warehouseId NVARCHAR(40)  '$.warehouseId',
                items       NVARCHAR(MAX) '$.items' AS JSON
            ) a
            CROSS APPLY OPENJSON(a.items)
            WITH (
                productId NVARCHAR(80) '$.productId',
                qty       INT          '$.qty'
            ) it;

            UPDATE ws
            SET ws.quantity = ws.quantity + r.qty,
                ws.updated_at = SYSUTCDATETIME()
            FROM dbo.warehouse_stocks ws
            INNER JOIN dbo.warehouses w ON w.id = ws.warehouse_id
            INNER JOIN dbo.products p   ON p.id = ws.product_id
            INNER JOIN @restore r       ON r.warehouse_code = w.code AND r.product_slug = p.slug;

            SELECT @restored_units = ISNULL(SUM(qty), 0) FROM @restore;

            UPDATE dbo.payments
            SET status = CASE WHEN status = N'paid' THEN N'refunded' ELSE N'failed' END,
                updated_at = SYSUTCDATETIME()
            WHERE order_id = @order_id;
        END
        ELSE IF @new_status = N'done'
        BEGIN
            UPDATE dbo.payments
            SET status = N'paid',
                paid_at = ISNULL(paid_at, SYSUTCDATETIME()),
                updated_at = SYSUTCDATETIME()
            WHERE order_id = @order_id;
        END

        EXEC sys.sp_set_session_context @key = N'actor_email', @value = @actor_email;
        EXEC sys.sp_set_session_context @key = N'restored_units', @value = @restored_units;

        UPDATE dbo.orders
        SET status = @new_status,
            stock_restored_at = CASE WHEN @new_status = N'cancelled' AND @restored_units > 0 THEN SYSUTCDATETIME() ELSE stock_restored_at END
        WHERE id = @order_id;

        COMMIT TRANSACTION;

        SELECT @order_id AS order_id, @current_status AS from_status, @new_status AS to_status, @restored_units AS restored_units;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END
GO

-- ----------------------------------------------------------------------------
-- 7. Хранимая процедура: аналитика дашборда (часовой пояс Красноярска UTC+7)
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE dbo.sp_get_dashboard_stats
AS
BEGIN
    SET NOCOUNT ON;

    -- Результирующий набор 1: ключевые KPI
    SELECT
        ISNULL(SUM(CASE WHEN o.status <> N'cancelled' THEN o.total ELSE 0 END), 0) AS revenue,
        COUNT(*)                                                                   AS orders_total,
        SUM(CASE WHEN o.status <> N'cancelled' THEN 1 ELSE 0 END)                  AS valid_orders,
        ISNULL(CAST(AVG(CASE WHEN o.status <> N'cancelled' THEN o.total END) AS DECIMAL(12,0)), 0) AS average_order,
        (SELECT COUNT(*) FROM dbo.users u INNER JOIN dbo.roles r ON r.id = u.role_id WHERE r.code = N'customer') AS customers_count,
        (SELECT COUNT(*) FROM dbo.products)                                        AS products_count
    FROM dbo.orders o;

    -- Результирующий набор 2: продажи за последние 7 дней (Красноярск UTC+7)
    DECLARE @today_krs DATE = CAST(DATEADD(HOUR, 7, SYSUTCDATETIME()) AS DATE);
    WITH days AS (
        SELECT DATEADD(DAY, -6, @today_krs) AS sale_date
        UNION ALL SELECT DATEADD(DAY, -5, @today_krs)
        UNION ALL SELECT DATEADD(DAY, -4, @today_krs)
        UNION ALL SELECT DATEADD(DAY, -3, @today_krs)
        UNION ALL SELECT DATEADD(DAY, -2, @today_krs)
        UNION ALL SELECT DATEADD(DAY, -1, @today_krs)
        UNION ALL SELECT @today_krs
    )
    SELECT
        d.sale_date,
        ISNULL(v.orders_count, 0) AS orders_count,
        ISNULL(v.revenue, 0)      AS revenue
    FROM days d
    LEFT JOIN dbo.vw_daily_sales_krasnoyarsk v ON v.sale_date = d.sale_date
    ORDER BY d.sale_date ASC;

    -- Результирующий набор 3: распределение заказов по статусам
    SELECT status, COUNT(*) AS cnt
    FROM dbo.orders
    GROUP BY status;

    -- Результирующий набор 4: топ-5 товаров по количеству продаж
    SELECT TOP (5)
        product_id,
        title,
        total_qty     AS qty,
        total_revenue AS revenue
    FROM dbo.vw_top_products
    ORDER BY total_qty DESC, total_revenue DESC;

    -- Результирующий набор 5: товары с низким остатком (<= 6)
    SELECT TOP (6)
        slug            AS id,
        title,
        image_url       AS image,
        available_stock AS stock
    FROM dbo.vw_catalog_products
    WHERE is_active = 1 AND available_stock <= 6
    ORDER BY available_stock ASC, title ASC;
END
GO

-- ============================================================================
-- Миграция 005: Идемпотентное заполнение справочных данных (MERGE)
-- ============================================================================
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- 1. Роли
MERGE dbo.roles AS target
USING (VALUES
    (N'customer', N'Покупатель',    N'Оформление заказов, профиль, избранное'),
    (N'manager',  N'Менеджер',      N'Обработка заказов, просмотр каталога, складов и аудита'),
    (N'admin',    N'Администратор', N'Полный доступ к каталогу, складам, ролям и аудиту')
) AS src (code, label, description)
ON target.code = src.code
WHEN MATCHED THEN
    UPDATE SET label = src.label, description = src.description
WHEN NOT MATCHED THEN
    INSERT (code, label, description) VALUES (src.code, src.label, src.description);
GO

-- 2. Разрешения
MERGE dbo.permissions AS target
USING (VALUES
    (N'profile.read',        N'Просмотр собственного профиля'),
    (N'profile.write',       N'Редактирование собственного профиля'),
    (N'orders.own',          N'Просмотр собственных заказов'),
    (N'orders.create',       N'Создание заказа'),
    (N'orders.read.all',     N'Просмотр всех заказов магазина'),
    (N'orders.update',       N'Изменение статуса заказа'),
    (N'products.read.admin', N'Просмотр каталога в админ-панели'),
    (N'products.write',      N'Создание, изменение, архивация и удаление товаров'),
    (N'delivery.map.read',   N'Просмотр карты доставки и клиентов'),
    (N'warehouses.read',     N'Просмотр складов и остатков'),
    (N'warehouses.write',    N'Корректировка остатков на складах'),
    (N'users.read',          N'Просмотр списка пользователей'),
    (N'users.roles.write',   N'Изменение ролей пользователей'),
    (N'users.status.write',  N'Блокировка и разблокировка пользователей'),
    (N'logs.read',           N'Просмотр журнала аудита'),
    (N'stats.read',          N'Просмотр аналитики дашборда')
) AS src (code, description)
ON target.code = src.code
WHEN MATCHED THEN
    UPDATE SET description = src.description
WHEN NOT MATCHED THEN
    INSERT (code, description) VALUES (src.code, src.description);
GO

-- 3. Матрица «Роль -> Разрешение»
;WITH matrix (role_code, perm_code) AS (
    SELECT N'customer', v.p FROM (VALUES (N'profile.read'),(N'profile.write'),(N'orders.own'),(N'orders.create')) v(p)
    UNION ALL
    SELECT N'manager', v.p FROM (VALUES
        (N'profile.read'),(N'profile.write'),(N'orders.own'),(N'orders.create'),
        (N'orders.read.all'),(N'orders.update'),(N'products.read.admin'),
        (N'delivery.map.read'),(N'warehouses.read'),(N'users.read'),(N'logs.read'),(N'stats.read')
    ) v(p)
    UNION ALL
    SELECT N'admin', p.code FROM dbo.permissions p
)
MERGE dbo.role_permissions AS target
USING (
    SELECT r.id AS role_id, p.id AS permission_id
    FROM matrix m
    INNER JOIN dbo.roles r ON r.code = m.role_code
    INNER JOIN dbo.permissions p ON p.code = m.perm_code
) AS src
ON target.role_id = src.role_id AND target.permission_id = src.permission_id
WHEN NOT MATCHED THEN
    INSERT (role_id, permission_id) VALUES (src.role_id, src.permission_id);
GO

-- 4. Города присутствия (включая Красноярск)
MERGE dbo.cities AS target
USING (VALUES
    (N'krs', N'Красноярск',      N'Красноярский край',         56.009100, 92.872600, 7, 1),
    (N'msk', N'Москва',          N'Москва и область',          55.755800, 37.617300, 3, 1),
    (N'spb', N'Санкт-Петербург', N'Санкт-Петербург и ЛО',      59.934300, 30.335100, 3, 1),
    (N'kzn', N'Казань',          N'Республика Татарстан',      55.796300, 49.108800, 3, 2),
    (N'nsk', N'Новосибирск',     N'Новосибирская область',     55.030200, 82.920400, 7, 2)
) AS src (code, name, region, lat, lng, timezone_offset, delivery_base_days)
ON target.code = src.code
WHEN MATCHED THEN
    UPDATE SET name = src.name, region = src.region, lat = src.lat, lng = src.lng,
               timezone_offset = src.timezone_offset, delivery_base_days = src.delivery_base_days
WHEN NOT MATCHED THEN
    INSERT (code, name, region, lat, lng, timezone_offset, delivery_base_days)
    VALUES (src.code, src.name, src.region, src.lat, src.lng, src.timezone_offset, src.delivery_base_days);
GO

-- 5. Склады (по одному в каждом городе)
MERGE dbo.warehouses AS target
USING (
    SELECT v.code, c.id AS city_id, v.name, v.address, v.lat, v.lng, v.handling_minutes, v.cutoff_time, v.phone
    FROM (VALUES
        (N'wh-krs', N'krs', N'Склад «Красноярск Техника»',                N'ул. Телевизорная, 1, стр. 10', 56.022700, 92.801200, 60, N'20:00', N'+7 391 120-10-05'),
        (N'wh-msk', N'msk', N'Склад «Красноярск Техника — Москва»',       N'ул. Складочная, 1, стр. 18',   55.728000, 37.588000, 60, N'20:00', N'+7 495 120-10-01'),
        (N'wh-spb', N'spb', N'Склад «Красноярск Техника — Петербург»',    N'Софийская ул., 60, корп. 2',   59.855000, 30.395000, 75, N'19:00', N'+7 812 120-10-02'),
        (N'wh-kzn', N'kzn', N'Склад «Красноярск Техника — Казань»',       N'ул. Тэцевская, 5',             55.827000, 49.113000, 90, N'18:00', N'+7 843 120-10-03'),
        (N'wh-nsk', N'nsk', N'Склад «Красноярск Техника — Новосибирск»',  N'ул. Станционная, 30, корп. 4', 54.998000, 82.892000, 90, N'18:00', N'+7 383 120-10-04')
    ) v (code, city_code, name, address, lat, lng, handling_minutes, cutoff_time, phone)
    INNER JOIN dbo.cities c ON c.code = v.city_code
) AS src
ON target.code = src.code
WHEN MATCHED THEN
    UPDATE SET city_id = src.city_id, name = src.name, address = src.address,
               lat = src.lat, lng = src.lng, handling_minutes = src.handling_minutes,
               cutoff_time = src.cutoff_time, phone = src.phone
WHEN NOT MATCHED THEN
    INSERT (code, city_id, name, address, lat, lng, handling_minutes, cutoff_time, phone)
    VALUES (src.code, src.city_id, src.name, src.address, src.lat, src.lng, src.handling_minutes, src.cutoff_time, src.phone);
GO

-- 6. Пункты выдачи заказов (15 ПВЗ)
MERGE dbo.pickup_points AS target
USING (
    SELECT v.code, c.id AS city_id, w.id AS warehouse_id, v.name, v.address, v.lat, v.lng, v.hours, v.phone, v.features
    FROM (VALUES
        (N'pvz-krs-center',      N'krs', N'wh-krs', N'Красноярск Техника — Центр',            N'ул. Карла Маркса, 112',                    56.010300, 92.856200, N'10:00–22:00', N'+7 391 120-20-01', N'["шоурум","примерка","центр"]'),
        (N'pvz-krs-vzletka',     N'krs', N'wh-krs', N'Красноярск Техника — Взлётка',          N'ул. 78 Добровольческой бригады, 11',       56.042000, 92.910500, N'10:00–21:00', N'+7 391 120-20-02', N'["парковка","примерка"]'),
        (N'pvz-krs-akadem',      N'krs', N'wh-krs', N'Красноярск Техника — Академгородок',    N'ул. Академика Киренского, 29',             56.008300, 92.800700, N'09:00–21:00', N'+7 391 120-20-03', N'["парковка","у университета"]'),
        (N'pvz-msk-artplay',     N'msk', N'wh-msk', N'Красноярск Техника — Артплей',          N'Нижняя Сыромятническая ул., 10, стр. 9',   55.753400, 37.659000, N'10:00–22:00', N'+7 495 120-20-01', N'["шоурум","примерка","парковка"]'),
        (N'pvz-msk-tverskaya',   N'msk', N'wh-msk', N'Красноярск Техника — Тверская',         N'ул. Тверская, 12, стр. 1',                 55.759700, 37.609600, N'09:00–21:00', N'+7 495 120-20-02', N'["центр","метро 2 мин"]'),
        (N'pvz-msk-vdnkh',       N'msk', N'wh-msk', N'Красноярск Техника — ВДНХ',             N'пр-т Мира, 119, стр. 537',                 55.826400, 37.637700, N'10:00–21:00', N'+7 495 120-20-03', N'["парковка","примерка"]'),
        (N'pvz-spb-nevsky',      N'spb', N'wh-spb', N'Красноярск Техника — Невский',          N'Невский пр-т, 74, литера А',               59.931100, 30.360900, N'10:00–22:00', N'+7 812 120-20-01', N'["центр","примерка"]'),
        (N'pvz-spb-petrogradka', N'spb', N'wh-spb', N'Красноярск Техника — Петроградская',    N'Каменноостровский пр-т, 42',               59.964400, 30.311700, N'10:00–21:00', N'+7 812 120-20-02', N'["метро 3 мин","парковка"]'),
        (N'pvz-spb-baltiysky',   N'spb', N'wh-spb', N'Красноярск Техника — Балтийский',       N'наб. Обводного канала, 120',               59.907900, 30.306100, N'09:00–21:00', N'+7 812 120-20-03', N'["у метро","примерка"]'),
        (N'pvz-kzn-baumana',     N'kzn', N'wh-kzn', N'Красноярск Техника — Баумана',          N'ул. Баумана, 44/8',                        55.790300, 49.122100, N'10:00–22:00', N'+7 843 120-20-01', N'["центр","примерка"]'),
        (N'pvz-kzn-mega',        N'kzn', N'wh-kzn', N'Красноярск Техника — Мега Казань',      N'пр-т Победы, 141',                         55.763500, 49.191000, N'10:00–22:00', N'+7 843 120-20-02', N'["парковка","примерка"]'),
        (N'pvz-kzn-innopolis',   N'kzn', N'wh-kzn', N'Красноярск Техника — Иннополис',        N'ул. Университетская, 7',                   55.752000, 48.744000, N'09:00–20:00', N'+7 843 120-20-03', N'["парковка"]'),
        (N'pvz-nsk-krasny',      N'nsk', N'wh-nsk', N'Красноярск Техника — Красный',          N'Красный пр-т, 101, 2 этаж',                55.030200, 82.920400, N'10:00–22:00', N'+7 383 120-20-01', N'["центр","примерка"]'),
        (N'pvz-nsk-akadem',      N'nsk', N'wh-nsk', N'Красноярск Техника — Академ',           N'пр-т Академика Лаврентьева, 6',            54.847700, 83.093200, N'10:00–21:00', N'+7 383 120-20-02', N'["парковка","метро 5 мин"]'),
        (N'pvz-nsk-mega',        N'nsk', N'wh-nsk', N'Красноярск Техника — Мега Новосибирск', N'ул. Ватутина, 107',                        54.938000, 82.925000, N'10:00–22:00', N'+7 383 120-20-03', N'["парковка","примерка"]')
    ) v (code, city_code, wh_code, name, address, lat, lng, hours, phone, features)
    INNER JOIN dbo.cities c     ON c.code = v.city_code
    INNER JOIN dbo.warehouses w ON w.code = v.wh_code
) AS src
ON target.code = src.code
WHEN MATCHED THEN
    UPDATE SET city_id = src.city_id, warehouse_id = src.warehouse_id, name = src.name,
               address = src.address, lat = src.lat, lng = src.lng,
               working_hours = src.hours, phone = src.phone, features_json = src.features
WHEN NOT MATCHED THEN
    INSERT (code, city_id, warehouse_id, name, address, lat, lng, working_hours, phone, features_json)
    VALUES (src.code, src.city_id, src.warehouse_id, src.name, src.address, src.lat, src.lng, src.hours, src.phone, src.features);
GO

-- 7. Категории товаров (8 категорий)
MERGE dbo.categories AS target
USING (VALUES
    (N'smartphones', N'Смартфоны',  N'phone'),
    (N'laptops',     N'Ноутбуки',   N'laptop'),
    (N'audio',       N'Аудио',      N'audio'),
    (N'wearables',   N'Гаджеты',    N'watch'),
    (N'tablets',     N'Планшеты',   N'tablet'),
    (N'gaming',      N'Гейминг',    N'gamepad'),
    (N'accessories', N'Аксессуары', N'keyboard'),
    (N'monitors',    N'Мониторы',   N'monitor')
) AS src (slug, name, icon)
ON target.slug = src.slug
WHEN MATCHED THEN
    UPDATE SET name = src.name, icon = src.icon
WHEN NOT MATCHED THEN
    INSERT (slug, name, icon) VALUES (src.slug, src.name, src.icon);
GO


-- Фиксируем миграции как применённые, чтобы Node-мигратор не дублировал их
MERGE dbo.schema_migrations AS target
USING (VALUES
    (N'001_init_schema.sql'),
    (N'002_indexes.sql'),
    (N'003_views.sql'),
    (N'004_triggers_and_procedures.sql'),
    (N'005_seed_reference_data.sql')
) AS src (filename)
ON target.filename = src.filename
WHEN NOT MATCHED THEN
    INSERT (filename) VALUES (src.filename);
GO

PRINT N'База данных KrasTechMarket успешно развёрнута.';
GO
