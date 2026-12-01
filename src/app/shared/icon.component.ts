import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type IconName = 'mail' | 'lock' | 'user' | 'pulse';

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
      }
    </svg>
  `,
})
export class IconComponent {
  readonly name = input.required<IconName>();
}
