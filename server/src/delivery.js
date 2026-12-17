/**
 * Логистический слой Красноярск Техника.
 *
 * Здесь живут «реальная карта», склады, пункты выдачи и расчёт сроков.
 * Модуль намеренно не зависит от Store: на вход приходят обычные массивы,
 * поэтому его можно использовать и в API, и в seed, и в тестах.
 */

export const CITIES = [
  {
    id: 'krs',
    name: 'Красноярск',
    region: 'Красноярский край',
    center: { lat: 56.0091, lng: 92.8726 }
  },
  {
    id: 'msk',
    name: 'Москва',
    region: 'Москва и область',
    center: { lat: 55.7558, lng: 37.6173 }
  },
  {
    id: 'spb',
    name: 'Санкт-Петербург',
    region: 'Санкт-Петербург и ЛО',
    center: { lat: 59.9343, lng: 30.3351 }
  },
  {
    id: 'kzn',
    name: 'Казань',
    region: 'Республика Татарстан',
    center: { lat: 55.7963, lng: 49.1088 }
  },
  {
    id: 'nsk',
    name: 'Новосибирск',
    region: 'Новосибирская область',
    center: { lat: 55.0302, lng: 82.9204 }
  }
];

export const DEFAULT_CITY = CITIES[0].name;

export const WAREHOUSES = [
  {
    id: 'wh-krs',
    name: 'Склад «Красноярск Техника»',
    city: 'Красноярск',
    address: 'ул. Телевизорная, 1, стр. 10',
    lat: 56.0227,
    lng: 92.8012,
    handlingMinutes: 60,
    cutoff: '20:00',
    phone: '+7 391 120-10-05'
  },
  {
    id: 'wh-msk',
    name: 'Склад «Красноярск Техника — Москва»',
    city: 'Москва',
    address: 'ул. Складочная, 1, стр. 18',
    lat: 55.728,
    lng: 37.588,
    handlingMinutes: 60,
    cutoff: '20:00',
    phone: '+7 495 120-10-01'
  },
  {
    id: 'wh-spb',
    name: 'Склад «Красноярск Техника — Петербург»',
    city: 'Санкт-Петербург',
    address: 'Софийская ул., 60, корп. 2',
    lat: 59.855,
    lng: 30.395,
    handlingMinutes: 75,
    cutoff: '19:00',
    phone: '+7 812 120-10-02'
  },
  {
    id: 'wh-kzn',
    name: 'Склад «Красноярск Техника — Казань»',
    city: 'Казань',
    address: 'ул. Тэцевская, 5',
    lat: 55.827,
    lng: 49.113,
    handlingMinutes: 90,
    cutoff: '18:00',
    phone: '+7 843 120-10-03'
  },
  {
    id: 'wh-nsk',
    name: 'Склад «Красноярск Техника — Новосибирск»',
    city: 'Новосибирск',
    address: 'ул. Станционная, 30, корп. 4',
    lat: 54.998,
    lng: 82.892,
    handlingMinutes: 90,
    cutoff: '18:00',
    phone: '+7 383 120-10-04'
  }
];

