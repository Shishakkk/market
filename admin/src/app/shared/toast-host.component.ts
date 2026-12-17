import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService } from '../core/toast.service';
import { IconComponent } from './icon.component';

@Component({
  selector: 'app-toast-host',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (toast.message(); as message) {
      <div class="admin-toast" [class]="'admin-toast admin-toast--' + message.tone" role="status">
        <span class="admin-toast__mark">
          <app-icon [name]="message.tone === 'error' ? 'alert' : 'check'" [size]="14" />
        </span>
        <span>{{ message.text }}</span>
        <button type="button" class="admin-toast__close" (click)="toast.clear()" aria-label="Закрыть">
          <app-icon name="close" [size]="14" />
        </button>
      </div>
    }
  `
})
export class ToastHostComponent {
  readonly toast = inject(ToastService);
}
