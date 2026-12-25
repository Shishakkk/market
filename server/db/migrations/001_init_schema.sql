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