export const PICKUP_POINTS = [
  {
    id: 'pvz-krs-center',
    name: 'Красноярск Техника — Центр',
    city: 'Красноярск',
    address: 'ул. Карла Маркса, 112',
    lat: 56.0103,
    lng: 92.8562,
    hours: '10:00–22:00',
    phone: '+7 391 120-20-01',
    warehouseId: 'wh-krs',
    features: ['шоурум', 'примерка', 'центр']
  },
  {
    id: 'pvz-krs-vzletka',
    name: 'Красноярск Техника — Взлётка',
    city: 'Красноярск',
    address: 'ул. 78 Добровольческой бригады, 11',
    lat: 56.042,
    lng: 92.9105,
    hours: '10:00–21:00',
    phone: '+7 391 120-20-02',
    warehouseId: 'wh-krs',
    features: ['парковка', 'примерка']
  },
  {
    id: 'pvz-krs-akadem',
    name: 'Красноярск Техника — Академгородок',
    city: 'Красноярск',
    address: 'ул. Академика Киренского, 29',
    lat: 56.0083,
    lng: 92.8007,
    hours: '09:00–21:00',
    phone: '+7 391 120-20-03',
    warehouseId: 'wh-krs',
    features: ['парковка', 'у университета']
  },
  {
    id: 'pvz-msk-artplay',
    name: 'Красноярск Техника — Артплей',
    city: 'Москва',
    address: 'Нижняя Сыромятническая ул., 10, стр. 9',
    lat: 55.7534,
    lng: 37.659,
    hours: '10:00–22:00',
    phone: '+7 495 120-20-01',
    warehouseId: 'wh-msk',
    features: ['шоурум', 'примерка', 'парковка']
  },
  {
    id: 'pvz-msk-tverskaya',
    name: 'Красноярск Техника — Тверская',
    city: 'Москва',
    address: 'ул. Тверская, 12, стр. 1',
    lat: 55.7597,
    lng: 37.6096,
    hours: '09:00–21:00',
    phone: '+7 495 120-20-02',
    warehouseId: 'wh-msk',
    features: ['центр', 'метро 2 мин']
  },
  {
    id: 'pvz-msk-vdnkh',
    name: 'Красноярск Техника — ВДНХ',
    city: 'Москва',
    address: 'пр-т Мира, 119, стр. 537',
    lat: 55.8264,
    lng: 37.6377,
    hours: '10:00–21:00',
    phone: '+7 495 120-20-03',
    warehouseId: 'wh-msk',
    features: ['парковка', 'примерка']
  },
  {
    id: 'pvz-spb-nevsky',
    name: 'Красноярск Техника — Невский',
    city: 'Санкт-Петербург',
    address: 'Невский пр-т, 74, литера А',
    lat: 59.9311,
    lng: 30.3609,
    hours: '10:00–22:00',
    phone: '+7 812 120-20-01',
    warehouseId: 'wh-spb',
    features: ['центр', 'примерка']
  },
  {
    id: 'pvz-spb-petrogradka',
    name: 'Красноярск Техника — Петроградская',
    city: 'Санкт-Петербург',
    address: 'Каменноостровский пр-т, 42',
    lat: 59.9644,
    lng: 30.3117,
    hours: '10:00–21:00',
    phone: '+7 812 120-20-02',
    warehouseId: 'wh-spb',
    features: ['метро 3 мин', 'парковка']
  },
  {
    id: 'pvz-spb-baltiysky',
    name: 'Красноярск Техника — Балтийский',
    city: 'Санкт-Петербург',
    address: 'наб. Обводного канала, 120',
    lat: 59.9079,
    lng: 30.3061,
    hours: '09:00–21:00',
    phone: '+7 812 120-20-03',
    warehouseId: 'wh-spb',
    features: ['у метро', 'примерка']
  },
  {
    id: 'pvz-kzn-baumana',
    name: 'Красноярск Техника — Баумана',
    city: 'Казань',
    address: 'ул. Баумана, 44/8',
    lat: 55.7903,
    lng: 49.1221,
    hours: '10:00–22:00',
    phone: '+7 843 120-20-01',
    warehouseId: 'wh-kzn',
    features: ['центр', 'примерка']
  },
  {
    id: 'pvz-kzn-mega',
    name: 'Красноярск Техника — Мега Казань',
    city: 'Казань',
    address: 'пр-т Победы, 141',
    lat: 55.7635,
    lng: 49.191,
    hours: '10:00–22:00',
    phone: '+7 843 120-20-02',
    warehouseId: 'wh-kzn',
    features: ['парковка', 'примерка']
  },
  {
    id: 'pvz-kzn-innopolis',
    name: 'Красноярск Техника — Иннополис',
    city: 'Казань',
    address: 'ул. Университетская, 7',
    lat: 55.752,
    lng: 48.744,
    hours: '09:00–20:00',
    phone: '+7 843 120-20-03',
    warehouseId: 'wh-kzn',
    features: ['парковка']
  },
  {
    id: 'pvz-nsk-krasny',
    name: 'Красноярск Техника — Красный',
    city: 'Новосибирск',
    address: 'Красный пр-т, 101, 2 этаж',
    lat: 55.0302,
    lng: 82.9204,
    hours: '10:00–22:00',
    phone: '+7 383 120-20-01',
    warehouseId: 'wh-nsk',
    features: ['центр', 'примерка']
  },
  {
    id: 'pvz-nsk-akadem',
    name: 'Красноярск Техника — Академ',
    city: 'Новосибирск',
    address: 'пр-т Академика Лаврентьева, 6',
    lat: 54.8477,
    lng: 83.0932,
    hours: '10:00–21:00',
    phone: '+7 383 120-20-02',
    warehouseId: 'wh-nsk',
    features: ['парковка', 'метро 5 мин']
  },
  {
    id: 'pvz-nsk-mega',
    name: 'Красноярск Техника — Мега Новосибирск',
    city: 'Новосибирск',
    address: 'ул. Ватутина, 107',
    lat: 54.938,
    lng: 82.925,
    hours: '10:00–22:00',
    phone: '+7 383 120-20-03',
    warehouseId: 'wh-nsk',
    features: ['парковка', 'примерка']
  }
];

