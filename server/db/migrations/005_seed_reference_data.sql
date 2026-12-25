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
