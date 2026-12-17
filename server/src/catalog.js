/**
 * Реальный каталог электроники.
 *
 * Названия, характеристики, цены и изображения взяты из открытых источников
 * (официальные сайты производителей и крупные российские магазины) в декабре 2026.
 * Ссылки на источники — в docs/PRODUCT-SOURCES.md. Рейтинги и количество отзывов
 * нужны для демо-интерфейса и не являются официальной статистикой магазина.
 */

export const categories = [
  { id: 'smartphones', name: 'Смартфоны', icon: 'phone' },
  { id: 'laptops', name: 'Ноутбуки', icon: 'laptop' },
  { id: 'audio', name: 'Аудио', icon: 'audio' },
  { id: 'wearables', name: 'Гаджеты', icon: 'watch' },
  { id: 'tablets', name: 'Планшеты', icon: 'tablet' },
  { id: 'gaming', name: 'Гейминг', icon: 'gamepad' },
  { id: 'accessories', name: 'Аксессуары', icon: 'keyboard' },
  { id: 'monitors', name: 'Мониторы', icon: 'monitor' }
];

const product = (data) => ({
  isNew: false,
  isHit: false,
  badge: null,
  oldPrice: null,
  colors: [],
  image: `/media/products/${data.id}.png`,
  ...data
});

