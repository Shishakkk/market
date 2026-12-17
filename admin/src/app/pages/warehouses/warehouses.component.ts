import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { formatNumber, formatPrice } from '../../core/format';
import { WarehouseProductRow, WarehouseSummary } from '../../core/models';
import { ToastService } from '../../core/toast.service';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-warehouses',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-toolbar">
      <div class="page-toolbar__stats">
        <span class="stat-chip"><strong>{{ warehouses().length }}</strong> складов</span>
        <span class="stat-chip"><strong>{{ totalUnits() }}</strong> единиц на складах</span>
        <span class="stat-chip"><strong>{{ products().length }}</strong> товаров</span>
        <span class="stat-chip"><strong>{{ outOfStockOnSelected() }}</strong> нет на выбранном</span>
      </div>
      @if (!canWrite()) {
        <span class="readonly-note">
          <app-icon name="eye" [size]="14" /> Режим просмотра: менять остатки может только администратор
        </span>
      } @else {
        <span class="readonly-note readonly-note--ok">
          <app-icon name="shield" [size]="14" /> Изменения остатков пишутся в журнал аудита
        </span>
      }
    </div>

    @if (loading()) {
      <div class="admin-loading"><span class="spinner"></span> Загружаем склады…</div>
    } @else if (error()) {
      <div class="panel admin-error-state">
        <app-icon name="alert" [size]="28" />
        <h3>{{ error() }}</h3>
        <button type="button" class="admin-btn admin-btn--primary" (click)="load()">Повторить</button>
      </div>
    } @else {
      <div class="warehouse-grid">
        @for (warehouse of warehouses(); track warehouse.id) {
          <button
            type="button"
            class="warehouse-card"
            [class.is-active]="selectedWarehouse()?.id === warehouse.id"
            (click)="selectWarehouse(warehouse.id)"
          >
            <span class="warehouse-card__icon">
              <app-icon name="warehouse" [size]="21" />
            </span>
            <span class="warehouse-card__body">
              <strong>{{ warehouse.name }}</strong>
              <small>{{ warehouse.city }} · {{ warehouse.address }}</small>
              <span class="warehouse-card__meta">
                <span>отгрузка до {{ warehouse.cutoff }}</span>
                <span>сборка {{ warehouse.handlingMinutes }} мин</span>
              </span>
            </span>
            <span class="warehouse-card__numbers">
              <strong>{{ formatNumber(warehouse.totalUnits) }}</strong>
              <small>ед. · {{ warehouse.skuCount }} SKU</small>
            </span>
          </button>
        }
      </div>

      <section class="panel warehouse-panel">
        <div class="table-toolbar">
          <div class="warehouse-panel__title">
            <app-icon name="package" [size]="18" />
            <span>
              <strong>{{ selectedWarehouse()?.name }}</strong>
              <small>{{ selectedWarehouse()?.address }} · на складе {{ formatNumber(selectedUnits()) }} ед.</small>
            </span>
          </div>
          <label class="admin-search">
            <app-icon name="search" [size]="16" />
            <input
              type="search"
              placeholder="Название, бренд или ID товара"
              [value]="search()"
              (input)="search.set($any($event.target).value)"
            />
          </label>
        </div>

        <div class="table-wrap">
          <table class="admin-table warehouse-table">
            <thead>
              <tr>
                <th>Товар</th>
                <th>Категория</th>
                <th class="is-right">Цена</th>
                @for (warehouse of warehouses(); track warehouse.id) {
                  <th class="is-right warehouse-table__wh">
                    {{ warehouse.city }}
                  </th>
                }
                <th class="is-right">Всего</th>
                @if (canWrite()) {
                  <th class="is-right">Остаток здесь</th>
                }
              </tr>
            </thead>
            <tbody>
              @for (product of filtered(); track product.id) {
                <tr [class.is-low]="qtyFor(product, selectedWarehouse()?.id ?? '') === 0">
                  <td>
                    <div class="warehouse-product">
                      <img [src]="product.image" [alt]="product.title" />
                      <span>
                        <strong>{{ product.title }}</strong>
                        <small>{{ product.brand }} · {{ product.id }}</small>
                      </span>
                    </div>
                  </td>
                  <td><span class="soft-tag">{{ product.category }}</span></td>
                  <td class="is-right">{{ formatPrice(product.price) }}</td>
                  @for (warehouse of warehouses(); track warehouse.id) {
                    <td
                      class="is-right warehouse-table__cell"
                      [class.is-selected]="warehouse.id === selectedWarehouse()?.id"
                    >
                      {{ qtyFor(product, warehouse.id) }}
                    </td>
                  }
                  <td class="is-right"><strong>{{ product.stock }}</strong></td>
                  @if (canWrite()) {
                    <td class="is-right">
                      <div class="stock-editor">
                        <input
                          type="number"
                          min="0"
                          max="100000"
                          step="1"
                          [value]="draftQty(product)"
                          (input)="setDraft(product.id, $any($event.target).value)"
                          [attr.aria-label]="'Остаток ' + product.title + ' на складе' + selectedWarehouse()?.name"
                        />
                        <button
                          type="button"
                          class="admin-btn admin-btn--primary admin-btn--sm"
                          [disabled]="!hasChanges(product) || savingId() === product.id"
                          (click)="save(product)"
                        >
                          @if (savingId() === product.id) {
                            <span class="spinner spinner--xs"></span>
                          } @else {
                            <app-icon name="check" [size]="14" />
                          }
                          Сохранить
                        </button>
                      </div>
                    </td>
                  }
                </tr>
              } @empty {
                <tr>
                  <td [attr.colspan]="warehouses().length + (canWrite() ? 6 : 5)">
                    <div class="table-empty">
                      <app-icon name="package" [size]="28" />
                      <strong>Товары не найдены</strong>
                      <span>Попробуйте изменить запрос.</span>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    }
  `
})
export class WarehousesComponent {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  readonly warehouses = signal<WarehouseSummary[]>([]);
  readonly products = signal<WarehouseProductRow[]>([]);
  readonly selectedId = signal<string | null>(null);
  readonly search = signal('');
  readonly drafts = signal<Record<string, number>>({});
  readonly savingId = signal<string | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');

  readonly canWrite = computed(() => this.auth.can('warehouses.write'));
  readonly selectedWarehouse = computed(
    () => this.warehouses().find((warehouse) => warehouse.id === this.selectedId()) ?? null
  );
  readonly selectedUnits = computed(() => {
    const id = this.selectedId();
    if (!id) return 0;
    return this.products().reduce((sum, product) => sum + (product.stocks[id] ?? 0), 0);
  });
  readonly totalUnits = computed(() =>
    this.warehouses().reduce((sum, warehouse) => sum + warehouse.totalUnits, 0)
  );
  readonly outOfStockOnSelected = computed(() => {
    const id = this.selectedId();
    if (!id) return 0;
    return this.products().filter((product) => (product.stocks[id] ?? 0) === 0).length;
  });
  readonly filtered = computed(() => {
    const query = this.search().trim().toLowerCase();
    if (!query) return this.products();
    return this.products().filter((product) =>
      `${product.title} ${product.brand} ${product.id} ${product.category}`
        .toLowerCase()
        .includes(query)
    );
  });

  readonly formatNumber = formatNumber;
  readonly formatPrice = formatPrice;

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.api.warehouses().subscribe({
      next: (result) => {
        this.warehouses.set(result.warehouses);
        this.products.set(result.products);
        const current = this.selectedId();
        const nextId = result.warehouses.some((warehouse) => warehouse.id === current)
          ? current
          : result.warehouses[0]?.id ?? null;
        this.selectedId.set(nextId);
        this.resetDrafts();
        this.loading.set(false);
      },
      error: (error) => {
        this.error.set(error?.error?.error?.message ?? 'Не удалось загрузить склады');
        this.loading.set(false);
      }
    });
  }

  selectWarehouse(id: string): void {
    this.selectedId.set(id);
    this.resetDrafts();
  }

  private resetDrafts(): void {
    const id = this.selectedId();
    if (!id) {
      this.drafts.set({});
      return;
    }
    const next: Record<string, number> = {};
    for (const product of this.products()) next[product.id] = product.stocks[id] ?? 0;
    this.drafts.set(next);
  }

  qtyFor(product: WarehouseProductRow, warehouseId: string): number {
    return product.stocks[warehouseId] ?? 0;
  }

  draftQty(product: WarehouseProductRow): number {
    return this.drafts()[product.id] ?? 0;
  }

  setDraft(productId: string, value: string): void {
    this.drafts.update((current) => ({ ...current, [productId]: Number(value) }));
  }

  hasChanges(product: WarehouseProductRow): boolean {
    const id = this.selectedId();
    if (!id) return false;
    const current = product.stocks[id] ?? 0;
    return Number(this.drafts()[product.id] ?? 0) !== current;
  }

  save(product: WarehouseProductRow): void {
    const warehouseId = this.selectedId();
    if (!warehouseId || this.savingId()) return;
    const qty = Number(this.drafts()[product.id] ?? 0);
    if (!Number.isInteger(qty) || qty < 0 || qty > 100000) {
      this.toast.error('Остаток должен быть целым числом от 0 до 100000');
      return;
    }
    this.savingId.set(product.id);
    this.api.updateWarehouseStock(warehouseId, product.id, qty).subscribe({
      next: () => {
        this.savingId.set(null);
        this.toast.success(
          `${product.title}: ${this.selectedWarehouse()?.name} — ${qty} шт.`
        );
        this.load();
      },
      error: (error) => {
        this.savingId.set(null);
        this.toast.error(error?.error?.error?.message ?? 'Не удалось обновить остаток');
      }
    });
  }
}
