import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ApiService } from '../../core/api.service';
import {
  formatDate,
  formatPrice,
  nextStatus,
  orderStatusLabels,
  paymentLabels
} from '../../core/format';
import { Order, OrderStatus } from '../../core/models';
import { ToastService } from '../../core/toast.service';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-orders',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-toolbar">
      <div class="page-toolbar__stats">
        <span class="stat-chip"><strong>{{ orders().length }}</strong> всего</span>
        <span class="stat-chip"><strong>{{ count('new') }}</strong> новых</span>
        <span class="stat-chip"><strong>{{ count('processing') }}</strong> в сборке</span>
        <span class="stat-chip"><strong>{{ count('shipped') }}</strong> в пути</span>
      </div>
      <span class="readonly-note">
        <app-icon name="shield" [size]="14" /> Статусы меняются с записью в аудит
      </span>
    </div>

    <section class="panel orders-panel">
      <div class="table-toolbar">
        <label class="admin-search">
          <app-icon name="search" [size]="16" />
          <input
            type="search"
            placeholder="Номер заказа, имя или email"
            [value]="search()"
            (input)="search.set($any($event.target).value)"
          />
        </label>
        <div class="status-tabs">
          @for (tab of tabs; track tab.id) {
            <button
              type="button"
              [class.is-active]="filter() === tab.id"
              (click)="filter.set(tab.id)"
            >
              {{ tab.label }}
              <span>{{ tab.id === 'all' ? orders().length : count(tab.id) }}</span>
            </button>
          }
        </div>
      </div>

      @if (loading()) {
        <div class="admin-loading"><span class="spinner"></span> Загружаем заказы…</div>
      } @else {
        <div class="admin-orders">
          @for (order of filtered(); track order.id) {
            <article class="admin-order" [class.is-open]="expanded() === order.id">
              <div
                class="admin-order__row"
                role="button"
                tabindex="0"
                (click)="toggle(order.id)"
                (keydown.enter)="toggle(order.id)"
              >
                <span class="admin-order__chevron" [class.is-open]="expanded() === order.id">
                  <app-icon name="chevron-right" [size]="16" />
                </span>
                <span class="admin-order__main">
                  <strong>{{ order.number }}</strong>
                  <small>{{ formatDate(order.createdAt, true) }}</small>
                </span>
                <span class="admin-order__customer">
                  <strong>{{ order.customer.name }}</strong>
                  <small>{{ order.customer.email }}</small>
                </span>
                <span class="admin-order__items">{{ order.items.length }} поз.</span>
                <span class="admin-order__total">{{ formatPrice(order.total) }}</span>
                <span class="status-pill" [class]="'status-pill status-pill--' + order.status">
                  {{ orderStatusLabels[order.status] }}
                </span>
                @if (nextStatus[order.status]; as next) {
                  <button
                    type="button"
                    class="admin-order__advance"
                    (click)="advance(order, $event)"
                  >
                    @if (updatingId() === order.id) {
                      <span class="spinner spinner--xs"></span>
                    } @else {
                      {{ actionLabel(order.status) }} <app-icon name="arrow-right" [size]="14" />
                    }
                  </button>
                }
              </div>

              @if (expanded() === order.id) {
                <div class="admin-order__details">
                  <div class="order-detail-grid">
                    <div class="order-detail">
                      <span class="order-detail__label">Состав заказа</span>
                      @for (item of order.items; track item.productId) {
                        <div class="order-detail-item">
                          <img [src]="item.image" [alt]="item.title" />
                          <span>
                            <strong>{{ item.title }}</strong>
                            <small>{{ item.qty }} × {{ formatPrice(item.price) }}</small>
                          </span>
                          <strong>{{ formatPrice(item.price * item.qty) }}</strong>
                        </div>
                      }
                    </div>
                    <div class="order-detail">
                      <span class="order-detail__label">Доставка</span>
                      <p>
                        <strong>{{ order.delivery === 'courier' ? 'Курьером' : 'Самовывоз' }}</strong><br />
                        @if (order.deliveryPoint) {
                          {{ order.deliveryPoint.name }}, {{ order.deliveryPoint.address }}
                        } @else {
                          {{ order.customer.city }}{{ order.customer.address ? ', ' + order.customer.address : '' }}
                        }
                      </p>
                      @if (order.deliveryEstimate?.etaLabel) {
                        <span class="order-detail__label">Расчётный срок</span>
                        <p>
                          <strong>{{ order.deliveryEstimate?.etaLabel }}</strong><br />
                          {{ order.deliveryEstimate?.distanceKm }} км · ПВЗ:
                          {{ order.deliveryEstimate?.pointName ?? 'без ПВЗ' }}
                        </p>
                      }
                      @if (order.allocations?.length) {
                        <span class="order-detail__label">Отгрузка со складов</span>
                        @for (allocation of order.allocations; track allocation.warehouseId) {
                          <p class="order-allocation">
                            {{ allocation.warehouseName }} — {{ allocation.units }} шт.
                          </p>
                        }
                      }
                      <span class="order-detail__label">Оплата</span>
                      <p>
                        <strong>{{ paymentLabels[order.payment] }}</strong><br />
                        {{ order.promo ? 'Промокод ' + order.promo : 'Без промокода' }}
                      </p>
                      <span class="order-detail__label">Телефон</span>
                      <p>{{ order.customer.phone }}</p>
                    </div>
                    <div class="order-detail">
                      <span class="order-detail__label">История</span>
                      <ol class="history">
                        @for (event of order.history; track event.ts) {
                          <li>
                            <span class="history__dot"></span>
                            <span>
                              <strong>{{ orderStatusLabels[event.status] }}</strong>
                              <small>{{ formatDate(event.ts, true) }} · {{ event.by }}</small>
                            </span>
                          </li>
                        }
                      </ol>
                    </div>
                    <div class="order-detail order-detail--summary">
                      <span class="order-detail__label">Сумма</span>
                      <div><span>Товары</span><span>{{ formatPrice(order.subtotal) }}</span></div>
                      @if (order.discount) {
                        <div><span>Скидка</span><span>−{{ formatPrice(order.discount) }}</span></div>
                      }
                      <div><span>Доставка</span><span>{{ order.deliveryPrice ? formatPrice(order.deliveryPrice) : 'бесплатно' }}</span></div>
                      <div class="order-detail__total"><span>Итого</span><strong>{{ formatPrice(order.total) }}</strong></div>
                    </div>
                  </div>
                  @if (order.customer.comment) {
                    <div class="order-comment">
                      <app-icon name="alert" [size]="15" />
                      <span>Комментарий: {{ order.customer.comment }}</span>
                    </div>
                  }
                </div>
              }
            </article>
          } @empty {
            <div class="table-empty">
              <app-icon name="receipt" [size]="28" />
              <strong>Заказов не найдено</strong>
              <span>Попробуйте другой фильтр или запрос.</span>
            </div>
          }
        </div>
      }
    </section>
  `
})
export class OrdersComponent {
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);

  readonly orders = signal<Order[]>([]);
  readonly loading = signal(true);
  readonly search = signal('');
  readonly filter = signal<OrderStatus | 'all'>('all');
  readonly expanded = signal<string | null>(null);
  readonly updatingId = signal<string | null>(null);
  readonly tabs: { id: OrderStatus | 'all'; label: string }[] = [
    { id: 'all', label: 'Все' },
    { id: 'new', label: 'Новые' },
    { id: 'processing', label: 'Сборка' },
    { id: 'shipped', label: 'В пути' },
    { id: 'done', label: 'Получены' },
    { id: 'cancelled', label: 'Отменены' }
  ];
  readonly orderStatusLabels = orderStatusLabels;
  readonly paymentLabels = paymentLabels;
  readonly nextStatus = nextStatus;
  readonly formatPrice = formatPrice;
  readonly formatDate = formatDate;

  readonly filtered = computed(() => {
    const query = this.search().trim().toLowerCase();
    const status = this.filter();
    return this.orders().filter((order) => {
      if (status !== 'all' && order.status !== status) return false;
      if (!query) return true;
      return `${order.number} ${order.customer.name} ${order.customer.email}`
        .toLowerCase()
        .includes(query);
    });
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.api.orders().subscribe({
      next: (result) => {
        this.orders.set(result.items);
        this.loading.set(false);
      },
      error: () => {
        this.toast.error('Не удалось загрузить заказы');
        this.loading.set(false);
      }
    });
  }

  count(status: OrderStatus | 'all'): number {
    if (status === 'all') return this.orders().length;
    return this.orders().filter((order) => order.status === status).length;
  }

  toggle(id: string): void {
    this.expanded.set(this.expanded() === id ? null : id);
  }

  actionLabel(status: OrderStatus): string {
    return status === 'new' ? 'Собрать' : status === 'processing' ? 'Отправить' : 'Завершить';
  }

  advance(order: Order, event: Event): void {
    event.stopPropagation();
    const status = nextStatus[order.status];
    if (!status || this.updatingId()) return;
    this.updatingId.set(order.id);
    this.api.updateOrderStatus(order.id, status).subscribe({
      next: (result) => {
        this.orders.update((orders) =>
          orders.map((item) => (item.id === order.id ? result.order : item))
        );
        this.updatingId.set(null);
        this.toast.success(`${order.number}: ${orderStatusLabels[status]}`);
      },
      error: (error) => {
        this.updatingId.set(null);
        this.toast.error(error?.error?.error?.message ?? 'Не удалось изменить статус');
      }
    });
  }
}
