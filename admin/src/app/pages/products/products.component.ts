import { ChangeDetectionStrategy, Component, HostListener, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { formatPrice } from '../../core/format';
import { AdminProduct, Category } from '../../core/models';
import { ToastService } from '../../core/toast.service';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-products',
  standalone: true,
  imports: [ReactiveFormsModule, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-toolbar">
      <div class="page-toolbar__stats">
        <span class="stat-chip"><strong>{{ products().length }}</strong> всего</span>
        <span class="stat-chip"><strong>{{ lowStockCount() }}</strong> мало на складе</span>
        <span class="stat-chip"><strong>{{ outOfStockCount() }}</strong> нет в наличии</span>
      </div>
      @if (!canWrite()) {
        <span class="readonly-note">
          <app-icon name="eye" [size]="14" /> Режим просмотра: менеджер не может менять товары
        </span>
      } @else {
        <button type="button" class="admin-btn admin-btn--primary" (click)="openCreate()">
          <app-icon name="plus" [size]="17" /> Добавить товар
        </button>
      }
    </div>

    <section class="panel products-panel">
      <div class="table-toolbar">
        <label class="admin-search">
          <app-icon name="search" [size]="16" />
          <input
            type="search"
            placeholder="Название, бренд или ID"
            [value]="search()"
            (input)="search.set($any($event.target).value)"
          />
        </label>
        <div class="table-toolbar__filters">
          <label class="admin-select">
            <app-icon name="filter" [size]="15" />
            <select [value]="categoryFilter()" (change)="categoryFilter.set($any($event.target).value)">
              <option value="all">Все категории</option>
              @for (category of categories(); track category.id) {
                <option [value]="category.id">{{ category.name }}</option>
              }
            </select>
          </label>
          <label class="admin-select">
            <select [value]="stockFilter()" (change)="stockFilter.set($any($event.target).value)">
              <option value="all">Любой остаток</option>
              <option value="low">Мало (≤ 6)</option>
              <option value="out">Нет в наличии</option>
            </select>
          </label>
        </div>
      </div>

      @if (loading()) {
        <div class="admin-loading"><span class="spinner"></span> Загружаем товары…</div>
      } @else if (error()) {
        <div class="admin-error-state">
          <app-icon name="alert" [size]="28" />
          <h3>{{ error() }}</h3>
          <button type="button" class="admin-btn admin-btn--primary" (click)="load()">Повторить</button>
        </div>
      } @else {
        <div class="table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>Товар</th>
                <th>Категория</th>
                <th>Цена</th>
                <th>Остаток</th>
                <th>Статус</th>
                <th class="is-right">Действия</th>
              </tr>
            </thead>
            <tbody>
              @for (product of filtered(); track product.id) {
                <tr>
                  <td>
                    <div class="product-cell">
                      <span class="product-cell__image" [style.background]="product.color + '18'">
                        <img [src]="product.image" [alt]="product.title" />
                      </span>
                      <span class="product-cell__body">
                        <strong>{{ product.title }}</strong>
                        <small>{{ product.brand }} · {{ product.id }}</small>
                      </span>
                    </div>
                  </td>
                  <td><span class="category-tag">{{ categoryName(product.category) }}</span></td>
                  <td>
                    <strong>{{ formatPrice(product.price) }}</strong>
                    @if (product.oldPrice) {
                      <small class="old-price">{{ formatPrice(product.oldPrice) }}</small>
                    }
                  </td>
                  <td>
                    <span class="stock-value" [class.is-low]="product.stock <= 6" [class.is-out]="product.stock === 0">
                      {{ product.stock }} шт.
                    </span>
                  </td>
                  <td>
                    @if (product.stock === 0) {
                      <span class="status-pill status-pill--cancelled">Нет в наличии</span>
                    } @else if (product.isNew) {
                      <span class="status-pill status-pill--processing">Новинка</span>
                    } @else {
                      <span class="status-pill status-pill--done">Активен</span>
                    }
                  </td>
                  <td>
                    <div class="row-actions">
                      <button type="button" class="icon-action" (click)="openEdit(product)" [attr.aria-label]="'Редактировать ' + product.title" [disabled]="!canWrite()">
                        <app-icon name="edit" [size]="16" />
                      </button>
                      <button type="button" class="icon-action icon-action--danger" (click)="askDelete(product)" [attr.aria-label]="'Удалить ' + product.title" [disabled]="!canWrite()">
                        <app-icon name="trash" [size]="16" />
                      </button>
                    </div>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="6">
                    <div class="table-empty">
                      <app-icon name="package" [size]="26" />
                      <strong>Ничего не найдено</strong>
                      <span>Измените фильтры или добавьте новый товар.</span>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <div class="table-foot">
          <span>Показано {{ filtered().length }} из {{ products().length }}</span>
          <span><app-icon name="shield" [size]="13" /> Изменения фиксируются в журнале</span>
        </div>
      }
    </section>

    @if (modalOpen()) {
      <div class="modal-layer" role="presentation">
        <button type="button" class="modal-backdrop" (click)="closeModal()" aria-label="Закрыть"></button>
        <section class="modal" role="dialog" aria-modal="true" [attr.aria-label]="editing() ? 'Редактировать товар' : 'Новый товар'">
          <div class="modal__head">
            <div>
              <span class="eyebrow"><span class="eyebrow__dot"></span> {{ editing() ? 'Редактирование' : 'Новый товар' }}</span>
              <h2>{{ editing() ? editing()?.title : 'Добавить товар' }}</h2>
            </div>
            <button type="button" class="icon-action" (click)="closeModal()" aria-label="Закрыть">
              <app-icon name="close" [size]="20" />
            </button>
          </div>

          <form [formGroup]="form" (ngSubmit)="save()" class="modal__body" novalidate>
            @if (formError()) {
              <div class="admin-alert" role="alert"><app-icon name="alert" [size]="17" /> {{ formError() }}</div>
            }

            <div class="form-grid">
              <label class="admin-field form-grid__full">
                <span>Название *</span>
                <input formControlName="title" placeholder="Aurora X5" />
                @if (showError('title')) { <small>Минимум 2 символа</small> }
              </label>
              <label class="admin-field">
                <span>Бренд *</span>
                <input formControlName="brand" placeholder="Aurora" />
                @if (showError('brand')) { <small>Укажите бренд</small> }
              </label>
              <label class="admin-field">
                <span>Категория *</span>
                <select formControlName="category">
                  @for (category of categories(); track category.id) {
                    <option [value]="category.id">{{ category.name }}</option>
                  }
                </select>
              </label>
              <label class="admin-field">
                <span>Цена, ₽ *</span>
                <input type="number" min="1" formControlName="price" />
                @if (showError('price')) { <small>Цена больше 0</small> }
              </label>
              <label class="admin-field">
                <span>Старая цена, ₽</span>
                <input type="number" min="0" formControlName="oldPrice" placeholder="0 — без скидки" />
                @if (showError('oldPrice')) { <small>Должна быть выше текущей</small> }
              </label>
              <label class="admin-field">
                <span>Остаток, шт. *</span>
                <input type="number" min="0" formControlName="stock" />
                @if (showError('stock')) { <small>Целое число ≥ 0</small> }
              </label>
              <label class="admin-field">
                <span>Бейдж</span>
                <input formControlName="badge" placeholder="Хит, Новинка, −20%" />
              </label>
              <label class="admin-field form-grid__full">
                <span>Короткое описание</span>
                <input formControlName="short" placeholder="Одна строка для карточки" />
              </label>
              <label class="admin-field form-grid__full">
                <span>Описание</span>
                <textarea formControlName="description" rows="3" placeholder="Подробно о товаре"></textarea>
              </label>
              <label class="admin-field">
                <span>Картинка (URL)</span>
                <input formControlName="image" placeholder="/media/products/placeholder.svg" />
              </label>
              <label class="admin-field">
                <span>Цвет акцента</span>
                <input formControlName="color" placeholder="#f26a3d" />
              </label>
              <label class="admin-field form-grid__full">
                <span>Характеристики <small>по одной на строку: Ключ: значение</small></span>
                <textarea formControlName="specsText" rows="3" placeholder="Экран: 6,7″ OLED&#10;Память: 12 / 256 ГБ"></textarea>
              </label>
              <label class="admin-field form-grid__full">
                <span>Цвета <small>hex через запятую</small></span>
                <input formControlName="colorsText" placeholder="#1e2126, #d8d3c7" />
              </label>
            </div>

            <div class="form-toggles">
              <label class="admin-check">
                <input type="checkbox" formControlName="isNew" />
                <span class="admin-check__box"><app-icon name="check" [size]="11" /></span>
                Новинка
              </label>
              <label class="admin-check">
                <input type="checkbox" formControlName="isHit" />
                <span class="admin-check__box"><app-icon name="check" [size]="11" /></span>
                Хит продаж
              </label>
            </div>

            <div class="modal__foot">
              <span class="modal__hint"><app-icon name="shield" [size]="13" /> Действие попадёт в аудит</span>
              <div class="modal__actions">
                <button type="button" class="admin-btn admin-btn--ghost" (click)="closeModal()">Отмена</button>
                <button type="submit" class="admin-btn admin-btn--primary" [disabled]="saving()">
                  @if (saving()) { <span class="spinner spinner--sm"></span> }
                  {{ editing() ? 'Сохранить' : 'Создать товар' }}
                </button>
              </div>
            </div>
          </form>
        </section>
      </div>
    }

    @if (deleteTarget(); as target) {
      <div class="modal-layer" role="presentation">
        <button type="button" class="modal-backdrop" (click)="deleteTarget.set(null)" aria-label="Закрыть"></button>
        <section class="confirm" role="alertdialog" aria-modal="true">
          <span class="confirm__icon"><app-icon name="trash" [size]="24" /></span>
          <h2>Удалить товар?</h2>
          <p>«{{ target.title }}» исчезнет из каталога. Заказы с этим товаром сохранятся в истории.</p>
          <div class="confirm__actions">
            <button type="button" class="admin-btn admin-btn--ghost" (click)="deleteTarget.set(null)">Отмена</button>
            <button type="button" class="admin-btn admin-btn--danger" (click)="remove()" [disabled]="saving()">
              {{ saving() ? 'Удаляем…' : 'Удалить' }}
            </button>
          </div>
        </section>
      </div>
    }
  `
})
export class ProductsComponent {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);

  readonly products = signal<AdminProduct[]>([]);
  readonly categories = signal<Category[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly search = signal('');
  readonly categoryFilter = signal('all');
  readonly stockFilter = signal('all');
  readonly modalOpen = signal(false);
  readonly editing = signal<AdminProduct | null>(null);
  readonly deleteTarget = signal<AdminProduct | null>(null);
  readonly saving = signal(false);
  readonly formError = signal('');
  readonly canWrite = computed(() => this.auth.can('products.write'));
  readonly formatPrice = formatPrice;

  readonly form = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.minLength(2)]],
    brand: ['', [Validators.required]],
    category: ['audio', [Validators.required]],
    price: [0, [Validators.required, Validators.min(1)]],
    oldPrice: [0],
    stock: [0, [Validators.required, Validators.min(0)]],
    badge: [''],
    short: [''],
    description: [''],
    image: ['/media/products/placeholder.svg'],
    color: ['#f26a3d'],
    specsText: [''],
    colorsText: [''],
    isNew: [false],
    isHit: [false]
  });

  readonly filtered = computed(() => {
    const query = this.search().trim().toLowerCase();
    const category = this.categoryFilter();
    const stock = this.stockFilter();
    return this.products().filter((product) => {
      if (category !== 'all' && product.category !== category) return false;
      if (stock === 'low' && product.stock > 6) return false;
      if (stock === 'out' && product.stock !== 0) return false;
      if (!query) return true;
      return `${product.title} ${product.brand} ${product.id}`.toLowerCase().includes(query);
    });
  });

  readonly lowStockCount = computed(() => this.products().filter((item) => item.stock > 0 && item.stock <= 6).length);
  readonly outOfStockCount = computed(() => this.products().filter((item) => item.stock === 0).length);

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.api.adminProducts().subscribe({
      next: (result) => {
        this.products.set(result.items);
        this.categories.set(result.categories.filter((category) => category.id !== 'all'));
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Не удалось загрузить товары');
        this.loading.set(false);
      }
    });
  }

  categoryName(id: string): string {
    return this.categories().find((category) => category.id === id)?.name ?? id;
  }

  showError(field: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[field];
    return Boolean(control.invalid && (control.touched || control.dirty));
  }

  openCreate(): void {
    this.editing.set(null);
    this.formError.set('');
    this.form.reset({
      title: '',
      brand: '',
      category: this.categories()[0]?.id ?? 'audio',
      price: 0,
      oldPrice: 0,
      stock: 0,
      badge: '',
      short: '',
      description: '',
      image: '/media/products/placeholder.svg',
      color: '#f26a3d',
      specsText: '',
      colorsText: '',
      isNew: true,
      isHit: false
    });
    this.modalOpen.set(true);
  }

  openEdit(product: AdminProduct): void {
    if (!this.canWrite()) {
      this.toast.info('У менеджера режим просмотра');
      return;
    }
    this.editing.set(product);
    this.formError.set('');
    this.form.reset({
      title: product.title,
      brand: product.brand,
      category: product.category,
      price: product.price,
      oldPrice: product.oldPrice ?? 0,
      stock: product.stock,
      badge: product.badge ?? '',
      short: product.short,
      description: product.description,
      image: product.image,
      color: product.color,
      specsText: product.specs.map((spec) => `${spec.label}: ${spec.value}`).join('\n'),
      colorsText: product.colors.join(', '),
      isNew: product.isNew,
      isHit: product.isHit
    });
    this.modalOpen.set(true);
  }

  closeModal(): void {
    if (this.saving()) return;
    this.modalOpen.set(false);
    this.formError.set('');
  }

  save(): void {
    if (!this.canWrite() || this.saving()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.formError.set('Проверьте обязательные поля');
      return;
    }
    const value = this.form.getRawValue();
    const specs = value.specsText
      .split('\n')
      .map((line) => {
        const separator = line.indexOf(':');
        if (separator < 1) return null;
        return {
          label: line.slice(0, separator).trim(),
          value: line.slice(separator + 1).trim()
        };
      })
      .filter((spec): spec is { label: string; value: string } =>
        Boolean(spec && spec.label && spec.value)
      );
    const payload = {
      title: value.title.trim(),
      brand: value.brand.trim(),
      category: value.category,
      price: value.price,
      oldPrice: value.oldPrice > 0 ? value.oldPrice : null,
      stock: value.stock,
      badge: value.badge.trim() || null,
      short: value.short.trim(),
      description: value.description.trim(),
      image: value.image.trim(),
      color: value.color.trim() || '#f26a3d',
      specs,
      colors: value.colorsText
        .split(',')
        .map((color) => color.trim())
        .filter((color) => /^#[0-9a-f]{3,8}$/i.test(color)),
      isNew: value.isNew,
      isHit: value.isHit
    };

    this.saving.set(true);
    this.formError.set('');
    const request = this.editing()
      ? this.api.updateProduct(this.editing()!.id, payload)
      : this.api.createProduct(payload);

    request.subscribe({
      next: () => {
        this.toast.success(this.editing() ? 'Товар обновлён' : 'Товар создан');
        this.saving.set(false);
        this.modalOpen.set(false);
        this.load();
      },
      error: (error) => {
        this.saving.set(false);
        this.formError.set(error?.error?.error?.message ?? 'Не удалось сохранить товар');
        this.toast.error('Проверьте форму');
      }
    });
  }

  askDelete(product: AdminProduct): void {
    if (!this.canWrite()) return;
    this.deleteTarget.set(product);
  }

  remove(): void {
    const target = this.deleteTarget();
    if (!target || this.saving()) return;
    this.saving.set(true);
    this.api.deleteProduct(target.id).subscribe({
      next: () => {
        this.toast.success('Товар удалён');
        this.saving.set(false);
        this.deleteTarget.set(null);
        this.load();
      },
      error: () => {
        this.toast.error('Не удалось удалить товар');
        this.saving.set(false);
      }
    });
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.deleteTarget()) this.deleteTarget.set(null);
    else this.closeModal();
  }
}