/** Адреса демо-пользователей: они же точки на карте. */
export const DEMO_USER_LOCATIONS = {
  'admin@krastech.ru': {
    address: 'ул. Лесная, 5, кв. 12',
    lat: 55.7799,
    lng: 37.5881
  },
  'manager@krastech.ru': {
    address: 'Лиговский пр-т, 30, кв. 7',
    lat: 59.9275,
    lng: 30.3628
  },
  'anna@example.com': {
    address: 'ул. Тверская, 18, кв. 42',
    lat: 55.7649,
    lng: 37.6055
  },
  'dmitry@example.com': {
    address: 'Невский пр-т, 74, кв. 11',
    lat: 59.9311,
    lng: 30.3609
  },
  'sofia@example.com': {
    address: 'ул. Баумана, 9, кв. 5',
    lat: 55.7903,
    lng: 49.1221
  },
  'ilya@example.com': {
    address: 'Красный пр-т, 101, кв. 88',
    lat: 55.0302,
    lng: 82.9204
  },
  'ekaterina@example.com': {
    address: 'проспект Мира, 91, кв. 25',
    lat: 56.0109,
    lng: 92.8568
  }
};

/**
 * Условное геокодирование. В реальном проекте здесь был бы Яндекс.Карты /
 * DaData, а в демо — узнаваемые улицы и детерминированное смещение от центра.
 */
const STREET_HINTS = [
  { city: 'Красноярск', pattern: /мира/i, lat: 56.0109, lng: 92.8568, label: 'проспект Мира' },
  { city: 'Красноярск', pattern: /ленина/i, lat: 56.0154, lng: 92.8913, label: 'улица Ленина' },
  { city: 'Красноярск', pattern: /карла маркса/i, lat: 56.0103, lng: 92.8562, label: 'улица Карла Маркса' },
  { city: 'Красноярск', pattern: /киренск/i, lat: 56.0083, lng: 92.8007, label: 'улица Академика Киренского' },
  { city: 'Красноярск', pattern: /добровольческ/i, lat: 56.042, lng: 92.9105, label: 'улица 78 Добровольческой бригады' },
  { city: 'Москва', pattern: /тверск/i, lat: 55.7649, lng: 37.6055, label: 'Тверская улица' },
  { city: 'Москва', pattern: /лесн/i, lat: 55.7799, lng: 37.5881, label: 'Лесная улица' },
  { city: 'Москва', pattern: /арбат/i, lat: 55.7517, lng: 37.593, label: 'Арбат' },
  { city: 'Москва', pattern: /ленинск/i, lat: 55.708, lng: 37.582, label: 'Ленинский проспект' },
  { city: 'Санкт-Петербург', pattern: /невск/i, lat: 59.9311, lng: 30.3609, label: 'Невский проспект' },
  { city: 'Санкт-Петербург', pattern: /лиговск/i, lat: 59.9275, lng: 30.3628, label: 'Лиговский проспект' },
  { city: 'Санкт-Петербург', pattern: /садов/i, lat: 59.9306, lng: 30.325, label: 'Садовая улица' },
  { city: 'Казань', pattern: /баумана/i, lat: 55.7903, lng: 49.1221, label: 'улица Баумана' },
  { city: 'Казань', pattern: /победы/i, lat: 55.7635, lng: 49.191, label: 'проспект Победы' },
  { city: 'Казань', pattern: /кремл/i, lat: 55.7989, lng: 49.1055, label: 'Кремлёвская улица' },
  { city: 'Новосибирск', pattern: /красн/i, lat: 55.0302, lng: 82.9204, label: 'Красный проспект' },
  { city: 'Новосибирск', pattern: /ленина/i, lat: 55.0287, lng: 82.9211, label: 'улица Ленина' },
  { city: 'Новосибирск', pattern: /ватутин/i, lat: 54.938, lng: 82.925, label: 'улица Ватутина' }
];

