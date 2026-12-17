import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { ToastService } from '../../core/toast.service';
import { IconComponent } from '../../shared/icon.component';

const demoAccounts = [
  { label: 'Администратор', email: 'admin@krastech.ru', password: 'Admin123!', note: 'полный доступ' },
  { label: 'Менеджер', email: 'manager@krastech.ru', password: 'Manager123!', note: 'заказы и аудит' }
];

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="auth-admin">
      <section class="auth-admin__form-side">
        <a class="auth-admin__logo" [href]="storeUrl">
          <span class="auth-admin__logo-mark"><app-icon name="stolby" [size]="18" /></span>
          <span class="auth-admin__logo-text">
            <small>Красноярск</small>
            <strong>Техника<span class="accent">.</span></strong>
            <em>ADMIN</em>
          </span>
        </a>

        <div class="auth-admin__form-wrap">
          <span class="eyebrow"><span class="eyebrow__dot"></span> Служебный вход</span>
          <h1>Панель<br />управления<span class="accent">.</span></h1>
          <p class="auth-admin__lead">
            Только для команды «Красноярск Техника». Здесь — заказы, товары, пользователи и полный
            журнал действий.
          </p>

          <form [formGroup]="form" (ngSubmit)="submit()" class="auth-admin__form" novalidate>
            <label class="admin-field" [class.has-error]="showError('email')">
              <span>Email</span>
              <div class="admin-field__control">
                <app-icon name="mail" [size]="17" />
                <input type="email" formControlName="email" placeholder="admin@krastech.ru" autocomplete="email" />
              </div>
              @if (showError('email')) {
                <small>Укажите корректный email</small>
              }
            </label>

            <label class="admin-field" [class.has-error]="showError('password')">
              <span>Пароль</span>
              <div class="admin-field__control">
                <app-icon name="shield" [size]="17" />
                <input
                  [type]="showPassword() ? 'text' : 'password'"
                  formControlName="password"
                  placeholder="Минимум 8 символов"
                  autocomplete="current-password"
                />
                <button type="button" class="admin-field__eye" (click)="showPassword.set(!showPassword())" aria-label="Показать пароль">
                  <app-icon name="eye" [size]="17" />
                </button>
              </div>
              @if (showError('password')) {
                <small>Введите пароль</small>
              }
            </label>

            @if (error()) {
              <div class="admin-alert" role="alert">
                <app-icon name="alert" [size]="17" />
                {{ error() }}
              </div>
            }

            <button type="submit" class="admin-btn admin-btn--primary admin-btn--wide" [disabled]="submitting()">
              @if (submitting()) {
                <span class="spinner spinner--sm"></span> Проверяем доступ…
              } @else {
                Войти в панель <app-icon name="arrow-right" [size]="17" />
              }
            </button>
          </form>

          <div class="admin-demo">
            <span class="admin-demo__label">Демо-доступы</span>
            <div class="admin-demo__grid">
              @for (account of demoAccounts; track account.email) {
                <button type="button" class="admin-demo__card" (click)="quickLogin(account)" [disabled]="submitting()">
                  <span class="admin-demo__avatar">{{ account.label.charAt(0) }}</span>
                  <span>
                    <strong>{{ account.label }}</strong>
                    <small>{{ account.note }}</small>
                  </span>
                  <app-icon name="arrow-up-right" [size]="15" />
                </button>
              }
            </div>
            <p>admin@krastech.ru / Admin123! · manager@krastech.ru / Manager123!</p>
          </div>
        </div>

        <div class="auth-admin__foot">
          <a href="/">← Вернуться на витрину</a>
          <span>KRASTECH / CONTROL ROOM / 2026</span>
        </div>
      </section>

      <aside class="auth-admin__visual">
        <div class="auth-admin__visual-grid"></div>
        <div class="auth-admin__visual-top">
          <span>SECURE ACCESS</span>
          <span class="auth-admin__online"><i></i> API ONLINE</span>
        </div>
        <div class="auth-admin__visual-center">
          <span class="auth-admin__huge">CONTROL<span>.</span></span>
          <p>Один экран для всего магазина.<br />Роли. Заказы. Аудит.</p>
        </div>
        <div class="auth-admin__metrics">
          <div><strong>2 400+</strong><span>заказов обработано</span></div>
          <div><strong>3</strong><span>уровня доступа</span></div>
          <div><strong>100%</strong><span>действий в аудите</span></div>
        </div>
        <span class="auth-admin__badge"><app-icon name="lock" [size]="15" /> RBAC / JWT</span>
      </aside>
    </div>
  `
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly demoAccounts = demoAccounts;
  readonly submitting = signal(false);
  readonly showPassword = signal(false);
  readonly error = signal('');
  readonly storeUrl =
    typeof window !== 'undefined' && window.location.port === '4200'
      ? 'http://localhost:5173'
      : '/';
  readonly form = this.fb.nonNullable.group({
    email: ['admin@krastech.ru', [Validators.required, Validators.email]],
    password: ['Admin123!', [Validators.required, Validators.minLength(8)]]
  });

  showError(field: 'email' | 'password'): boolean {
    const control = this.form.controls[field];
    return control.invalid && (control.dirty || control.touched);
  }

  quickLogin(account: (typeof demoAccounts)[number]): void {
    this.form.setValue({ email: account.email, password: account.password });
    this.submit();
  }

  async submit(): Promise<void> {
    if (this.submitting()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.submitting.set(true);
    this.error.set('');
    try {
      const user = await this.auth.login(
        this.form.controls.email.value.trim(),
        this.form.controls.password.value
      );
      this.toast.success(`Добро пожаловать, ${user.name.split(' ')[0]}`);
      await this.router.navigate(['/dashboard']);
    } catch (error) {
      this.error.set(
        error instanceof Error ? error.message : 'Не удалось войти. Проверьте данные.'
      );
    } finally {
      this.submitting.set(false);
    }
  }
}
