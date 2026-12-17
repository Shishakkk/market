import { Routes } from '@angular/router';
import { adminGuard, loginGuard } from './core/guards';
import { AdminLayoutComponent } from './layout/admin-layout.component';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [loginGuard],
    loadComponent: () =>
      import('./pages/login/login.component').then((m) => m.LoginComponent),
    title: 'Вход — Красноярск Техника'
  },
  {
    path: '',
    component: AdminLayoutComponent,
    canActivate: [adminGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./pages/dashboard/dashboard.component').then((m) => m.DashboardComponent),
        title: 'Обзор — Красноярск Техника',
        data: { title: 'Обзор', subtitle: 'Главные метрики магазина на сегодня' }
      },
      {
        path: 'products',
        loadComponent: () =>
          import('./pages/products/products.component').then((m) => m.ProductsComponent),
        title: 'Товары — Красноярск Техника',
        data: { title: 'Товары', subtitle: 'Каталог, остатки и цены' }
      },
      {
        path: 'orders',
        loadComponent: () =>
          import('./pages/orders/orders.component').then((m) => m.OrdersComponent),
        title: 'Заказы — Красноярск Техника',
        data: { title: 'Заказы', subtitle: 'Обработка и статусы доставки' }
      },
      {
        path: 'warehouses',
        loadComponent: () =>
          import('./pages/warehouses/warehouses.component').then((m) => m.WarehousesComponent),
        title: 'Склады — Красноярск Техника',
        data: { title: 'Склады', subtitle: 'Остатки товаров по городам и складам' }
      },
      {
        path: 'delivery',
        loadComponent: () =>
          import('./pages/delivery/delivery.component').then((m) => m.DeliveryComponent),
        title: 'Карта доставки — Красноярск Техника',
        data: { title: 'Карта доставки', subtitle: 'Клиенты, ближайшие ПВЗ и время доставки' }
      },
      {
        path: 'users',
        loadComponent: () =>
          import('./pages/users/users.component').then((m) => m.UsersComponent),
        title: 'Пользователи — Красноярск Техника',
        data: { title: 'Пользователи', subtitle: 'Роли и доступы команды и клиентов' }
      },
      {
        path: 'logs',
        loadComponent: () => import('./pages/logs/logs.component').then((m) => m.LogsComponent),
        title: 'Журнал действий — Красноярск Техника',
        data: { title: 'Журнал действий', subtitle: 'Аудит событий, безопасности и запросов' }
      },
      {
        path: 'forbidden',
        loadComponent: () =>
          import('./pages/forbidden/forbidden.component').then((m) => m.ForbiddenComponent),
        title: 'Доступ ограничен — Красноярск Техника',
        data: { title: 'Доступ ограничен', subtitle: 'Недостаточно прав' }
      }
    ]
  },
  { path: '**', redirectTo: 'dashboard' }
];