const WAREHOUSE_WEIGHTS = {
  'wh-krs': 0.3,
  'wh-msk': 0.24,
  'wh-spb': 0.18,
  'wh-kzn': 0.15,
  'wh-nsk': 0.13
};

export function getCity(name) {
  const needle = String(name || '').trim().toLowerCase();
  return (
    CITIES.find((city) => city.name.toLowerCase() === needle) ??
    CITIES.find((city) => city.id === needle) ??
    CITIES.find((city) => city.name.toLowerCase().startsWith(needle) && needle.length >= 3) ??
    null
  );
}

export function cityNames() {
  return CITIES.map((city) => city.name);
}

export function cloneWarehouses() {
  return WAREHOUSES.map((warehouse) => ({ ...warehouse }));
}

export function clonePickupPoints() {
  return PICKUP_POINTS.map((point) => ({ ...point, features: [...point.features] }));
}

export function haversineKm(a, b) {
  if (!a || !b) return 0;
  const toRad = (value) => (Number(value) * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function roundKm(value) {
  return Math.round(Number(value || 0) * 10) / 10;
}

function hashString(value) {
  let hash = 0;
  for (const char of String(value || '')) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }
  return hash;
}

/**
 * Возвращает координату адреса. Если улица не из демо-карты, ставит точку
 * рядом с центром города — расчёт всё равно останется предсказуемым.
 */
export function resolveLocation(cityName, address) {
  const city = getCity(cityName) ?? CITIES[0];
  const text = String(address || '').trim();
  const hint = STREET_HINTS.find(
    (item) => item.city === city.name && item.pattern.test(text)
  );

  if (hint) {
    return {
      city: city.name,
      address: text,
      lat: hint.lat,
      lng: hint.lng,
      precision: 'street',
      label: hint.label
    };
  }

  if (!text) {
    return {
      city: city.name,
      address: '',
      lat: city.center.lat,
      lng: city.center.lng,
      precision: 'city',
      label: city.name
    };
  }

  const hash = hashString(`${city.name}:${text.toLowerCase()}`);
  const angle = ((hash % 360) * Math.PI) / 180;
  const radiusKm = 1.2 + (hash % 55) / 10;
  const lat = city.center.lat + (Math.cos(angle) * radiusKm) / 111;
  const lng =
    city.center.lng + (Math.sin(angle) * radiusKm) / (111 * Math.cos((city.center.lat * Math.PI) / 180));

  return {
    city: city.name,
    address: text,
    lat: Math.round(lat * 1e6) / 1e6,
    lng: Math.round(lng * 1e6) / 1e6,
    precision: 'city',
    label: city.name
  };
}

export function locationForUser(user) {
  const preset = DEMO_USER_LOCATIONS[String(user?.email || '').toLowerCase()];
  const presetCity = preset ? getCityByPoint(preset)?.name : null;
  const addressText = String(user?.address || '').trim();
  const matchesPresetAddress =
    !addressText || (preset && addressText.toLowerCase() === preset.address.toLowerCase());
  if (
    preset &&
    (!user.city || !presetCity || presetCity === user.city) &&
    matchesPresetAddress
  ) {
    return {
      city: user.city || presetCity || DEFAULT_CITY,
      address: user.address || preset.address,
      lat: preset.lat,
      lng: preset.lng,
      precision: 'street',
      label: preset.address
    };
  }

  const city = getCity(user?.city) ?? CITIES[0];
  const address = user?.address || '';
  return resolveLocation(city.name, address);
}

function getCityByPoint(point) {
  return CITIES.find((city) => haversineKm(city.center, point) < 120) ?? null;
}

export function warehouseById(warehouseId, warehouseList = WAREHOUSES) {
  return warehouseList.find((warehouse) => warehouse.id === warehouseId) ?? null;
}

export function pickupPointById(pointId, pointList = PICKUP_POINTS) {
  return pointList.find((point) => point.id === pointId) ?? null;
}

export function pointsInCity(cityName, pointList = PICKUP_POINTS) {
  const exact = pointList.filter((point) => point.city === cityName);
  if (exact.length) return exact;
  return [...pointList];
}

export function nearestPickupPoint(destination, pointList = PICKUP_POINTS, cityName = null) {
  const candidates = cityName
    ? pointsInCity(cityName, pointList)
    : pointList.filter(
        (point) => haversineKm(destination, point) < 120
      );
  const pool = candidates.length ? candidates : pointList;
  let best = null;
  for (const point of pool) {
    const distance = haversineKm(destination, point);
    if (!best || distance < best.distance) best = { point, distance };
  }
  return best;
}

/**
 * Раскладываем остаток товара по складам. Сумма всегда равна исходному
 * aggregate stock, а минимальные партии получают все склады.
 */
export function buildInitialStocks(productList, warehouseList = WAREHOUSES) {
  const stocks = [];
  for (const product of productList) {
    const total = Math.max(0, Number(product.stock) || 0);
    const weights = warehouseList.map((warehouse) => WAREHOUSE_WEIGHTS[warehouse.id] ?? 0.1);
    const weightSum = weights.reduce((sum, value) => sum + value, 0) || 1;
    const parts = weights.map((weight) => Math.floor((total * weight) / weightSum));
    let left = total - parts.reduce((sum, value) => sum + value, 0);
    // Сначала добиваем склады с наибольшим дробным остатком, затем по порядку.
    const order = weights
      .map((weight, index) => ({
        index,
        fraction: (total * weight) / weightSum - parts[index]
      }))
      .sort((a, b) => b.fraction - a.fraction || a.index - b.index);
    let cursor = 0;
    while (left > 0) {
      parts[order[cursor % order.length].index] += 1;
      left -= 1;
      cursor += 1;
    }
    warehouseList.forEach((warehouse, index) => {
      stocks.push({
        warehouseId: warehouse.id,
        productId: product.id,
        qty: parts[index],
        reserved: 0,
        updatedAt: new Date().toISOString()
      });
    });
  }
  return stocks;
}

export function stockFor(stocks, warehouseId, productId) {
  return stocks.find(
    (stock) => stock.warehouseId === warehouseId && stock.productId === productId
  ) ?? null;
}

export function stockQty(stocks, warehouseId, productId) {
  return Math.max(0, Number(stockFor(stocks, warehouseId, productId)?.qty) || 0);
}

export function totalStock(stocks, productId) {
  return stocks
    .filter((stock) => stock.productId === productId)
    .reduce((sum, stock) => sum + Math.max(0, Number(stock.qty) || 0), 0);
}

function normalizedItems(items) {
  const map = new Map();
  for (const request of Array.isArray(items) ? items : []) {
    const productId = String(request?.productId || '').trim();
    const qty = Math.min(Math.max(Math.trunc(Number(request?.qty) || 1), 1), 30);
    if (!productId) continue;
    map.set(productId, (map.get(productId) || 0) + qty);
  }
  return [...map].map(([productId, qty]) => ({ productId, qty }));
}

/**
 * Распределение заказа по складам: сначала свой город, потом ближайшие.
 * Возвращает и полный план, и дефицит — удобно и для quote, и для заказа.
 */
export function allocateStock({
  products,
  stocks,
  warehouses,
  items,
  destination
}) {
  const normalized = normalizedItems(items);
  const warehouseOrder = [...warehouses].sort((a, b) => {
    const aLocal = a.city === destination.city ? 0 : 1;
    const bLocal = b.city === destination.city ? 0 : 1;
    if (aLocal !== bLocal) return aLocal - bLocal;
    return haversineKm(destination, a) - haversineKm(destination, b);
  });
  const allocations = new Map();
  const shortages = [];
  const stockItems = [];

  for (const request of normalized) {
    const product = products.find((item) => item.id === request.productId);
    if (!product || product.active === false) {
      shortages.push({
        productId: request.productId,
        title: product?.title ?? request.productId,
        requested: request.qty,
        available: 0,
        reason: 'product_unavailable'
      });
      continue;
    }

    const byWarehouse = warehouses.map((warehouse) => ({
      warehouseId: warehouse.id,
      warehouseName: warehouse.name,
      city: warehouse.city,
      qty: stockQty(stocks, warehouse.id, product.id)
    }));
    const available = byWarehouse.reduce((sum, row) => sum + row.qty, 0);
    stockItems.push({
      productId: product.id,
      title: product.title,
      image: product.image,
      price: product.price,
      requested: request.qty,
      available,
      enough: available >= request.qty,
      byWarehouse
    });

    let remaining = request.qty;
    for (const warehouse of warehouseOrder) {
      if (remaining <= 0) break;
      const availableHere = stockQty(stocks, warehouse.id, product.id);
      if (availableHere <= 0) continue;
      const take = Math.min(remaining, availableHere);
      if (!allocations.has(warehouse.id)) {
        allocations.set(warehouse.id, {
          warehouseId: warehouse.id,
          warehouseName: warehouse.name,
          city: warehouse.city,
          lat: warehouse.lat,
          lng: warehouse.lng,
          handlingMinutes: warehouse.handlingMinutes,
          items: [],
          units: 0
        });
      }
      const allocation = allocations.get(warehouse.id);
      allocation.items.push({
        productId: product.id,
        title: product.title,
        image: product.image,
        price: product.price,
        qty: take
      });
      allocation.units += take;
      remaining -= take;
    }

    if (remaining > 0) {
      shortages.push({
        productId: product.id,
        title: product.title,
        requested: request.qty,
        available,
        missing: remaining,
        reason: 'out_of_stock'
      });
    }
  }

  return {
    items: stockItems,
    allocations: [...allocations.values()].map((allocation) => ({ ...allocation })),
    shortages,
    complete: shortages.length === 0,
    units: [...allocations.values()].reduce((sum, allocation) => sum + allocation.units, 0)
  };
}

function timeLabel(date) {
  return new Intl.DateTimeFormat('ru-RU', {
    hour: '2-digit',
    minute: '2-digit'
  }).format(date);
}

function dayLabel(date, now) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const target = new Date(date);
  target.setHours(0, 0, 0, 0);
  const diff = Math.round((target - start) / 86400000);
  if (diff <= 0) return 'Сегодня';
  if (diff === 1) return 'Завтра';
  if (diff === 2) return 'Послезавтра';
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' }).format(date);
}

