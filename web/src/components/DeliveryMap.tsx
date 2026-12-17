import { useEffect, useRef, useState } from 'react';
import * as L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { PickupPoint, Warehouse } from '../types';

export interface MapUser {
  id: string;
  name: string;
  city?: string;
  lat: number;
  lng: number;
  nearestPointId?: string | null;
  selected?: boolean;
}

export interface MapPoint extends PickupPoint {
  distanceKm?: number;
  isNearest?: boolean;
  etaLabel?: string;
}

interface DeliveryMapProps {
  city: string;
  points: MapPoint[];
  warehouses?: Warehouse[];
  userLocation?: { lat: number; lng: number; label?: string } | null;
  users?: MapUser[];
  selectedPointId?: string | null;
  onSelectPoint?: (id: string) => void;
  highlightUserId?: string | null;
  onSelectUser?: (id: string) => void;
  compact?: boolean;
}

const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';

function shortName(name: string) {
  return name
    .replace(/^Красноярск Техника\s*(?:—|-)?\s*/i, '')
    .replace(/\s+Новосибирск$/i, '')
    .replace(/\s+Казань$/i, '');
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

function iconHtml(kind: 'point' | 'selected' | 'nearest') {
  if (kind === 'selected') {
    return `<span class="real-map-pin is-selected"><span class="real-map-pin__dot"></span></span>`;
  }
  if (kind === 'nearest') {
    return `<span class="real-map-pin is-nearest"><span class="real-map-pin__dot"></span></span>`;
  }
  return `<span class="real-map-pin"><span class="real-map-pin__dot"></span></span>`;
}

function makePointIcon(selected: boolean, nearest: boolean) {
  return L.divIcon({
    className: 'real-map-icon real-map-icon--point',
    html: iconHtml(selected ? 'selected' : nearest ? 'nearest' : 'point'),
    iconSize: [34, 44],
    iconAnchor: [17, 42],
    tooltipAnchor: [0, -34]
  });
}

function makeUserIcon(name: string, active: boolean) {
  return L.divIcon({
    className: 'real-map-icon real-map-icon--user',
    html: `<span class="real-map-user ${active ? 'is-active' : ''}">${initials(name)}</span>`,
    iconSize: [38, 38],
    iconAnchor: [19, 19],
    tooltipAnchor: [0, -18]
  });
}

export function DeliveryMap({
  city,
  points,
  warehouses = [],
  userLocation,
  users = [],
  selectedPointId,
  onSelectPoint,
  highlightUserId,
  onSelectUser,
  compact = false
}: DeliveryMapProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const fitKeyRef = useRef('');
  const onSelectPointRef = useRef(onSelectPoint);
  const onSelectUserRef = useRef(onSelectUser);
  const [tilesFailed, setTilesFailed] = useState(false);

  useEffect(() => {
    onSelectPointRef.current = onSelectPoint;
    onSelectUserRef.current = onSelectUser;
  }, [onSelectPoint, onSelectUser]);

  // Создаём настоящую карту Leaflet один раз на жизнь компонента.
  useEffect(() => {
    const host = hostRef.current;
    if (!host || mapRef.current) return;
    const map = L.map(host, {
      zoomControl: true,
      scrollWheelZoom: false,
      attributionControl: true,
      minZoom: 3,
      maxZoom: 18
    });
    map.attributionControl.setPrefix(false);
    const tiles = L.tileLayer(TILE_URL, {
      maxZoom: 19,
      attribution: TILE_ATTRIBUTION
    });
    tiles.on('tileerror', () => setTilesFailed(true));
    tiles.on('tileload', () => setTilesFailed(false));
    tiles.addTo(map);
    const layer = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerRef.current = layer;
    const onResize = () => map.invalidateSize();
    window.addEventListener('resize', onResize);
    setTimeout(() => map.invalidateSize(), 0);
    return () => {
      window.removeEventListener('resize', onResize);
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();

    const cityPoints = points.filter((point) => point.city === city);
    const cityWarehouses = warehouses.filter((warehouse) => warehouse.city === city);
    const cityUsers = users.filter((user) => !user.city || user.city === city);
    const selected =
      cityPoints.find((point) => point.id === selectedPointId) ??
      cityPoints.find((point) => point.isNearest) ??
      cityPoints[0] ??
      null;

    const coords: L.LatLngExpression[] = [];
    for (const point of cityPoints) coords.push([point.lat, point.lng]);
    for (const warehouse of cityWarehouses) coords.push([warehouse.lat, warehouse.lng]);
    for (const user of cityUsers) coords.push([user.lat, user.lng]);
    if (userLocation) coords.push([userLocation.lat, userLocation.lng]);

    if (userLocation && selected) {
      L.polyline(
        [
          [userLocation.lat, userLocation.lng],
          [selected.lat, selected.lng]
        ],
        {
          color: '#ff5b2c',
          weight: 3,
          opacity: 0.9,
          dashArray: '7 8',
          lineCap: 'round'
        }
      ).addTo(layer);
      if (selected.distanceKm !== undefined && userLocation.lat !== selected.lat) {
        const mid: L.LatLngExpression = [
          (userLocation.lat + selected.lat) / 2,
          (userLocation.lng + selected.lng) / 2
        ];
        L.marker(mid, {
          interactive: false,
          icon: L.divIcon({
            className: 'real-map-distance-wrap',
            html: `<span class="real-map-distance">${selected.distanceKm} км</span>`,
            iconSize: [52, 22],
            iconAnchor: [26, 11]
          })
        }).addTo(layer);
      }
    }

    for (const point of cityPoints) {
      const isSelected = selected?.id === point.id;
      const marker = L.marker([point.lat, point.lng], {
        icon: makePointIcon(isSelected, Boolean(point.isNearest)),
        keyboard: true,
        title: point.name,
        zIndexOffset: isSelected ? 700 : 300
      });
      marker.bindTooltip(shortName(point.name), {
        permanent: isSelected,
        direction: 'bottom',
        offset: [0, 0],
        className: 'real-map-tooltip'
      });
      marker.on('click', () => onSelectPointRef.current?.(point.id));
      marker.addTo(layer);
    }

    for (const warehouse of cityWarehouses) {
      const marker = L.marker([warehouse.lat, warehouse.lng], {
        icon: L.divIcon({
          className: 'real-map-icon real-map-icon--warehouse',
          html: '<span class="real-map-warehouse">Склад</span>',
          iconSize: [54, 22],
          iconAnchor: [27, 11]
        }),
        keyboard: false,
        zIndexOffset: 200
      });
      marker.bindTooltip(`${warehouse.name} · ${warehouse.address}`, {
        direction: 'top',
        offset: [0, -8],
        className: 'real-map-tooltip'
      });
      marker.addTo(layer);
    }

    for (const user of cityUsers) {
      const active = user.id === highlightUserId || Boolean(user.selected);
      const marker = L.marker([user.lat, user.lng], {
        icon: makeUserIcon(user.name, active),
        zIndexOffset: active ? 800 : 500
      });
      marker.bindTooltip(user.name, {
        direction: 'top',
        offset: [0, -10],
        className: 'real-map-tooltip'
      });
      marker.on('click', () => onSelectUserRef.current?.(user.id));
      marker.addTo(layer);
    }

    if (userLocation) {
      const marker = L.marker([userLocation.lat, userLocation.lng], {
        icon: L.divIcon({
          className: 'real-map-icon real-map-icon--you',
          html: '<span class="real-map-you"><i>Вы</i></span>',
          iconSize: [46, 46],
          iconAnchor: [23, 23]
        }),
        keyboard: false,
        zIndexOffset: 650
      });
      marker.bindTooltip(userLocation.label || 'Ваш адрес', {
        direction: 'top',
        offset: [0, -12],
        className: 'real-map-tooltip'
      });
      marker.addTo(layer);
    }

    if (coords.length) {
      const bounds = L.latLngBounds(coords).pad(0.06);
      const key = `${city}|${coords
        .map((coord) => {
          const [lat, lng] = coord as [number, number];
          return `${lat.toFixed(5)},${lng.toFixed(5)}`;
        })
        .join(';')}`;
      if (key !== fitKeyRef.current) {
        fitKeyRef.current = key;
        map.fitBounds(bounds, { padding: [34, 34], maxZoom: 15 });
      }
    } else {
      map.setView([55.7558, 37.6173], 11);
    }
    setTimeout(() => map.invalidateSize(), 0);
  }, [city, points, warehouses, users, userLocation, selectedPointId, highlightUserId]);

  return (
    <div className={`delivery-map ${compact ? 'delivery-map--compact' : ''}`}>
      <div className="delivery-map__head">
        <span className="delivery-map__city">
          <span className="delivery-map__live" /> {city}
        </span>
        <span className="delivery-map__legend">
          <span>
            <i className="legend-dot legend-dot--pvz" /> ПВЗ
          </span>
          {warehouses.length > 0 && (
            <span>
              <i className="legend-dot legend-dot--warehouse" /> склад
            </span>
          )}
          <span>
            <i className="legend-dot legend-dot--user" /> клиент
          </span>
        </span>
      </div>
      <div className="delivery-map__canvas-wrap">
        <div ref={hostRef} className="delivery-map__leaflet" aria-label={`Карта: ${city}`} />
        {tilesFailed && (
          <div className="delivery-map__tiles-error">
            Карта OpenStreetMap не загрузилась — проверьте интернет. Координаты и срок всё равно
            рассчитаны.
          </div>
        )}
      </div>
      <div className="delivery-map__foot">
        <span>
          <i className="legend-dot legend-dot--route" /> маршрут до выбранного ПВЗ
        </span>
        <span className="delivery-map__scale">OpenStreetMap · реальные координаты</span>
      </div>
    </div>
  );
}
