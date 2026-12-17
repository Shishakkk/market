import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet
} from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { formatDate, initials, roleLabels } from '../core/format';
import { ToastService } from '../core/toast.service';
import { IconComponent, IconName } from '../shared/icon.component';

interface NavItem {
  path: string;
  label: string;
  icon: IconName;
  hint?: string;
}

@Component({
  selector: 'app-admin-layout',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="admin-shell">
      <aside class="admin-sidebar" [class.is-open]="mobileOpen()">
        <a routerLink="/dashboard" class="admin-logo" (click)="mobileOpen.set(false)">
          <span class="admin-logo__mark">
            <app-icon name="stolby" [size]="18" />
          </span>
          <span class="admin-logo__text">
            <small class="admin-logo__top">Красноярск</small>
            <span class="admin-logo__bottom">Техника<span>.</span></span>
            <small class="admin-logo__sub">ADMIN</small>
          </span>
        </a>

        <div class="admin-workspace">
          <span class="admin-workspace__dot"></span>
          <span>
            <small>Рабочее пространство</small>
            <strong>Интернет-магазин</strong>
          </span>
          <app-icon name="chevron-down" [size]="14" />
        </div>

        <nav class="admin-nav" aria-label="Админ-навигация">
          <span class="admin-nav__label">Управление</span>
          @for (item of navItems; track item.path) {
            <a
              [routerLink]="item.path"
              routerLinkActive="is-active"
              class="admin-nav__link"
              (click)="mobileOpen.set(false)"
            >
              <app-icon [name]="item.icon" [size]="19" />
              <span>{{ item.label }}</span>
              @if (item.hint) {
                <span class="admin-nav__hint">{{ item.hint }}</span>
              }
            </a>
          }
        </nav>

        <div class="sidebar-card">
          <span class="sidebar-card__icon">
            <app-icon name="shield" [size]="18" />
          </span>
          <div>
            <strong>Аудит включён</strong>
            <p>Каждое действие фиксируется в журнале с IP и ролью.</p>
          </div>
          <a routerLink="/logs" class="sidebar-card__link">
            Открыть журнал <app-icon name="arrow-right" [size]="13" />
          </a>
        </div>

        <div class="sidebar-user">
          <span class="sidebar-user__avatar">{{ initials(user()?.name ?? '') }}</span>
          <span class="sidebar-user__body">
            <strong>{{ user()?.name }}</strong>
            <small>{{ roleLabels[user()?.role ?? 'customer'] }}</small>
          </span>
          <button type="button" (click)="logout()" aria-label="Выйти" class="sidebar-user__logout">
            <app-icon name="logout" [size]="17" />
          </button>
        </div>
      </aside>

      @if (mobileOpen()) {
        <button
          type="button"
          class="admin-sidebar-backdrop"
          (click)="mobileOpen.set(false)"
          aria-label="Закрыть меню"
        ></button>
      }

      <div class="admin-main">
        <header class="admin-topbar">
          <button
            type="button"
            class="admin-topbar__burger"
            (click)="mobileOpen.set(true)"
            aria-label="Открыть меню"
          >
            <app-icon name="menu" [size]="21" />
          </button>
          <div class="admin-topbar__title">
            <h1>{{ pageTitle() }}</h1>
            <p>{{ pageSubtitle() }}</p>
          </div>
          <div class="admin-topbar__actions">
            <a class="admin-store-link" [href]="storeUrl" target="_blank" rel="noreferrer">
              <app-icon name="external" [size]="15" />
              <span>На витрину</span>
            </a>
            <span class="admin-date">
              <app-icon name="clock" [size]="15" />
              {{ today }}
            </span>
            <span class="admin-avatar">{{ initials(user()?.name ?? '') }}</span>
          </div>
        </header>

        <main class="admin-content">
          <router-outlet />
        </main>
      </div>
    </div>
  `
})
export class AdminLayoutComponent {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly navigation = toSignal(
    this.router.events.pipe(filter((event) => event instanceof NavigationEnd)),
    { initialValue: null }
  );

  readonly mobileOpen = signal(false);
  readonly user = this.auth.user;
  readonly roleLabels = roleLabels;
  readonly initials = initials;
  readonly today = formatDate(new Date().toISOString());
  readonly storeUrl =
    typeof window !== 'undefined' && window.location.port === '4200'
      ? 'http://localhost:5173'
      : '/';

  readonly navItems: NavItem[] = [
    { path: '/dashboard', label: 'Обзор', icon: 'dashboard' },
    { path: '/products', label: 'Товары', icon: 'package' },
    { path: '/orders', label: 'Заказы', icon: 'receipt' },
    { path: '/warehouses', label: 'Склады', icon: 'warehouse' },
    { path: '/delivery', label: 'Карта доставки', icon: 'map' },
    { path: '/users', label: 'Пользователи', icon: 'users' },
    { path: '/logs', label: 'Журнал действий', icon: 'logs', hint: 'audit' }
  ];

  readonly pageTitle = computed(() => {
    this.navigation();
    return this.currentData('title') ?? 'Обзор';
  });

  readonly pageSubtitle = computed(() => {
    this.navigation();
    return this.currentData('subtitle') ?? 'Управление магазином';
  });

  async logout(): Promise<void> {
    await this.auth.logout();
    this.toast.info('Вы вышли из админ-панели');
    await this.router.navigate(['/login']);
  }

  private currentData(key: string): string | undefined {
    let route = this.router.routerState.root;
    while (route.firstChild) route = route.firstChild;
    return route.snapshot.data[key] as string | undefined;
  }
}
