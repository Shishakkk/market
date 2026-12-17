import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  ViewChild,
  computed,
  inject,
  signal
} from '@angular/core';
import * as L from 'leaflet';
import { ApiService } from '../../core/api.service';
import { DeliveryMapResponse } from '../../core/models';
import { ToastService } from '../../core/toast.service';
import { IconComponent } from '../../shared/icon.component';

const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';

@Component({
  selector: 'app-delivery',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-toolbar">
      <div class="page-toolbar__stats">
        <span class="stat-chip"><strong>{{ data()?.stats?.users ?? 0 }}</strong> клиентов</span>
        <span class="stat-chip"><strong>{{ data()?.stats?.pickupPoints ?? 0 }}</strong> пунктов выдачи</span>
        <span class="stat-chip"><strong>{{ data()?.stats?.cities ?? 0 }}</strong> города</span>
        <span class="stat-chip"><strong>{{ data()?.stats?.averageDistanceKm ?? 0 }} км</strong> средняя удалённость</span>
      </div>
      <span class="readonly-note">
        <app-icon name="shield" [size]="14" /> Реальная карта OpenStreetMap
      </span>
    </div>

    @if (loading()) {
      <div class="admin-loading"><span class="spinner"></span> Строим карту доставки…</div>
    } @else if (error()) {
      <div class="panel admin-error-state">
        <app-icon name="alert" [size]="28" />
        <h3>{{ error() }}</h3>
        <button type="button" class="admin-btn admin-btn--primary" (click)="load()">Повторить</button>
      </div>
    } @else {
      <div class="delivery-city-tabs">
        @for (city of cities(); track city.id) {
          <button
            type="button"
            class="delivery-city-tab"
            [class.is-active]="selectedCity() === city.name"
            (click)="selectCity(city.name)"
          >
            <app-icon name="pin" [size]="15" />
            <span>{{ city.name }}</span>
            <small>{{ countUsers(city.name) }}</small>
          </button>
        }
      </div>

      <div class="delivery-layout">
        <section class="panel delivery-map-panel">
          <div class="panel__head">
            <div>
              <h3>Карта покрытия · {{ selectedCity() }}</h3>
              <p>
                Реальная карта OpenStreetMap: клиенты, пункты выдачи, склады и маршрут до
                ближайшего ПВЗ. Расстояние считается по координатам, время — по формуле ниже.
              </p>
            </div>
            <app-icon name="map" [size]="22" />
          </div>

          <div class="delivery-map-wrap">
            <div #mapHost class="delivery-map-leaflet" role="application" aria-label="Карта доставки"></div>
            @if (tilesFailed()) {
              <div class="delivery-map-tiles-error">
                Карта OpenStreetMap не загрузилась — проверьте интернет. Координаты и сроки всё
                равно рассчитаны.
              </div>
            }
            <div class="delivery-map-legend">
              <span><i class="dm-dot dm-dot--pvz"></i> Пункт выдачи</span>
              <span><i class="dm-dot dm-dot--warehouse"></i> Склад</span>
              <span><i class="dm-dot dm-dot--user"></i> Клиент</span>
              <span><i class="dm-dot dm-dot--route"></i> Маршрут до ближайшего ПВЗ</span>
            </div>
          </div>

          <div class="delivery-formula">
            <app-icon name="clock" [size]="17" />
            <p>
              <strong>Как считаем срок.</strong> Готовность в ПВЗ = обработка на складе (60–90 мин)
              + расстояние от склада до пункта / 45 км/ч + 20 мин на приёмку. До клиента — пешком
              до 3 км, дальше на автомобиле. Координаты ПВЗ и складов заданы реальными адресами.
            </p>
          </div>
        </section>

        <aside class="panel delivery-users-panel">
          <div class="panel__head">
            <div>
              <h3>Клиенты · {{ selectedCity() }}</h3>
              <p>Выберите клиента — его маршрут подсветится на карте</p>
            </div>
            <span class="panel__badge">{{ usersInCity().length }}</span>
          </div>

          <div class="delivery-user-list">
            @for (user of usersInCity(); track user.id) {
              <button
                type="button"
                class="delivery-user-card"
                [class.is-active]="selectedUserId() === user.id"
                (click)="selectUser(user.id)"
              >
                <span class="delivery-user-card__avatar">{{ initials(user.name) }}</span>
                <span class="delivery-user-card__body">
                  <span class="delivery-user-card__top">
                    <strong>{{ user.name }}</strong>
                    <span>{{ user.distanceKm }} км</span>
                  </span>
                  <small>{{ user.email }}</small>
                  <small class="delivery-user-card__address">{{ user.address }}</small>
                  <span class="delivery-user-card__result">
                    <app-icon name="pin" [size]="13" />
                    {{ user.nearestPoint?.name ?? 'ПВЗ не найден' }}
                  </span>
                  <span class="delivery-user-card__meta">
                    <span><app-icon name="truck" [size]="12" /> {{ user.travelLabel }}</span>
                    <span><app-icon name="clock" [size]="12" /> {{ user.etaLabel }}</span>
                  </span>
                </span>
              </button>
            } @empty {
              <div class="table-empty">
                <app-icon name="users" [size]="28" />
                <strong>В этом городе пока нет клиентов</strong>
                <span>Выберите другой город на вкладке выше.</span>
              </div>
            }
          </div>

          <div class="delivery-points-mini">
            <span class="order-detail__label">Пункты выдачи города</span>
            @for (point of pointsInCity(); track point.id) {
              <div>
                <app-icon name="pin" [size]="14" />
                <span>
                  <strong>{{ point.name }}</strong>
                  <small>{{ point.address }} · {{ point.hours }}</small>
                </span>
              </div>
            }
          </div>
        </aside>
      </div>
    }
  `
})
export class DeliveryComponent implements AfterViewInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);
  private readonly zone = inject(NgZone);

  @ViewChild('mapHost') private mapHost?: ElementRef<HTMLDivElement>;
  private map?: L.Map;
  private layer?: L.LayerGroup;
  private fitKey = '';
  private destroyed = false;

  readonly data = signal<DeliveryMapResponse | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly selectedCity = signal('Красноярск');
  readonly selectedUserId = signal<string | null>(null);
  readonly tilesFailed = signal(false);

  readonly cities = computed(() => this.data()?.cities ?? []);
  readonly usersInCity = computed(
    () => (this.data()?.users ?? []).filter((user) => user.city === this.selectedCity())
  );
  readonly pointsInCity = computed(
    () =>
      (this.data()?.pickupPoints ?? []).filter(
        (point) => point.city === this.selectedCity()
      )
  );

  constructor() {
    this.load();
  }

  ngAfterViewInit(): void {
    this.renderMap(true);
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.map?.remove();
    this.map = undefined;
    this.layer = undefined;
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.api.deliveryMap().subscribe({
      next: (result) => {
        this.data.set(result);
        if (!result.cities.some((city) => city.name === this.selectedCity())) {
          this.selectedCity.set(result.cities[0]?.name ?? '');
        }
        this.loading.set(false);
        this.ensureSelectedUser();
        setTimeout(() => this.renderMap(true), 0);
      },
      error: (error) => {
        this.error.set(error?.error?.error?.message ?? 'Не удалось загрузить карту доставки');
        this.loading.set(false);
        this.toast.error(this.error());
      }
    });
  }

  selectCity(city: string): void {
    this.selectedCity.set(city);
    this.selectedUserId.set(null);
    this.ensureSelectedUser();
    setTimeout(() => this.renderMap(true), 0);
  }

  selectUser(id: string): void {
    this.selectedUserId.set(id);
    this.renderMap(false);
  }

  countUsers(city: string): number {
    return (this.data()?.users ?? []).filter((user) => user.city === city).length;
  }

  shortPointName(name: string): string {
    return name
      .replace(/^Красноярск Техника\s*(?:—|-)?\s*/i, '')
      .replace(/\s+Новосибирск$/i, '')
      .replace(/\s+Казань$/i, '');
  }

  initials(name: string): string {
    return name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('');
  }

  private ensureSelectedUser(): void {
    const users = this.usersInCity();
    if (!users.length) {
      this.selectedUserId.set(null);
      return;
    }
    if (!users.some((user) => user.id === this.selectedUserId())) {
      this.selectedUserId.set(users[0].id);
    }
  }

  private ensureMap(): void {
    if (this.map || !this.mapHost) return;
    const map = L.map(this.mapHost.nativeElement, {
      zoomControl: true,
      scrollWheelZoom: true,
      attributionControl: true,
      minZoom: 3,
      maxZoom: 18
    });
    map.attributionControl.setPrefix(false);
    const tiles = L.tileLayer(TILE_URL, { maxZoom: 19, attribution: TILE_ATTRIBUTION });
    tiles.on('tileerror', () => this.zone.run(() => this.tilesFailed.set(true)));
    tiles.on('tileload', () => this.zone.run(() => this.tilesFailed.set(false)));
    tiles.addTo(map);
    this.map = map;
    this.layer = L.layerGroup().addTo(map);
    map.setView([55.7558, 37.6173], 11);
  }

  private renderMap(fit: boolean): void {
    if (this.destroyed) return;
    const data = this.data();
    if (!data) return;
    if (!this.mapHost) {
      // Шаблон мог ещё не обновиться после загрузки данных.
      setTimeout(() => this.renderMap(fit), 80);
      return;
    }
    this.ensureMap();
    const map = this.map;
    const layer = this.layer;
    if (!map || !layer) return;
    layer.clearLayers();

    const city = this.selectedCity();
    const points = data.pickupPoints.filter((point) => point.city === city);
    const users = data.users.filter((user) => user.city === city);
    const warehouses = data.warehouses.filter((warehouse) => warehouse.city === city);
    const activeId = this.selectedUserId();
    const activeUser = users.find((user) => user.id === activeId) ?? users[0] ?? null;
    const activeNearestId = activeUser?.nearestPoint?.id ?? null;
    const pointById = new Map(points.map((point) => [point.id, point]));

    const coords: L.LatLngExpression[] = [];
    for (const point of points) coords.push([point.lat, point.lng]);
    for (const warehouse of warehouses) coords.push([warehouse.lat, warehouse.lng]);
    for (const user of users) coords.push([user.location.lat, user.location.lng]);

    // Линии до ближайших ПВЗ: активный клиент — ярко, остальные — фоном.
    for (const user of users) {
      const target = user.nearestPoint ? pointById.get(user.nearestPoint.id) : null;
      if (!target) continue;
      const active = user.id === activeId;
      L.polyline(
        [
          [user.location.lat, user.location.lng],
          [target.lat, target.lng]
        ],
        {
          color: active ? '#ff5b2c' : '#25634a',
          weight: active ? 3 : 1.5,
          opacity: active ? 0.95 : 0.28,
          dashArray: active ? '7 8' : '4 7'
        }
      ).addTo(layer);
    }

    for (const point of points) {
      const marker = L.marker([point.lat, point.lng], {
        icon: L.divIcon({
          className: 'real-map-icon real-map-icon--point',
          html: '<span class="real-map-pin"><span class="real-map-pin__dot"></span></span>',
          iconSize: [34, 44],
          iconAnchor: [17, 42],
          tooltipAnchor: [0, -34]
        }),
        zIndexOffset: 400
      });
      marker.bindTooltip(this.shortPointName(point.name), {
        permanent: point.id === activeNearestId,
        direction: 'bottom',
        offset: [0, 0],
        className: 'real-map-tooltip'
      });
      marker.on('click', () =>
        this.zone.run(() => {
          const nearestUser = users.find((user) => user.nearestPoint?.id === point.id);
          if (nearestUser) this.selectUser(nearestUser.id);
        })
      );
      marker.addTo(layer);
    }

    for (const warehouse of warehouses) {
      L.marker([warehouse.lat, warehouse.lng], {
        icon: L.divIcon({
          className: 'real-map-icon real-map-icon--warehouse',
          html: '<span class="real-map-warehouse">Склад</span>',
          iconSize: [54, 22],
          iconAnchor: [27, 11]
        }),
        zIndexOffset: 250
      })
        .bindTooltip(`${warehouse.name} · ${warehouse.address}`, {
          direction: 'top',
          offset: [0, -8],
          className: 'real-map-tooltip'
        })
        .addTo(layer);
    }

    for (const user of users) {
      const active = user.id === activeId;
      const marker = L.marker([user.location.lat, user.location.lng], {
        icon: L.divIcon({
          className: 'real-map-icon real-map-icon--user',
          html: `<span class="real-map-user ${active ? 'is-active' : ''}">${this.initials(user.name)}</span>`,
          iconSize: [38, 38],
          iconAnchor: [19, 19],
          tooltipAnchor: [0, -18]
        }),
        zIndexOffset: active ? 900 : 600
      });
      marker.bindTooltip(
        `${user.name}${user.nearestPoint ? ' · ' + user.nearestPoint.name : ''}`,
        {
          direction: 'top',
          offset: [0, -12],
          className: 'real-map-tooltip'
        }
      );
      marker.on('click', () => this.zone.run(() => this.selectUser(user.id)));
      marker.addTo(layer);
    }

    const boundsCoords = coords.map((coord) => {
      const [lat, lng] = coord as [number, number];
      return [lat.toFixed(5), lng.toFixed(5)].join(',');
    });
    const key = `${city}|${boundsCoords.join(';')}`;
    if (coords.length && (fit || key !== this.fitKey)) {
      this.fitKey = key;
      map.fitBounds(L.latLngBounds(coords).pad(0.05), {
        padding: [36, 36],
        maxZoom: 14
      });
    }
    setTimeout(() => map.invalidateSize(), 0);
  }
}