export function etaWindow(minutes, now = new Date()) {
  const safeMinutes = Math.max(15, Math.round(Number(minutes) || 0));
  const from = new Date(now.getTime() + safeMinutes * 60000);
  const to = new Date(from.getTime() + 60 * 60000);
  return {
    etaMinutes: safeMinutes,
    etaFrom: from.toISOString(),
    etaTo: to.toISOString(),
    etaLabel: `${dayLabel(from, now)}, ${timeLabel(from)}–${timeLabel(to)}`
  };
}

function handlingFor(allocations, fallbackWarehouse) {
  if (allocations.length) {
    return Math.max(...allocations.map((allocation) => allocation.handlingMinutes || 60));
  }
  return fallbackWarehouse?.handlingMinutes ?? 60;
}

function travelDetails(distanceKm) {
  const walk = distanceKm <= 3;
  const speed = walk ? 4.7 : 22;
  const minutes = Math.max(4, Math.round((distanceKm / speed) * 60));
  return {
    travelMinutes: minutes,
    travelMode: walk ? 'walk' : 'car',
    travelLabel: walk ? `~${minutes} мин пешком` : `~${minutes} мин на машине`
  };
}

function pickupReadyMinutes({ allocations, warehouses, point, localWarehouse }) {
  const sources = allocations.length
    ? allocations
    : localWarehouse
      ? [localWarehouse]
      : [];
  let maxDistance = 0;
  for (const source of sources) {
    const warehouse =
      warehouses.find((item) => item.id === source.id || item.id === source.warehouseId) ?? null;
    if (warehouse) maxDistance = Math.max(maxDistance, haversineKm(warehouse, point));
  }
  const handling = handlingFor(allocations, localWarehouse);
  const consolidation = maxDistance > 0 ? Math.round((maxDistance / 45) * 60) : 10;
  return handling + consolidation + 20;
}

