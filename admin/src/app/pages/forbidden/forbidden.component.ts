import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { roleLabels } from '../../core/format';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-forbidden',
  standalone: true,
  imports: [RouterLink, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="forbidden-admin">
      <span class="forbidden-admin__code">403</span>
      <span class="forbidden-admin__icon"><app-icon name="shield" [size]="34" /></span>
      <h1>Недостаточно прав</h1>
      <p>
        Ваша роль — <strong>{{ roleLabels[auth.user()?.role ?? 'customer'] }}</strong>. Этот раздел
        доступен только администратору. Если доступ нужен по работе — попросите администратора
        изменить роль.
      </p>
      <div class="forbidden-admin__actions">
        <a routerLink="/dashboard" class="admin-btn admin-btn--primary">Вернуться в обзор</a>
        <a routerLink="/orders" class="admin-btn admin-btn--ghost">К заказам</a>
      </div>
      <div class="forbidden-admin__note">
        <app-icon name="logs" [size]="16" />
        Попытка доступа зафиксирована в журнале безопасности
      </div>
    </div>
  `
})
export class ForbiddenComponent {
  readonly auth = inject(AuthService);
  readonly roleLabels = roleLabels;
}
