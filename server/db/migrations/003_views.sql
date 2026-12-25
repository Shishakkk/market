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