export const products = [
  product({
    id: 'iphone-16',
    title: 'iPhone 16 128 ГБ',
    brand: 'Apple',
    category: 'smartphones',
    price: 69250,
    rating: 4.8,
    reviews: 142,
    stock: 12,
    badge: 'Хит',
    isHit: true,
    color: '#aeb8c2',
    colors: ['#1f1f1f', '#f5f5f0', '#f6b5c7', '#a6c7c9', '#5b6ee1'],
    short: 'Смартфон с чипом A18, экраном 6,1″ и камерой 48 Мп',
    description:
      'iPhone 16 получил процессор A18, кнопку управления камерой и обновлённый блок камер с 48 Мп. Экран Super Retina XDR с пиковой яркостью 2000 нит хорошо читается на солнце, а USB-C и быстрая зарядка упрощают повседневное использование.',
    specs: [
      { label: 'Экран', value: '6,1″ Super Retina XDR OLED, 2556×1179' },
      { label: 'Процессор', value: 'Apple A18' },
      { label: 'Память', value: '8 / 128 ГБ' },
      { label: 'Камера', value: '48 Мп + 12 Мп; фронтальная 12 Мп' },
      { label: 'Аккумулятор', value: '3561 мА·ч, USB-C' }
    ]
  }),
  product({
    id: 'galaxy-s25',
    title: 'Galaxy S25 256 ГБ',
    brand: 'Samsung',
    category: 'smartphones',
    price: 68488,
    oldPrice: 91944,
    rating: 4.7,
    reviews: 96,
    stock: 10,
    badge: 'Galaxy AI',
    isNew: true,
    color: '#7f93c4',
    colors: ['#3a4b6b', '#d1d4d8', '#b7e4d0', '#9cc3e6'],
    short: 'Флагман с Galaxy AI, Snapdragon 8 Elite и AMOLED 120 Гц',
    description:
      'Samsung Galaxy S25 — компактный флагман с 6,2-дюймовым Dynamic AMOLED 2X и адаптивной частотой до 120 Гц. Snapdragon 8 Elite for Galaxy отвечает за производительность, а Galaxy AI помогает с переводом, поиском и обработкой снимков.',
    specs: [
      { label: 'Экран', value: '6,2″ Dynamic AMOLED 2X, 2340×1080, 120 Гц' },
      { label: 'Процессор', value: 'Snapdragon 8 Elite for Galaxy' },
      { label: 'Память', value: '12 / 256 ГБ' },
      { label: 'Камера', value: '50 + 12 + 10 Мп; фронтальная 12 Мп' },
      { label: 'Аккумулятор', value: '4000 мА·ч, 25 Вт' }
    ]
  }),
  product({
    id: 'macbook-air-m4',
    title: 'MacBook Air 13″ M4',
    brand: 'Apple',
    category: 'laptops',
    price: 124190,
    rating: 4.9,
    reviews: 74,
    stock: 6,
    badge: 'M4',
    isNew: true,
    isHit: true,
    color: '#a9d6e8',
    colors: ['#a9d6e8', '#e3e4e5', '#f2e8d5', '#2f3439'],
    short: '13,6″ ноутбук на M4 с 16 ГБ памяти и SSD 512 ГБ',
    description:
      'MacBook Air 13 на чипе M4 — тонкий ноутбук для работы и учёбы. Liquid Retina с разрешением 2560×1664, до 18 часов автономности и полностью бесшумное охлаждение делают его удобным для ежедневных поездок.',
    specs: [
      { label: 'Экран', value: '13,6″ Liquid Retina, 2560×1664' },
      { label: 'Процессор', value: 'Apple M4, 10 ядер CPU/GPU' },
      { label: 'Память', value: '16 ГБ / SSD 512 ГБ' },
      { label: 'Автономность', value: 'до 18 часов' },
      { label: 'Вес', value: '1,24 кг' }
    ]
  }),
  product({
    id: 'rog-strix-g16',
    title: 'ROG Strix G16 (2025)',
    brand: 'ASUS',
    category: 'laptops',
    price: 293420,
    rating: 4.8,
    reviews: 31,
    stock: 4,
    badge: 'RTX 5070 Ti',
    isNew: true,
    color: '#9f6b7c',
    colors: ['#2c2e33', '#6f7c8a'],
    short: '16″ игровой ноутбук с RTX 5070 Ti и Core Ultra 9',
    description:
      'ASUS ROG Strix G16 2025 года сочетает Intel Core Ultra 9 275HX и мобильную GeForce RTX 5070 Ti. Экран 16 дюймов с частотой 165 Гц подходит для быстрых шутеров, а 32 ГБ DDR5 и SSD на 1 ТБ — для тяжёлых проектов и многозадачности.',
    specs: [
      { label: 'Экран', value: '16″ 1920×1200, 165 Гц' },
      { label: 'Процессор', value: 'Intel Core Ultra 9 275HX' },
      { label: 'Графика', value: 'GeForce RTX 5070 Ti Laptop' },
      { label: 'Память', value: '32 ГБ DDR5 / SSD 1 ТБ' },
      { label: 'ОС', value: 'без предустановленной ОС' }
    ]
  }),
  product({
    id: 'sony-wh1000xm6',
    title: 'WH-1000XM6',
    brand: 'Sony',
    category: 'audio',
    price: 33410,
    rating: 4.9,
    reviews: 88,
    stock: 18,
    badge: 'Новинка',
    isNew: true,
    isHit: true,
    color: '#c8c8c8',
    colors: ['#1e1e1e', '#c8c8c8', '#1e2c4a'],
    short: 'Полноразмерные наушники с лучшим шумоподавлением Sony',
    description:
      'Sony WH-1000XM6 — шестое поколение флагманских наушников с обновлённым процессором шумоподавления и микрофонами для звонков. До 30 часов работы, Bluetooth 5.3 с LDAC и режим multipoint позволяют не снимать их в течение всего дня.',
    specs: [
      { label: 'Тип', value: 'полноразмерные беспроводные' },
      { label: 'Шумоподавление', value: 'адаптивное, флагманский процессор Sony' },
      { label: 'Автономность', value: 'до 30 часов' },
      { label: 'Связь', value: 'Bluetooth 5.3, LDAC, multipoint' },
      { label: 'Вес', value: '254 г' }
    ]
  }),
  product({
    id: 'airpods-pro-3',
    title: 'AirPods Pro 3',
    brand: 'Apple',
    category: 'audio',
    price: 23999,
    oldPrice: 33999,
    rating: 4.8,
    reviews: 67,
    stock: 24,
    badge: 'Новинка',
    isNew: true,
    color: '#e7e7ec',
    colors: ['#f4f4f2'],
    short: 'TWS-наушники с адаптивным шумоподавлением и USB-C кейсом',
    description:
      'AirPods Pro третьего поколения улучшили активное шумоподавление и прозрачность, добавили адаптивный режим и датчики для тренировок. Зарядный кейс MagSafe получил USB-C, встроенный динамик и поиск через Find My.',
    specs: [
      { label: 'Тип', value: 'TWS, внутриканальные' },
      { label: 'Шумоподавление', value: 'активное, адаптивное' },
      { label: 'Автономность', value: 'до 8 часов, до 24 с кейсом' },
      { label: 'Кейс', value: 'MagSafe, USB-C, Find My' },
      { label: 'Защита', value: 'IP57' }
    ]
  }),
  product({
    id: 'apple-watch-series-11',
    title: 'Apple Watch Series 11 46 мм',
    brand: 'Apple',
    category: 'wearables',
    price: 39999,
    rating: 4.8,
    reviews: 53,
    stock: 9,
    badge: 'Новинка',
    isNew: true,
    color: '#8f83aa',
    colors: ['#7a6f8f', '#1f1f1f', '#e3c9c7', '#d9d9dc'],
    short: 'Смарт-часы с OLED 1,96″, ЭКГ и мониторингом сна',
    description:
      'Apple Watch Series 11 получили яркий OLED-экран 1,96 дюйма и расширенный набор датчиков для здоровья: ЭКГ, пульс, кислород в крови, сон и температура тела. Часы работают до 24 часов и защищены от воды на глубине до 50 метров.',
    specs: [
      { label: 'Экран', value: '1,96″ OLED, 416×496' },
      { label: 'Датчики', value: 'пульс, ЭКГ, кислород, сон, температура' },
      { label: 'Автономность', value: 'до 24 часов' },
      { label: 'Защита', value: '50 м, IP6X' },
      { label: 'Связь', value: 'GPS, Wi-Fi, Bluetooth, NFC' }
    ]
  }),
  product({
    id: 'garmin-forerunner-265',
    title: 'Forerunner 265',
    brand: 'Garmin',
    category: 'wearables',
    price: 48990,
    rating: 4.9,
    reviews: 42,
    stock: 11,
    badge: 'Хит',
    isHit: true,
    color: '#8fa39a',
    colors: ['#2b2b2b', '#f0f0f0', '#6fb4c2'],
    short: 'Беговые часы с AMOLED и мультидиапазонным GPS',
    description:
      'Garmin Forerunner 265 — часы для бегунов и триатлонистов с ярким AMOLED-экраном и мультидиапазонным GPS. Часы оценивают тренировочную готовность, пульс, сон и кислород в крови, а заряд держат до 13 дней в режиме смарт-часов.',
    specs: [
      { label: 'Экран', value: '1,3″ AMOLED' },
      { label: 'GPS', value: 'мультидиапазонный, SatIQ' },
      { label: 'Автономность', value: 'до 13 дней в режиме часов' },
      { label: 'Датчики', value: 'пульс, кислород, сон, тренировочная готовность' },
      { label: 'Память', value: '8 ГБ' }
    ]
  }),
  product({
    id: 'ipad-air-m3',
    title: 'iPad Air 11″ M3 128 ГБ',
    brand: 'Apple',
    category: 'tablets',
    price: 84999,
    oldPrice: 99999,
    rating: 4.8,
    reviews: 61,
    stock: 7,
    badge: 'M3',
    isNew: true,
    color: '#9bb1c8',
    colors: ['#5e6066', '#a9c5e2', '#c4b4d8', '#efe4d3'],
    short: 'Планшет 11″ с чипом M3 и поддержкой Apple Pencil Pro',
    description:
      'iPad Air 11 с чипом M3 подходит для учёбы, рисования и работы с документами. Liquid Retina 11 дюймов, поддержка Apple Pencil Pro и Magic Keyboard, а также Wi-Fi + Cellular позволяют работать в поездках.',
    specs: [
      { label: 'Экран', value: '11″ Liquid Retina, 2360×1640' },
      { label: 'Процессор', value: 'Apple M3' },
      { label: 'Память', value: '8 / 128 ГБ' },
      { label: 'Камера', value: '12 Мп; фронтальная 12 Мп' },
      { label: 'Аккумулятор', value: '7606 мА·ч, USB-C' }
    ]
  }),
  product({
    id: 'galaxy-tab-s10-fe',
    title: 'Galaxy Tab S10 FE 128 ГБ',
    brand: 'Samsung',
    category: 'tablets',
    price: 46820,
    rating: 4.7,
    reviews: 29,
    stock: 14,
    badge: 'S Pen',
    color: '#b7c1c8',
    colors: ['#c9ccd0', '#7b7f83', '#6c93c6'],
    short: 'Планшет 10,9″ с S Pen, 8/128 ГБ и защитой IP68',
    description:
      'Samsung Galaxy Tab S10 FE — планшет для учёбы, заметок и просмотра видео. В комплекте идёт S Pen, экран 10,9 дюйма с разрешением 2304×1440, а корпус защищён от воды и пыли по стандарту IP68.',
    specs: [
      { label: 'Экран', value: '10,9″ TFT, 2304×1440' },
      { label: 'Процессор', value: 'Samsung Exynos 1580' },
      { label: 'Память', value: '8 / 128 ГБ' },
      { label: 'Камера', value: '13 Мп; фронтальная 12 Мп' },
      { label: 'Аккумулятор', value: '8000 мА·ч, S Pen в комплекте' }
    ]
  }),
  product({
    id: 'ps5-slim',
    title: 'PlayStation 5 Slim',
    brand: 'Sony',
    category: 'gaming',
    price: 106180,
    rating: 4.9,
    reviews: 128,
    stock: 6,
    badge: 'Хит',
    isHit: true,
    color: '#b8c2cf',
    colors: ['#f4f4f4'],
    short: 'Консоль с SSD 1 ТБ, дисководом и геймпадом DualSense',
    description:
      'PlayStation 5 Slim — компактная версия консоли с дисководом и SSD на 1 ТБ. Архитектура с поддержкой 4K до 120 Гц, трассировки лучей и адаптивных триггеров DualSense делает игры быстрее и отзывчивее.',
    specs: [
      { label: 'Процессор', value: 'AMD Zen 2, 8 ядер' },
      { label: 'Графика', value: 'AMD RDNA 2, 10,28 TFLOPS' },
      { label: 'Память', value: '16 ГБ GDDR6 / SSD 1 ТБ' },
      { label: 'Видео', value: '4K до 120 Гц, 8K' },
      { label: 'Комплект', value: 'DualSense, дисковод' }
    ]
  }),
  product({
    id: 'xbox-series-x',
    title: 'Xbox Series X 1 ТБ',
    brand: 'Microsoft',
    category: 'gaming',
    price: 69990,
    rating: 4.8,
    reviews: 103,
    stock: 5,
    badge: '4K / 120',
    color: '#7f9d83',
    colors: ['#1e1f21'],
    short: 'Консоль 4K/120 к/с с SSD 1 ТБ и 16 ГБ GDDR6',
    description:
      'Xbox Series X — самая мощная консоль Microsoft с 12 TFLOPS графики и SSD на 1 ТБ. Быстрые загрузки, Quick Resume и поддержка 4K до 120 кадров в секунду подходят для игр на большом экране.',
    specs: [
      { label: 'Процессор', value: 'AMD Zen 2, 8 ядер, 3,8 ГГц' },
      { label: 'Графика', value: 'AMD RDNA 2, 12 TFLOPS' },
      { label: 'Память', value: '16 ГБ GDDR6 / SSD 1 ТБ' },
      { label: 'Видео', value: '4K до 120 к/с, 8K' },
      { label: 'Сеть', value: 'Gigabit Ethernet, Wi-Fi 6' }
    ]
  }),
  product({
    id: 'mx-master-3s',
    title: 'MX Master 3S',
    brand: 'Logitech',
    category: 'accessories',
    price: 7799,
    rating: 4.9,
    reviews: 156,
    stock: 33,
    badge: 'Хит',
    isHit: true,
    color: '#aab2b7',
    colors: ['#3c4043', '#b9bec2', '#1f1f1f'],
    short: 'Беспроводная мышь 8000 DPI с тихими кликами и MagSpeed',
    description:
      'Logitech MX Master 3S — эргономичная мышь для профессионалов: сенсор Darkfield на 8000 DPI работает даже на стекле, а колесо MagSpeed прокручивает документы со скоростью до 1000 строк в секунду. Тихие клики и до 70 дней работы от одного заряда.',
    specs: [
      { label: 'Сенсор', value: 'Darkfield, 8000 DPI' },
      { label: 'Подключение', value: 'Bluetooth / Logi Bolt USB' },
      { label: 'Автономность', value: 'до 70 дней' },
      { label: 'Особенности', value: 'MagSpeed, тихие клики, 3 канала' },
      { label: 'Цвет', value: 'графит' }
    ]
  }),
  product({
    id: 'keychron-k2-he',
    title: 'Keychron K2 HE',
    brand: 'Keychron',
    category: 'accessories',
    price: 13690,
    rating: 4.7,
    reviews: 22,
    stock: 16,
    badge: 'Магнитные свитчи',
    isNew: true,
    color: '#d2a582',
    colors: ['#1f1f1f', '#f1ede5'],
    short: '75% клавиатура с магнитными переключателями и QMK',
    description:
      'Keychron K2 HE — компактная 75-процентная клавиатура на магнитных переключателях Gateron Nebula. Настраиваемая глубина срабатывания, RGB-подсветка, Bluetooth и USB-C, а прошивка QMK/VIA позволяет переназначить почти всё.',
    specs: [
      { label: 'Формат', value: '75%' },
      { label: 'Переключатели', value: 'Gateron Nebula, магнитные' },
      { label: 'Подключение', value: 'Bluetooth / USB-C' },
      { label: 'Подсветка', value: 'RGB' },
      { label: 'Особенности', value: 'QMK/VIA, hot-swap' }
    ]
  }),
  product({
    id: 'dell-u2723qe',
    title: 'UltraSharp U2723QE',
    brand: 'Dell',
    category: 'monitors',
    price: 63227,
    rating: 4.8,
    reviews: 47,
    stock: 8,
    badge: '4K IPS Black',
    color: '#b9c1c8',
    colors: ['#1f1f1f', '#c7c7c7'],
    short: '27″ 4K IPS Black монитор с USB-C 90 Вт и RJ-45',
    description:
      'Dell UltraSharp U2723QE — 27-дюймовый 4K-монитор с IPS Black и контрастностью 2000:1. Он объединяет док-станцию с USB-C на 90 Вт, сетевым портом RJ-45 и полноценной эргономичной подставкой.',
    specs: [
      { label: 'Диагональ', value: '27″, 3840×2160' },
      { label: 'Матрица', value: 'IPS Black, 60 Гц' },
      { label: 'Контраст', value: '2000:1, 400 кд/м²' },
      { label: 'Цвет', value: '98% DCI-P3, DisplayHDR 400' },
      { label: 'Разъёмы', value: 'USB-C 90 Вт, RJ-45, DP, HDMI' }
    ]
  }),
  product({
    id: 'lg-27gr95qe',
    title: 'UltraGear 27GR95QE-B',
    brand: 'LG',
    category: 'monitors',
    price: 59271,
    rating: 4.7,
    reviews: 39,
    stock: 7,
    badge: 'OLED 240 Гц',
    isHit: true,
    color: '#b1b7c2',
    colors: ['#1f1f1f'],
    short: '26,5″ OLED 240 Гц с откликом 0,03 мс и HDR10',
    description:
      'LG UltraGear 27GR95QE-B — OLED-монитор для киберспорта и одиночных игр. QHD-разрешение, 240 Гц и отклик 0,03 мс сочетаются с высокой контрастностью OLED и охватом DCI-P3 98,5%.',
    specs: [
      { label: 'Диагональ', value: '26,5″, 2560×1440' },
      { label: 'Матрица', value: 'OLED, 240 Гц' },
      { label: 'Отклик', value: '0,03 мс (GtG)' },
      { label: 'Цвет', value: '98,5% DCI-P3, HDR10' },
      { label: 'Разъёмы', value: '2× HDMI 2.1, DisplayPort 1.4' }
    ]
  })
];
