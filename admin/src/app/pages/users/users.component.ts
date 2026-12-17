import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { formatDate, formatPrice, initials, roleLabels } from '../../core/format';
import { AdminUser, Role } from '../../core/models';
import { ToastService } from '../../core/toast.service';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-users',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-toolbar">
      <div class="page-toolbar__stats">
        <span class="stat-chip"><strong>{{ users().length }}</strong> аккаунтов</span>
        <span class="stat-chip"><strong>{{ countRole('admin') }}</strong> админов</span>
        <span class="stat-chip"><strong>{{ countRole('manager') }}</strong> менеджеров</span>
        <span class="stat-chip"><strong>{{ countRole('customer') }}</strong> покупателей</span>
      </div>
      @if (isAdmin()) {
        <span class="readonly-note"><app-icon name="shield" [size]="14" /> Смена роли пишется в журнал безопасности</span>
      } @else {
        <span class="readonly-note"><app-icon name="eye" [size]="14" /> Менеджер видит роли, но не может их менять</span>
      }
    </div>

    <section class="panel users-panel">
      <div class="table-toolbar">
        <label class="admin-search">
          <app-icon name="search" [size]="16" />
          <input
            type="search"
            placeholder="Имя, email или город"
            [value]="search()"
            (input)="search.set($any($event.target).value)"
          />
        </label>
        <div class="status-tabs">
          @for (tab of roleTabs; track tab.id) {
            <button type="button" [class.is-active]="roleFilter() === tab.id" (click)="roleFilter.set(tab.id)">
              {{ tab.label }}
              <span>{{ tab.id === 'all' ? users().length : countRole(tab.id) }}</span>
            </button>
          }
        </div>
      </div>

      @if (loading()) {
        <div class="admin-loading"><span class="spinner"></span> Загружаем пользователей…</div>
      } @else {
        <div class="table-wrap">
          <table class="admin-table users-table">
            <thead>
              <tr>
                <th>Пользователь</th>
                <th>Роль и доступ</th>
                <th>Заказы</th>
                <th>Потрачено</th>
                <th>Регистрация</th>
                <th>Последний вход</th>
              </tr>
            </thead>
            <tbody>
              @for (user of filtered(); track user.id) {
                <tr [class.is-self]="user.id === currentUserId()">
                  <td>
                    <div class="user-cell">
                      <span class="user-cell__avatar" [class]="'user-cell__avatar user-cell__avatar--' + user.role">
                        {{ initials(user.name) }}
                      </span>
                      <span class="user-cell__body">
                        <strong>{{ user.name }} @if (user.id === currentUserId()) { <em>это вы</em> }</strong>
                        <small>{{ user.email }}</small>
                        <small class="user-cell__city">{{ user.city || 'Город не указан' }}</small>
                      </span>
                    </div>
                  </td>
                  <td>
                    <div class="role-control">
                      <span class="role-dot" [class]="'role-dot role-dot--' + user.role"></span>
                      @if (isAdmin() && user.id !== currentUserId()) {
                        <select
                          [value]="user.role"
                          (change)="changeRole(user, $any($event.target).value)"
                          [disabled]="updatingId() === user.id"
                          [attr.aria-label]="'Роль ' + user.name"
                        >
                          <option value="customer">Покупатель</option>
                          <option value="manager">Менеджер</option>
                          <option value="admin">Администратор</option>
                        </select>
                      } @else {
                        <span class="role-name">{{ roleLabels[user.role] }}</span>
                      }
                    </div>
                    <div class="permission-hint">
                      @if (user.role === 'admin') {
                        5 разделов · полный доступ
                      } @else if (user.role === 'manager') {
                        4 раздела · заказы и аудит
                      } @else {
                        витрина · личный кабинет
                      }
                    </div>
                  </td>
                  <td><strong>{{ user.ordersCount }}</strong></td>
                  <td><strong>{{ formatPrice(user.totalSpent) }}</strong></td>
                  <td><span class="date-cell">{{ formatDate(user.createdAt) }}</span></td>
                  <td>
                    <span class="date-cell">{{ user.lastLoginAt ? formatDate(user.lastLoginAt, true) : 'ещё не входил' }}</span>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="6">
                    <div class="table-empty">
                      <app-icon name="users" [size]="27" />
                      <strong>Пользователей не найдено</strong>
                      <span>Измените запрос или фильтр роли.</span>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <div class="table-foot">
          <span>Показано {{ filtered().length }} из {{ users().length }}</span>
          <span><app-icon name="shield" [size]="13" /> Роли проверяются на сервере при каждом запросе</span>
        </div>
      }
    </section>
  `
})
export class UsersComponent {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  readonly users = signal<AdminUser[]>([]);
  readonly loading = signal(true);
  readonly search = signal('');
  readonly roleFilter = signal<Role | 'all'>('all');
  readonly updatingId = signal<string | null>(null);
  readonly isAdmin = this.auth.isAdmin;
  readonly currentUserId = computed(() => this.auth.user()?.id ?? '');
  readonly roleLabels = roleLabels;
  readonly initials = initials;
  readonly formatPrice = formatPrice;
  readonly formatDate = formatDate;
  readonly roleTabs: { id: Role | 'all'; label: string }[] = [
    { id: 'all', label: 'Все' },
    { id: 'admin', label: 'Админы' },
    { id: 'manager', label: 'Менеджеры' },
    { id: 'customer', label: 'Клиенты' }
  ];

  readonly filtered = computed(() => {
    const query = this.search().trim().toLowerCase();
    const role = this.roleFilter();
    return this.users().filter((user) => {
      if (role !== 'all' && user.role !== role) return false;
      if (!query) return true;
      return `${user.name} ${user.email} ${user.city ?? ''}`.toLowerCase().includes(query);
    });
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.api.users().subscribe({
      next: (result) => {
        this.users.set(result.items);
        this.loading.set(false);
      },
      error: () => {
        this.toast.error('Не удалось загрузить пользователей');
        this.loading.set(false);
      }
    });
  }

  countRole(role: Role | 'all'): number {
    if (role === 'all') return this.users().length;
    return this.users().filter((user) => user.role === role).length;
  }

  changeRole(user: AdminUser, role: string): void {
    if (!this.isAdmin() || user.id === this.currentUserId()) return;
    if (role === user.role) return;
    const label = roleLabels[role as Role];
    this.updatingId.set(user.id);
    this.api.changeRole(user.id, role).subscribe({
      next: (result) => {
        this.users.update((users) =>
          users.map((item) =>
            item.id === user.id ? { ...item, role: result.user.role } : item
          )
        );
        this.updatingId.set(null);
        this.toast.success(`${user.name}: роль изменена на «${label}»`);
      },
      error: (error) => {
        this.updatingId.set(null);
        this.toast.error(error?.error?.error?.message ?? 'Не удалось изменить роль');
        this.load();
      }
    });
  }
}
