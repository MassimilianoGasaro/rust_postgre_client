import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type IconName =
  | 'mail'
  | 'lock'
  | 'user'
  | 'pulse'
  | 'dashboard'
  | 'upload'
  | 'user-check'
  | 'inbox'
  | 'users'
  | 'logout'
  | 'menu'
  | 'close'
  | 'chevrons'
  | 'trash'
  | 'chevron-left'
  | 'chevron-right'
  | 'calendar'
  | 'library'
  | 'sport-running'
  | 'sport-cycling'
  | 'sport-swimming'
  | 'sport-walking'
  | 'sport-hiking'
  | 'sport-strength'
  | 'sport-other'
  | 'grip'
  | 'arrow-up'
  | 'arrow-down'
  | 'plus'
  | 'check';

/** Icone SVG in linea (tratto `currentColor`): sostituiscono il font Material Icons. */
@Component({
  selector: 'app-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  styles: `
    :host {
      display: inline-flex;
      width: var(--icon-size, 16px);
      height: var(--icon-size, 16px);
    }
    svg {
      width: 100%;
      height: 100%;
    }
  `,
  template: `
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      @switch (name()) {
        @case ('mail') {
          <svg:rect x="3" y="5" width="18" height="14" rx="2" />
          <svg:path d="m3 7 9 6 9-6" />
        }
        @case ('lock') {
          <svg:rect x="4" y="11" width="16" height="10" rx="2" />
          <svg:path d="M8 11V7a4 4 0 0 1 8 0v4" />
        }
        @case ('user') {
          <svg:circle cx="12" cy="8" r="4" />
          <svg:path d="M4 21a8 8 0 0 1 16 0" />
        }
        @case ('pulse') {
          <svg:path d="M2 12h4l3-7 4 14 3-7h6" />
        }
        @case ('dashboard') {
          <svg:rect x="3" y="3" width="7" height="9" rx="1" />
          <svg:rect x="14" y="3" width="7" height="5" rx="1" />
          <svg:rect x="14" y="12" width="7" height="9" rx="1" />
          <svg:rect x="3" y="16" width="7" height="5" rx="1" />
        }
        @case ('upload') {
          <svg:path d="M12 15V3" />
          <svg:path d="m7 8 5-5 5 5" />
          <svg:path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
        }
        @case ('user-check') {
          <svg:circle cx="9" cy="7" r="4" />
          <svg:path d="M2 21a7 7 0 0 1 14 0" />
          <svg:path d="m16 11 2 2 4-4" />
        }
        @case ('inbox') {
          <svg:path d="M22 12h-6l-2 3h-4l-2-3H2" />
          <svg:path
            d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"
          />
        }
        @case ('users') {
          <svg:path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <svg:circle cx="9" cy="7" r="4" />
          <svg:path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <svg:path d="M16 3.13a4 4 0 0 1 0 7.75" />
        }
        @case ('logout') {
          <svg:path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <svg:path d="m16 17 5-5-5-5" />
          <svg:path d="M21 12H9" />
        }
        @case ('menu') {
          <svg:path d="M4 6h16M4 12h16M4 18h16" />
        }
        @case ('close') {
          <svg:path d="M18 6 6 18M6 6l12 12" />
        }
        @case ('trash') {
          <svg:path d="M3 6h18" />
          <svg:path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
          <svg:path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
        }
        @case ('chevron-left') {
          <svg:path d="m15 18-6-6 6-6" />
        }
        @case ('chevron-right') {
          <svg:path d="m9 18 6-6-6-6" />
        }
        @case ('chevrons') {
          <svg:path d="m7 15 5 5 5-5" />
          <svg:path d="m7 9 5-5 5 5" />
        }
        @case ('calendar') {
          <svg:rect x="3" y="4" width="18" height="18" rx="2" />
          <svg:path d="M16 2v4M8 2v4M3 10h18" />
        }
        @case ('library') {
          <svg:path d="m16 6 4 14" />
          <svg:path d="M12 6v14" />
          <svg:path d="M8 8v12" />
          <svg:path d="M4 4v16" />
        }
        @case ('sport-running') {
          <svg:circle cx="14" cy="4" r="2" />
          <svg:path d="m5 22 3.5-6.5L12 17l2 5" />
          <svg:path d="m8.5 15.5 1-5 3.5-1.5 2.5 3 3.5 1" />
          <svg:path d="m9.5 10.5-3 .5" />
        }
        @case ('sport-cycling') {
          <svg:circle cx="5.5" cy="17.5" r="3.5" />
          <svg:circle cx="18.5" cy="17.5" r="3.5" />
          <svg:circle cx="15" cy="5" r="1" />
          <svg:path d="M12 17.5V14l-3-3 4-3 2 3h2" />
        }
        @case ('sport-swimming') {
          <svg:path d="M2 18c1.5 1.5 3 1.5 4.5 0s3-1.5 4.5 0 3 1.5 4.5 0 3-1.5 4.5 0" />
          <svg:path d="M2 13c1.5 1.5 3 1.5 4.5 0s3-1.5 4.5 0 3 1.5 4.5 0 3-1.5 4.5 0" />
          <svg:circle cx="16" cy="5" r="2" />
          <svg:path d="m6 11 4-4 4 3 3 1" />
        }
        @case ('sport-walking') {
          <svg:circle cx="13" cy="4" r="2" />
          <svg:path d="m9 22 2-7-3-3 2-5 3 .5 2 3.5 3 1" />
          <svg:path d="m13 15 1 3 1 4" />
          <svg:path d="M6 12 4.5 9" />
        }
        @case ('sport-hiking') {
          <svg:path d="m3 20 6-11 4 7 3-4 5 8z" />
          <svg:circle cx="17" cy="5" r="2" />
        }
        @case ('sport-strength') {
          <svg:path d="M6.5 6.5v11M17.5 6.5v11" />
          <svg:path d="M3 9v6M21 9v6" />
          <svg:path d="M6.5 12h11" />
        }
        @case ('sport-other') {
          <svg:circle cx="12" cy="12" r="9" />
          <svg:path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7" />
          <svg:path d="M12 17h.01" />
        }
        @case ('grip') {
          <svg:circle cx="9" cy="6" r="1" />
          <svg:circle cx="15" cy="6" r="1" />
          <svg:circle cx="9" cy="12" r="1" />
          <svg:circle cx="15" cy="12" r="1" />
          <svg:circle cx="9" cy="18" r="1" />
          <svg:circle cx="15" cy="18" r="1" />
        }
        @case ('arrow-up') {
          <svg:path d="M12 19V5" />
          <svg:path d="m5 12 7-7 7 7" />
        }
        @case ('arrow-down') {
          <svg:path d="M12 5v14" />
          <svg:path d="m19 12-7 7-7-7" />
        }
        @case ('plus') {
          <svg:path d="M12 5v14M5 12h14" />
        }
        @case ('check') {
          <svg:path d="M20 6 9 17l-5-5" />
        }
      }
    </svg>
  `,
})
export class IconComponent {
  readonly name = input.required<IconName>();
}