/**
 * Главный расчёт: остатки, ближайший ПВЗ, сроки и стоимость доставки.
 * Ничего не мутирует — заказ спишет остатки отдельно.
 */
export function buildDeliveryQuote({
  products,
  stocks,
  warehouses,
  pickupPoints,
  city,
  address,
  items = [],
  mode = 'courier',
  pointId = null,
  destination: destinationOverride = null
}) {
  const cityInfo = getCity(city);
  if (!cityInfo) {
    const error = new Error('Доставка в этот город пока недоступна');
    error.status = 422;
    error.code = 'city_not_supported';
    throw error;
  }
  const destination =
    destinationOverride &&
    Number.isFinite(Number(destinationOverride.lat)) &&
    Number.isFinite(Number(destinationOverride.lng))
      ? {
          city: cityInfo.name,
          address,
          lat: Number(destinationOverride.lat),
          lng: Number(destinationOverride.lng),
          precision: destinationOverride.precision || 'geocoded',
          label: destinationOverride.label || address
        }
      : resolveLocation(cityInfo.name, address);
  const allocationResult = allocateStock({
    products,
    stocks,
    warehouses,
    items,
    destination
  });
  const points = pointsInCity(cityInfo.name, pickupPoints);
  const pointQuotes = points
    .map((point) => {
      const distanceKm = roundKm(haversineKm(destination, point));
      const localWarehouse = warehouseById(point.warehouseId, warehouses);
      const readyMinutes = Math.max(
        25,
        pickupReadyMinutes({
          allocations: allocationResult.allocations,
          warehouses,
          point,
          localWarehouse
        })
      );
      const eta = etaWindow(readyMinutes);
      return {
        ...point,
        distanceKm,
        ...travelDetails(distanceKm),
        readyMinutes,
        etaLabel: eta.etaLabel,
        etaFrom: eta.etaFrom,
        etaTo: eta.etaTo,
        isNearest: false,
        available: allocationResult.complete
      };
    })
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .map((point, index) => ({ ...point, isNearest: index === 0 }));

  let selectedPoint = pointId
    ? pointQuotes.find((point) => point.id === pointId) ?? null
    : pointQuotes[0] ?? null;
  if (!selectedPoint && pointId) {
    const global = pickupPointById(pointId, pickupPoints);
    if (global) {
      const distanceKm = roundKm(haversineKm(destination, global));
      selectedPoint = {
        ...global,
        distanceKm,
        ...travelDetails(distanceKm),
        readyMinutes: 180,
        etaLabel: etaWindow(180).etaLabel,
        isNearest: false,
        available: allocationResult.complete
      };
    }
  }
  if (!selectedPoint) selectedPoint = pointQuotes[0] ?? null;

  const localWarehouse =
    warehouses.find((warehouse) => warehouse.city === cityInfo.name) ?? warehouses[0] ?? null;
  const handling = handlingFor(allocationResult.allocations, localWarehouse);

  // Курьер: считаем от самого дальнего склада, который реально отгружает заказ.
  const sourceWarehouses = allocationResult.allocations.length
    ? allocationResult.allocations
        .map((allocation) =>
          warehouses.find((warehouse) => warehouse.id === allocation.warehouseId)
        )
        .filter(Boolean)
    : localWarehouse
      ? [localWarehouse]
      : [];
  const courierDistance = sourceWarehouses.length
    ? Math.max(...sourceWarehouses.map((warehouse) => haversineKm(warehouse, destination)))
    : 0;
  const intercity = courierDistance > 80;
  const courierMinutes = intercity
    ? handling + Math.max(1, Math.ceil(courierDistance / 450)) * 24 * 60 + 120
    : handling + Math.round((courierDistance / 35) * 60) + 15;
  const courierEta = etaWindow(courierMinutes);
  const subtotal = allocationResult.items.reduce(
    (sum, item) => sum + (Number(item.price) || 0) * item.requested,
    0
  );
  const courierPrice = subtotal >= 5000 ? 0 : 490;

  const pickupDistance = selectedPoint
    ? roundKm(haversineKm(destination, selectedPoint))
    : 0;
  const pickupTiming = selectedPoint
    ? {
        ...selectedPoint,
        distanceKm: pickupDistance,
        ...travelDetails(pickupDistance)
      }
    : null;
  const pickupMinutes = pickupTiming?.readyMinutes ?? 0;
  const pickupEta = etaWindow(pickupMinutes);

  const isPickup = mode === 'pickup';
  return {
    destination,
    mode: isPickup ? 'pickup' : 'courier',
    available: allocationResult.complete,
    shortages: allocationResult.shortages,
    stock: {
      items: allocationResult.items,
      totalUnits: allocationResult.items.reduce((sum, item) => sum + item.available, 0)
    },
    allocations: allocationResult.allocations.map((allocation) => ({
      warehouseId: allocation.warehouseId,
      warehouseName: allocation.warehouseName,
      city: allocation.city,
      units: allocation.units,
      items: allocation.items
    })),
    fulfillment: {
      warehouseCount: allocationResult.allocations.length,
      units: allocationResult.units
    },
    nearestPointId: pointQuotes[0]?.id ?? null,
    selectedPointId: selectedPoint?.id ?? null,
    pickupPoints: pointQuotes,
    selectedPoint: pickupTiming,
    pickup: pickupTiming
      ? {
          ...pickupTiming,
          etaMinutes: pickupMinutes,
          etaLabel: pickupEta.etaLabel,
          etaFrom: pickupEta.etaFrom,
          etaTo: pickupEta.etaTo,
          sourceWarehouses: allocationResult.allocations.map((allocation) => ({
            warehouseId: allocation.warehouseId,
            name: allocation.warehouseName,
            city: allocation.city
          }))
        }
      : null,
    courier: {
      distanceKm: roundKm(courierDistance),
      etaMinutes: courierEta.etaMinutes,
      etaFrom: courierEta.etaFrom,
      etaTo: courierEta.etaTo,
      etaLabel: courierEta.etaLabel,
      price: courierPrice,
      intercity,
      sourceWarehouses: allocationResult.allocations.map((allocation) => ({
        warehouseId: allocation.warehouseId,
        name: allocation.warehouseName,
        city: allocation.city
      }))
    },
    deliveryPrice: isPickup ? 0 : courierPrice,
    calculatedAt: new Date().toISOString()
  };
}

