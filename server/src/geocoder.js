/**
 * Геокодирование адресов через OpenStreetMap Nominatim.
 *
 * Демо-проекту нельзя зависеть от внешнего сервиса, поэтому схема такая:
 * 1) известные улицы из delivery.js разрешаются мгновенно и без сети;
 * 2) остальные адреса отправляются в Nominatim с таймаутом и кэшем;
 * 3) при любой ошибке сети используется предсказуемый fallback рядом с центром города.
 *
 * Публичный Nominatim ограничен: не чаще одного запроса в секунду и обязательный
 * User-Agent. Мы соблюдаем оба правила. В production лучше подключить платный
 * геокодер с SLA (Яндекс.Карты, DaData, 2GIS).
 */

import { getCity, haversineKm, resolveLocation } from './delivery.js';

const NOMINATIM_URL =
  process.env.NOMINATIM_URL || 'https://nominatim.openstreetmap.org/search';
const USER_AGENT =
  process.env.NOMINATIM_USER_AGENT ||
  'krastech-demo/1.0 (educational demo project; geocoding via OpenStreetMap)';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const REQUEST_INTERVAL_MS = 1100;
const cache = new Map();
let lastRequestAt = 0;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const round = (value) => Math.round(value * 1e6) / 1e6;

async function requestNominatim(query) {
  const wait = Math.max(0, lastRequestAt + REQUEST_INTERVAL_MS - Date.now());
  if (wait > 0) await sleep(wait);
  lastRequestAt = Date.now();

  const params = new URLSearchParams({
    q: query,
    format: 'jsonv2',
    limit: '1',
    countrycodes: 'ru',
    'accept-language': 'ru'
  });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2600);
  try {
    const response = await fetch(`${NOMINATIM_URL}?${params.toString()}`, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json'
      },
      signal: controller.signal
    });
    if (!response.ok) throw new Error(`Nominatim ${response.status}`);
    const data = await response.json();
    return Array.isArray(data) && data.length ? data[0] : null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Асинхронный resolve адреса. Возвращает объект того же формата, что resolveLocation.
 */
export async function geocodeAddress(cityName, address) {
  const city = getCity(cityName);
  const base = resolveLocation(cityName, address);
  if (!city || !String(address || '').trim()) return base;
  // Улицы из демо-карты уже имеют реальные координаты — сеть не нужна.
  if (base.precision === 'street') return base;

  const key = `${city.name}|${String(address).trim().toLowerCase()}`;
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.value;

  try {
    const hit = await requestNominatim(`${String(address).trim()}, ${city.name}, Россия`);
    const lat = Number(hit?.lat);
    const lng = Number(hit?.lon);
    // Не доверяем результату, который оказался в другом регионе.
    if (
      hit &&
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      haversineKm({ lat, lng }, city.center) <= 120
    ) {
      const value = {
        city: city.name,
        address: String(address).trim(),
        lat: round(lat),
        lng: round(lng),
        precision: 'geocoded',
        label: hit.display_name || String(address).trim()
      };
      cache.set(key, { at: Date.now(), value });
      return value;
    }
  } catch {
    // Сеть недоступна или сервис ответил ошибкой — остаёмся на локальном fallback.
  }

  cache.set(key, { at: Date.now(), value: base });
  return base;
}

export function clearGeocodeCache() {
  cache.clear();
  lastRequestAt = 0;
}
