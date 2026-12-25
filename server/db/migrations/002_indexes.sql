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
