import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from './api.service';
import { Role, StaffUser } from './models';

const TOKEN_KEY = 'kt_token';
const USER_KEY = 'kt_admin_user';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ApiService);
  private readonly initial = this.readCached();
  readonly user = signal<StaffUser | null>(this.initial);
  readonly isLoading = signal(false);
  readonly isStaff = computed(() => {
    const role = this.user()?.role;
    return role === 'admin' || role === 'manager';
  });
  readonly isAdmin = computed(() => this.user()?.role === 'admin');

  private readCached(): StaffUser | null {
    try {
      const parsed = JSON.parse(localStorage.getItem(USER_KEY) ?? 'null') as StaffUser | null;
      return parsed && (parsed.role === 'admin' || parsed.role === 'manager') ? parsed : null;
    } catch {
      return null;
    }
  }

  async restore(): Promise<void> {
    if (!localStorage.getItem(TOKEN_KEY)) {
      this.user.set(null);
      return;
    }
    this.isLoading.set(true);
    try {
      const { user } = await firstValueFrom(this.api.me());
      if (user.role === 'admin' || user.role === 'manager') {
        this.setUser(user);
      } else {
        localStorage.removeItem(USER_KEY);
        this.user.set(null);
      }
    } catch {
      this.clear();
    } finally {
      this.isLoading.set(false);
    }
  }

  async login(email: string, password: string): Promise<StaffUser> {
    const session = await firstValueFrom(this.api.login(email, password));
    if (session.user.role !== 'admin' && session.user.role !== 'manager') {
      throw new Error('У этого аккаунта нет доступа к админ-панели');
    }
    localStorage.setItem(TOKEN_KEY, session.token);
    this.setUser(session.user);
    return session.user;
  }

  async logout(): Promise<void> {
    try {
      await firstValueFrom(this.api.logout());
    } catch {
      // token may already be invalid
    } finally {
      this.clear();
    }
  }

  clear(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    this.user.set(null);
  }

  hasRole(...roles: Role[]): boolean {
    const current = this.user();
    return Boolean(current && roles.includes(current.role));
  }

  can(permission: string): boolean {
    return Boolean(this.user()?.permissions.includes(permission));
  }

  private setUser(user: StaffUser): void {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    this.user.set(user);
  }
}