/** Компактная карточка пользователя для админской карты. */
export function describeUserDelivery(user, pointList = PICKUP_POINTS, warehouseList = WAREHOUSES) {
  const location =
    user.location && Number.isFinite(Number(user.location.lat))
      ? { ...user.location, city: user.city }
      : locationForUser(user);
  const destination = {
    city: user.city || location.city,
    address: user.address || location.address || '',
    lat: Number(location.lat),
    lng: Number(location.lng)
  };
  const nearest = nearestPickupPoint(destination, pointList, destination.city);
  if (!nearest) return { user, location: destination, nearestPoint: null, distanceKm: 0 };
  const distanceKm = roundKm(nearest.distance);
  const timing = travelDetails(distanceKm);
  const pointWarehouse = warehouseById(nearest.point.warehouseId, warehouseList);
  const readyMinutes =
    (pointWarehouse?.handlingMinutes ?? 60) +
    Math.round((haversineKm(pointWarehouse ?? nearest.point, nearest.point) / 45) * 60) +
    20;
  return {
    location: destination,
    nearestPoint: nearest.point,
    distanceKm,
    ...timing,
    readyMinutes,
    etaLabel: etaWindow(readyMinutes).etaLabel
  };
}

export function parseItemsQuery(value) {
  return String(value || '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [productId, qty] = part.split(':');
      return { productId, qty: Number(qty) || 1 };
    })
    .filter((item) => item.productId);
}

export function publicDeliveryData(warehouseList, pointList) {
  return {
    cities: CITIES.map((city) => ({ ...city })),
    warehouses: warehouseList.map(({ id, name, city, address, lat, lng, handlingMinutes, cutoff, phone }) => ({
      id,
      name,
      city,
      address,
      lat,
      lng,
      handlingMinutes,
      cutoff,
      phone
    })),
    pickupPoints: pointList.map((point) => ({ ...point, features: [...point.features] }))
  };
}
