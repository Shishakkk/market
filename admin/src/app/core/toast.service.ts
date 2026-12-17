import { Injectable, signal } from '@angular/core';

export type ToastTone = 'success' | 'error' | 'info';

export interface ToastMessage {
  id: number;
  text: string;
  tone: ToastTone;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly message = signal<ToastMessage | null>(null);
  private counter = 0;
  private timer?: ReturnType<typeof setTimeout>;

  show(text: string, tone: ToastTone = 'success'): void {
    this.counter += 1;
    this.message.set({ id: this.counter, text, tone });
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.message.set(null), 3800);
  }

  success(text: string): void {
    this.show(text, 'success');
  }

  error(text: string): void {
    this.show(text, 'error');
  }

  info(text: string): void {
    this.show(text, 'info');
  }

  clear(): void {
    if (this.timer) clearTimeout(this.timer);
    this.message.set(null);
  }
}
