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
