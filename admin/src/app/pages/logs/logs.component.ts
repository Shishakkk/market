import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  computed,
  inject,
  signal
} from '@angular/core';
import { JsonPipe } from '@angular/common';
import { ApiService } from '../../core/api.service';
import {
  formatDate,
  formatTime,
  levelLabels,
  relativeTime
} from '../../core/format';
import { AuditEntry, LogLevel } from '../../core/models';
import { ToastService } from '../../core/toast.service';
import { IconComponent } from '../../shared/icon.component';

const PAGE_SIZE = 25;

@Component({
  selector: 'app-logs',
  standalone: true,
  imports: [IconComponent, JsonPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-toolbar">
      <div class="page-toolbar__stats">
        <span class="stat-chip"><strong>{{ total() }}</strong> событий</span>
        <span class="stat-chip"><strong>{{ securityTotal() }}</strong> security</span>
        <span class="stat-chip"><strong>{{ warnTotal() }}</strong> предупреждений</span>
        <span class="stat-chip"><strong>{{ lastUpdated() }}</strong></span>
      </div>
      <div class="logs-controls">
        <label class="live-toggle">
          <input type="checkbox" [checked]="autoRefresh()" (change)="autoRefresh.set($any($event.target).checked)" />
          <span class="live-toggle__track"><span></span></span>
          Автообновление
        </label>
        <button type="button" class="admin-btn admin-btn--ghost admin-btn--sm" (click)="exportJson()">
          <app-icon name="download" [size]="15" /> Экспорт
        </button>
        <button type="button" class="admin-btn admin-btn--primary admin-btn--sm" (click)="load()" [disabled]="loading()">
          <app-icon name="refresh" [size]="15" /> Обновить
        </button>
      </div>
    </div>

    <section class="panel logs-panel">
      <div class="table-toolbar">
        <form class="admin-search admin-search--form" (submit)="applySearch($event)">
          <app-icon name="search" [size]="16" />
          <input
            type="search"
            placeholder="Действие, пользователь, путь, meta…"
            [value]="query()"
            (input)="query.set($any($event.target).value)"
          />
          <button type="submit">Найти</button>
        </form>
        <div class="level-tabs">
          @for (level of levels; track level.id) {
            <button type="button" [class.is-active]="activeLevel() === level.id" (click)="setLevel(level.id)">
              <span [class]="'level-dot level-dot--' + level.id"></span>
              {{ level.label }}
            </button>
          }
        </div>
      </div>

      @if (loading() && !entries().length) {
        <div class="admin-loading"><span class="spinner"></span> Читаем журнал аудита…</div>
      } @else {
        <div class="log-list">
          @for (entry of entries(); track entry.id) {
            <article class="log-row" [class.is-open]="expanded() === entry.id">
              <button type="button" class="log-row__main" (click)="toggle(entry.id)">
                <span class="log-row__time">
                  <strong>{{ formatTime(entry.ts) }}</strong>
                  <small>{{ formatDate(entry.ts) }}</small>
                </span>
                <span class="log-row__level">
                  <span [class]="'level-pill level-pill--' + entry.level">
                    <span class="level-dot" [class]="'level-dot level-dot--' + entry.level"></span>
                    {{ levelLabels[entry.level] }}
                  </span>
                </span>
                <span class="log-row__action">
                  <strong>{{ entry.action }}</strong>
                  <small>{{ entry.source === 'client' ? 'клиентское событие' : entry.method || 'система' }}</small>
                </span>
                <span class="log-row__actor">
                  @if (entry.actor) {
                    <strong>{{ entry.actor.name }}</strong>
                    <small>{{ entry.actor.email }}</small>
                  } @else {
                    <strong>Гость / система</strong>
                    <small>{{ entry.ip || '—' }}</small>
                  }
                </span>
                <span class="log-row__path">
                  <code>{{ entry.path || '—' }}</code>
                  @if (entry.status) {
                    <small [class.is-error]="entry.status >= 400">{{ entry.status }}</small>
                  }
                </span>
                <span class="log-row__chevron">
                  <app-icon name="chevron-right" [size]="15" />
                </span>
              </button>

              @if (expanded() === entry.id) {
                <div class="log-details">
                  <div class="log-details__grid">
                    <div><span>ID события</span><code>{{ entry.id }}</code></div>
                    <div><span>Время (ISO)</span><code>{{ entry.ts }}</code></div>
                    <div><span>IP-адрес</span><code>{{ entry.ip || '—' }}</code></div>
                    <div><span>Источник</span><code>{{ entry.source }}</code></div>
                    <div><span>Метод</span><code>{{ entry.method || '—' }}</code></div>
                    <div><span>Статус</span><code>{{ entry.status || '—' }}</code></div>
                    <div><span>Длительность</span><code>{{ entry.durationMs !== null ? entry.durationMs + ' мс' : '—' }}</code></div>
                    <div><span>Роль актора</span><code>{{ entry.actor?.role || '—' }}</code></div>
                  </div>
                  <div class="log-details__meta">
                    <span>Metadata</span>
                    <pre>{{ entry.meta | json }}</pre>
                  </div>
                  <div class="log-details__ua">
                    <span>User-Agent</span>
                    <code>{{ entry.userAgent || '—' }}</code>
                  </div>
                </div>
              }
            </article>
          } @empty {
            <div class="table-empty">
              <app-icon name="logs" [size]="28" />
              <strong>Событий не найдено</strong>
              <span>Попробуйте другой уровень или запрос.</span>
            </div>
          }
        </div>

        <div class="table-foot">
          <span>
            {{ offset() + 1 }}–{{ Math.min(offset() + PAGE_SIZE, total()) }} из {{ total() }}
            · <span class="muted">{{ relativeTime(lastSync()) }}</span>
          </span>
          <div class="pagination-mini">
            <button type="button" [disabled]="offset() === 0" (click)="prev()" aria-label="Предыдущая страница">
              <app-icon name="chevron-right" [size]="15" class="flip" />
            </button>
            <span>{{ page() }} / {{ pages() }}</span>
            <button type="button" [disabled]="offset() + PAGE_SIZE >= total()" (click)="next()" aria-label="Следующая страница">
              <app-icon name="chevron-right" [size]="15" />
            </button>
          </div>
        </div>
      }
    </section>
  `
})
export class LogsComponent implements OnDestroy {
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);
  private timer?: ReturnType<typeof setInterval>;

  readonly entries = signal<AuditEntry[]>([]);
  readonly total = signal(0);
  readonly loading = signal(true);
  readonly offset = signal(0);
  readonly query = signal('');
  readonly activeLevel = signal<LogLevel | 'all'>('all');
  readonly autoRefresh = signal(true);
  readonly expanded = signal<string | null>(null);
  readonly lastSync = signal(new Date().toISOString());
  readonly lastUpdated = signal('сейчас');
  readonly securityTotal = signal(0);
  readonly warnTotal = signal(0);
  readonly page = computed(() => Math.floor(this.offset() / PAGE_SIZE) + 1);
  readonly pages = computed(() => Math.max(Math.ceil(this.total() / PAGE_SIZE), 1));
  readonly levelLabels = levelLabels;
  readonly formatTime = formatTime;
  readonly formatDate = formatDate;
  readonly relativeTime = relativeTime;
  readonly PAGE_SIZE = PAGE_SIZE;
  readonly Math = Math;
  readonly levels: { id: LogLevel | 'all'; label: string }[] = [
    { id: 'all', label: 'Все' },
    { id: 'info', label: 'События' },
    { id: 'warn', label: 'Внимание' },
    { id: 'security', label: 'Безопасность' },
    { id: 'error', label: 'Ошибки' }
  ];

  constructor() {
    this.load();
    this.api.stats().subscribe({
      next: (result) => {
        this.securityTotal.set(result.logs.security24h);
        this.warnTotal.set(result.logs.warnings24h);
      },
      error: () => undefined
    });
    this.timer = setInterval(() => {
      if (this.autoRefresh() && !this.loading()) this.load(true);
    }, 8000);
  }

  ngOnDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  load(silent = false): void {
    if (!silent) this.loading.set(true);
    this.api
      .logs({
        level: this.activeLevel() === 'all' ? undefined : this.activeLevel(),
        q: this.query().trim() || undefined,
        limit: PAGE_SIZE,
        offset: this.offset()
      })
      .subscribe({
        next: (result) => {
          this.entries.set(result.items);
          this.total.set(result.total);
          this.loading.set(false);
          this.lastSync.set(new Date().toISOString());
          this.lastUpdated.set('обновлено ' + formatTime(this.lastSync()));
        },
        error: () => {
          this.loading.set(false);
          if (!silent) this.toast.error('Не удалось прочитать журнал');
        }
      });
  }

  applySearch(event: Event): void {
    event.preventDefault();
    this.offset.set(0);
    this.load();
  }

  setLevel(level: LogLevel | 'all'): void {
    this.activeLevel.set(level);
    this.offset.set(0);
    this.load();
  }

  toggle(id: string): void {
    this.expanded.set(this.expanded() === id ? null : id);
  }

  prev(): void {
    if (this.offset() === 0) return;
    this.offset.set(Math.max(this.offset() - PAGE_SIZE, 0));
    this.load();
  }

  next(): void {
    if (this.offset() + PAGE_SIZE >= this.total()) return;
    this.offset.set(this.offset() + PAGE_SIZE);
    this.load();
  }

  exportJson(): void {
    const payload = {
      exportedAt: new Date().toISOString(),
      filters: {
        level: this.activeLevel(),
        query: this.query() || null
      },
      items: this.entries()
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `krastech-audit-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    this.toast.success('Журнал экспортирован в JSON');
  }
}
