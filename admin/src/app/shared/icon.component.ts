import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type IconName =
  | 'dashboard'
  | 'package'
  | 'receipt'
  | 'users'
  | 'logs'
  | 'search'
  | 'plus'
  | 'close'
  | 'edit'
  | 'trash'
  | 'arrow-right'
  | 'arrow-up-right'
  | 'logout'
  | 'refresh'
  | 'download'
  | 'chevron-down'
  | 'chevron-right'
  | 'external'
  | 'check'
  | 'alert'
  | 'filter'
  | 'menu'
  | 'eye'
  | 'shield'
  | 'settings'
  | 'chart'
  | 'bolt'
  | 'clock'
  | 'mail'
  | 'pin'
  | 'truck'
  | 'lock'
  | 'user'
  | 'warehouse'
  | 'map'
  | 'stolby';

const paths: Record<IconName, string> = {
  dashboard:
    'M3 3h7v7H3V3Zm11 0h7v7h-7V3ZM3 14h7v7H3v-7Zm11 0h7v7h-7v-7Z',
  package:
    'm12 2.8 8.5 4.7v9L12 21.2l-8.5-4.7v-9L12 2.8Zm-8.2 4.9 8.2 4.6 8.2-4.6M12 12.3v8.7',
  receipt:
    'M5 3h14v19l-3-2-4 2-4-2-3 2V3Zm3 5h8M8 12h8M8 16h5',
  users:
    'M9 4.6a3.4 3.4 0 1 1 0 6.8 3.4 3.4 0 0 1 0-6.8ZM3 20c.5-3.4 2.7-5.3 6-5.3s5.5 1.9 6 5.3M16 5.2a3.3 3.3 0 0 1 0 5.9M17.5 15.2c2.1.6 3.3 2.2 3.5 4.8',
  logs: 'M5 3h14v18H5V3Zm3 5h8M8 12h8M8 16h5M3 6h2M3 12h2M3 18h2',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm5.2 12.2 4.3 4.3',
  plus: 'M12 5v14M5 12h14',
  close: 'm6 6 12 12M18 6 6 18',
  edit: 'M4 20h4l11-11-4-4L4 16v4Zm9-13 4 4',
  trash:
    'M4 7h16M9 7V4.8c0-.4.3-.8.8-.8h4.4c.5 0 .8.4.8.8V7M6.5 7 7.4 20c.1.6.6 1 1.2 1h6.8c.6 0 1.1-.4 1.2-1L17.5 7M10 11v6M14 11v6',
  'arrow-right': 'M4 12h15m-6-6 6 6-6 6',
  'arrow-up-right': 'M6 18 18 6M8 6h10v10',
  logout: 'M9 4H5.5A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20H9M15 8l4 4-4 4M19 12H9',
  refresh: 'M20 11a8 8 0 1 0-2.3 6M20 4v7h-7',
  download: 'M12 3v12m-5-5 5 5 5-5M4 20h16',
  'chevron-down': 'm6 9 6 6 6-6',
  'chevron-right': 'm9 5 7 7-7 7',
  external: 'M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5',
  check: 'm4.5 12.5 5 5 10-11',
  alert: 'M12 3 2.5 20h19L12 3Zm0 6v5m0 3h.01',
  filter: 'M4 6h16M7 12h10M10 18h4',
  menu: 'M4 7h16M4 12h16M4 17h16',
  eye: 'M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12Zm6.7 0a2.8 2.8 0 1 0 5.6 0 2.8 2.8 0 0 0-5.6 0Z',
  shield:
    'm12 2.5 8 3v6.2c0 4.8-3.3 8.2-8 9.8-4.7-1.6-8-5-8-9.8V5.5l8-3Zm-3.5 9.5 2.4 2.4 4.6-5',
  settings:
    'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm7.4 6a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.6v-.2h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1Z',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  bolt: 'M13.5 2 4 14h6l-.5 8L20 9h-6.5l0-7Z',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v5l3.5 2',
  mail: 'M2.5 5h19v14h-19V5Zm1 1.5 8.5 7 8.5-7',
  pin: 'M12 21s7-5.5 7-11a7 7 0 0 0-14 0c0 5.5 7 11 7 11Zm0-13.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z',
  truck:
    'M3 6h11v11H3V6Zm11 4h4l3 3v4h-7M7 19a1.6 1.6 0 1 0 0-3.2A1.6 1.6 0 0 0 7 19Zm11 0a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2Z',
  lock: 'M5 10h14v11H5V10Zm3 0V7a4 4 0 0 1 8 0v3M12 14v3',
  user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm-7.5 16c.7-3.6 3.4-5.5 7.5-5.5s6.8 1.9 7.5 5.5',
  warehouse: 'M3 9.5 12 4l9 5.5V21H3V9.5Zm4 4h10v7.5H7V13.5ZM9 4v5.5M15 4v5.5',
  map: 'M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20V6.5Zm6-2.5v13.5M15 6.5V20',
  stolby: 'M2 20 8.1 8l3.3 6.1 3.1-5.3L22 20H2ZM18.1 3.2a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z'
};

@Component({
  selector: 'app-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      [attr.width]="size()"
      [attr.height]="size()"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      [attr.stroke-width]="strokeWidth()"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path [attr.d]="paths[name()]" />
    </svg>
  `
})
export class IconComponent {
  readonly name = input.required<IconName>();
  readonly size = input(20);
  readonly strokeWidth = input(1.8);
  readonly paths = paths;
}
