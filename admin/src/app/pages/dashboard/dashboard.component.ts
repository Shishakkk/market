import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import {
  formatDate,
  formatNumber,
  formatPrice,
  levelLabels,
  orderStatusLabels,
  relativeTime
} from '../../core/format';
import { AuditEntry, OrderStatus, StatsResponse } from '../../core/models';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterLink, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (loading() && !data()) {
      <div class="admin-loading">
        <span class="spinner"></span>
        Собираем метрики…
      </div>
    } @else if (error()) {
      <div class="admin-error-state">
        <app-icon name="alert" [size]="30" />
        <h2>Не удалось загрузить обзор</h2>
        <p>{{ error() }}</p>
        <button type="button" class="admin-btn admin-btn--primary" (click)="load()">
          <app-icon name="refresh" [size]="16" /> Повторить
        </button>
      </div>
    } @else if (data(); as payload) {
      <div class="dashboard">
        <div class="dashboard__welcome">
          <div>
            <span class="eyebrow"><span class="eyebrow__dot"></span> Сводка магазина</span>
            <h2>Добрый день. Всё под контролем.</h2>
            <p>Данные обновлены {{ relativeTime(payload.stats.generatedAt) }} · {{ today }}</p>
          </div>
          <div class="dashboard__quick">
            <a routerLink="/products" class="admin-btn admin-btn--ghost">
              <app-icon name="package" [size]="16" /> Товары
            </a>
            <a routerLink="/orders" class="admin-btn admin-btn--primary">
              <app-icon name="receipt" [size]="16" /> К заказам
            </a>
          </div>
        </div>

        <section class="kpi-grid" aria-label="Ключевые показатели">
          <article class="kpi kpi--dark">
            <span class="kpi__label">Выручка</span>
            <strong>{{ formatPrice(payload.stats.revenue) }}</strong>
            <span class="kpi__note"><app-icon name="chart" [size]="14" /> без отменённых заказов</span>
            <span class="kpi__icon"><app-icon name="chart" [size]="22" /></span>
          </article>
          <article class="kpi">
            <span class="kpi__label">Заказы</span>
            <strong>{{ payload.stats.orders }}</strong>
            <span class="kpi__note">{{ payload.stats.validOrders }} активных · {{ payload.stats.byStatus.new }} новых</span>
            <span class="kpi__icon"><app-icon name="receipt" [size]="22" /></span>
          </article>
          <article class="kpi">
            <span class="kpi__label">Средний чек</span>
            <strong>{{ formatPrice(payload.stats.averageOrder) }}</strong>
            <span class="kpi__note">по оплаченным заказам</span>
            <span class="kpi__icon"><app-icon name="bolt" [size]="22" /></span>
          </article>
          <article class="kpi kpi--acid">
            <span class="kpi__label">Клиенты</span>
            <strong>{{ payload.stats.customers }}</strong>
            <span class="kpi__note">зарегистрированных покупателей</span>
            <span class="kpi__icon"><app-icon name="users" [size]="22" /></span>
          </article>
        </section>

        <div class="dashboard__grid">
          <section class="panel panel--chart">
            <div class="panel__head">
              <div>
                <h3>Продажи за 7 дней</h3>
                <p>Выручка и количество заказов</p>
              </div>
              <span class="panel__badge">{{ formatPrice(weekRevenue()) }} за неделю</span>
            </div>
            <div class="chart">
              <div class="chart__grid">
                <span></span><span></span><span></span><span></span>
              </div>
              <div class="chart__bars">
                @for (day of payload.stats.salesByDay; track day.date) {
                  <div class="chart__bar-wrap">
                    <span class="chart__value">{{ day.revenue ? formatPrice(day.revenue) : '—' }}</span>
                    <div
                      class="chart__bar"
                      [style.height.%]="barHeight(day.revenue)"
                      [class.is-today]="$last"
                    ></div>
                    <span class="chart__label">{{ day.label }}</span>
                    <span class="chart__orders">{{ day.orders }} зак.</span>
                  </div>
                }
              </div>
            </div>
          </section>

          <section class="panel">
            <div class="panel__head">
              <div>
                <h3>Статусы заказов</h3>
                <p>Где сейчас находятся клиенты</p>
              </div>
              <app-icon name="receipt" [size]="20" />
            </div>
            <div class="status-bars">
              @for (entry of statusEntries(payload); track entry.status) {
                <div class="status-bar">
                  <div class="status-bar__top">
                    <span>{{ entry.label }}</span>
                    <strong>{{ entry.count }}</strong>
                  </div>
                  <div class="status-bar__track">
                    <span
                      [class]="'status-bar__fill status-bar__fill--' + entry.status"
                      [style.width.%]="entry.percent"
                    ></span>
                  </div>
                </div>
              }
            </div>
            <div class="panel__foot">
              <app-icon name="shield" [size]="15" />
              <span>Все изменения статусов пишутся в журнал</span>
            </div>
          </section>

          <section class="panel panel--orders">
            <div class="panel__head">
              <div>
                <h3>Последние заказы</h3>
                <p>Свежие поступления в работе</p>
              </div>
              <a routerLink="/orders" class="panel__link">Все заказы <app-icon name="arrow-right" [size]="14" /></a>
            </div>
            <div class="mini-table">
              @for (order of payload.stats.recentOrders; track order.id) {
                <a routerLink="/orders" class="mini-order">
                  <span class="mini-order__num">{{ order.number }}</span>
                  <span class="mini-order__customer">
                    <strong>{{ order.customer.name }}</strong>
                    <small>{{ order.items.length }} поз. · {{ formatDate(order.createdAt) }}</small>
                  </span>
                  <span class="status-pill" [class]="'status-pill status-pill--' + order.status">
                    {{ orderStatusLabels[order.status] }}
                  </span>
                  <strong class="mini-order__total">{{ formatPrice(order.total) }}</strong>
                </a>
              }
            </div>
          </section>

          <section class="panel">
            <div class="panel__head">
              <div>
                <h3>Топ товаров</h3>
                <p>По количеству проданных единиц</p>
              </div>
              <app-icon name="package" [size]="20" />
            </div>
            <div class="top-products">
              @for (item of payload.stats.topProducts; track item.productId; let index = $index) {
                <div class="top-product">
                  <span class="top-product__rank">{{ index + 1 }}</span>
                  <span class="top-product__body">
                    <strong>{{ item.title }}</strong>
                    <small>{{ item.qty }} шт. · {{ formatPrice(item.revenue) }}</small>
                  </span>
                </div>
              }
            </div>
          </section>

          <section class="panel">
            <div class="panel__head">
              <div>
                <h3>Низкий остаток</h3>
                <p>Пора пополнить склад</p>
              </div>
              <a routerLink="/products" class="panel__link">Товары <app-icon name="arrow-right" [size]="14" /></a>
            </div>
            <div class="low-stock">
              @for (item of payload.stats.lowStock; track item.id) {
                <div class="low-stock__item">
                  <img [src]="item.image" [alt]="item.title" />
                  <span>{{ item.title }}</span>
                  <strong [class.is-critical]="item.stock <= 3">{{ item.stock }} шт.</strong>
                </div>
              } @empty {
                <p class="empty-copy">Все товары в достатке.</p>
              }
            </div>
            <div class="stock-health">
              <div>
                <span>SKU в каталоге</span>
                <strong>{{ payload.stats.products }}</strong>
              </div>
              <div>
                <span>В норме</span>
                <strong>{{ payload.stats.products - payload.stats.lowStock.length }}</strong>
              </div>
              <div>
                <span>Требуют внимания</span>
                <strong class="is-warn">{{ payload.stats.lowStock.length }}</strong>
              </div>
            </div>
          </section>

          <section class="panel panel--activity">
            <div class="panel__head">
              <div>
                <h3>Последние события</h3>
                <p>Аудит действий пользователей и системы</p>
              </div>
              <a routerLink="/logs" class="panel__link">Журнал <app-icon name="arrow-right" [size]="14" /></a>
            </div>
            <div class="activity-list">
              @for (entry of recentLogs(); track entry.id) {
                <div class="activity">
                  <span class="activity__dot" [class]="'activity__dot activity__dot--' + entry.level"></span>
                  <span class="activity__body">
                    <strong>{{ entry.action }}</strong>
                    <small>{{ entry.actor?.name ?? 'Гость' }} · {{ relativeTime(entry.ts) }}</small>
                  </span>
                  <span class="activity__level">{{ levelLabels[entry.level] }}</span>
                </div>
              }
            </div>
            <div class="panel__foot">
              <app-icon name="shield" [size]="15" />
              <span>{{ payload.logs.last24h }} событий за 24 часа · {{ payload.logs.security24h }} security</span>
            </div>
          </section>
        </div>

        <div class="dashboard__bottom">
          <span><app-icon name="check" [size]="14" /> {{ payload.stats.products }} товаров в каталоге</span>
          <span><app-icon name="users" [size]="14" /> {{ formatNumber(payload.stats.customers) }} клиентов</span>
          <span><app-icon name="alert" [size]="14" /> {{ payload.logs.warnings24h }} предупреждений за сутки</span>
          <button type="button" class="admin-btn admin-btn--ghost admin-btn--sm" (click)="load()" [disabled]="loading()">
            <app-icon name="refresh" [size]="14" /> Обновить
          </button>
        </div>
      </div>
    }
  `
})
export class DashboardComponent {
  private readonly api = inject(ApiService);

  readonly loading = signal(true);
  readonly error = signal('');
  readonly data = signal<StatsResponse | null>(null);
  readonly recentLogs = signal<AuditEntry[]>([]);
  readonly formatPrice = formatPrice;
  readonly formatDate = formatDate;
  readonly formatNumber = formatNumber;
  readonly relativeTime = relativeTime;
  readonly orderStatusLabels = orderStatusLabels;
  readonly levelLabels = levelLabels;
  readonly today = formatDate(new Date().toISOString());
  readonly weekRevenue = computed(() =>
    (this.data()?.stats.salesByDay ?? []).reduce((sum, day) => sum + day.revenue, 0)
  );

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.api.stats().subscribe({
      next: (payload) => {
        this.data.set(payload);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Сервер не ответил. Проверьте, что API запущен на порту 4000.');
        this.loading.set(false);
      }
    });
    this.api.logs({ limit: 40 }).subscribe({
      next: (result) =>
        this.recentLogs.set(
          result.items.filter((entry) => entry.action !== 'client.page.view').slice(0, 6)
        ),
      error: () => undefined
    });
  }

  barHeight(revenue: number): number {
    const max = Math.max(...(this.data()?.stats.salesByDay.map((day) => day.revenue) ?? [1]), 1);
    return Math.max((revenue / max) * 100, revenue ? 6 : 2);
  }

  statusEntries(payload: StatsResponse): {
    status: OrderStatus;
    label: string;
    count: number;
    percent: number;
  }[] {
    const total = Math.max(payload.stats.orders, 1);
    return (Object.keys(payload.stats.byStatus) as OrderStatus[]).map((status) => ({
      status,
      label: orderStatusLabels[status],
      count: payload.stats.byStatus[status],
      percent: (payload.stats.byStatus[status] / total) * 100
    }));
  }
}
