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
  | 'chevron-right';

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
      }
    </svg>
  `,
})
export class IconComponent {
  readonly name = input.required<IconName>();
}
