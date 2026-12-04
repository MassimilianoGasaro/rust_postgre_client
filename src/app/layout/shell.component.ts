import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { BreakpointObserver, Breakpoints } from '@angular/cdk/layout';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { map } from 'rxjs';
import { Role } from '../core/api/models';
import { AuthService } from '../core/auth/auth.service';
import { PendingRequestsService } from '../core/coach/pending-requests.service';
import { IconComponent, IconName } from '../shared/icon.component';
import { LanguageToggleComponent } from '../shared/language-toggle.component';

interface NavItem {
  link: string;
  icon: IconName;
  /** Chiave Transloco dell'etichetta */
  label: string;
  /** Mostra il conteggio delle richieste in attesa accanto all'etichetta */
  pendingBadge?: boolean;
}

/** Voci della barra laterale per ruolo (il profilo sta nel menu utente). */
const NAV_ITEMS: Record<Role, NavItem[]> = {
  athlete: [
    { link: '/dashboard', icon: 'dashboard', label: 'nav.dashboard' },
    { link: '/import', icon: 'upload', label: 'nav.import' },
    { link: '/my-coach', icon: 'user-check', label: 'nav.myCoach' },
    { link: '/calendar', icon: 'calendar', label: 'nav.calendar' },
    { link: '/library', icon: 'library', label: 'nav.library' },
  ],
  coach: [
    { link: '/coach/requests', icon: 'inbox', label: 'nav.requests', pendingBadge: true },
    { link: '/coach/athletes', icon: 'users', label: 'nav.athletes' },
    { link: '/calendar', icon: 'calendar', label: 'nav.calendar' },
    { link: '/library', icon: 'library', label: 'nav.library' },
  ],
};

/**
 * Struttura dell'app autenticata: barra laterale scura fissa (su telefono diventa un
 * pannello sopra la pagina, aperto dalla barra in alto) e contenuto della rotta a destra.
 */
@Component({
  selector: 'app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    IconComponent,
    LanguageToggleComponent,
    TranslocoPipe,
  ],
  host: {
    '(document:keydown.escape)': 'onEscape()',
    '(document:click)': 'onDocumentClick($event)',
  },
  styles: `
    :host {
      display: block;
      height: 100dvh;
    }
    .shell {
      display: grid;
      grid-template-columns: 232px minmax(0, 1fr);
      height: 100%;
    }

    // --- barra laterale ---
    .sidebar,
    .topbar {
      color-scheme: dark;
      background: var(--ui-bg);
      color: var(--ui-text);
      font-family: var(--ui-font);
    }
    .sidebar {
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      gap: 20px;
      padding: 16px 12px 12px;
      border-right: 1px solid var(--ui-border);
      overflow-y: auto;
    }
    .sidebar-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 6px;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 15px;
      font-weight: 600;
      letter-spacing: -0.01em;
      color: var(--ui-text-strong);
    }
    .logo {
      display: grid;
      place-items: center;
      width: 28px;
      height: 28px;
      border-radius: 8px;
      background: var(--ui-accent);
      color: var(--ui-accent-text);
      --icon-size: 16px;
    }

    nav ul {
      display: flex;
      flex-direction: column;
      gap: 2px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .nav-link {
      display: flex;
      align-items: center;
      gap: 10px;
      height: 36px;
      padding: 0 10px;
      border-radius: 8px;
      color: var(--ui-text-muted);
      font-size: 14px;
      font-weight: 500;
      text-decoration: none;
      transition:
        background 0.15s,
        color 0.15s;
    }
    .nav-link:hover {
      background: rgba(255, 255, 255, 0.04);
      color: var(--ui-text);
    }
    .nav-link.active {
      background: rgba(255, 122, 26, 0.1);
      color: var(--ui-text-strong);
    }
    .nav-link.active app-icon {
      color: var(--ui-accent);
    }
    .nav-link:focus-visible,
    .user-card:focus-visible {
      outline: 2px solid var(--ui-accent);
      outline-offset: -2px;
    }
    .nav-link .ui-badge {
      margin-left: auto;
    }

    // --- piede: lingua e utente ---
    .sidebar-foot {
      display: flex;
      flex-direction: column;
      gap: 10px;
      margin-top: auto;
      padding-top: 12px;
      border-top: 1px solid var(--ui-border);
    }
    .lang {
      align-self: flex-start;
      margin-left: 6px;
      color: var(--ui-text-muted);
    }
    .user {
      position: relative;
    }
    .user-card {
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      padding: 7px 8px;
      border: 0;
      border-radius: 10px;
      background: transparent;
      color: inherit;
      font: inherit;
      text-align: left;
      cursor: pointer;
    }
    .user-card:hover,
    .user-card[aria-expanded='true'] {
      background: rgba(255, 255, 255, 0.04);
    }
    .avatar {
      flex: none;
      display: grid;
      place-items: center;
      width: 30px;
      height: 30px;
      border-radius: 50%;
      background: rgba(255, 122, 26, 0.15);
      color: var(--ui-accent);
      font-size: 13px;
      font-weight: 600;
      text-transform: uppercase;
    }
    .who {
      display: flex;
      flex-direction: column;
      min-width: 0;
      flex: 1;
    }
    .who-name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: 13.5px;
      font-weight: 500;
      color: var(--ui-text-strong);
    }
    .who-role {
      font-size: 12px;
      color: var(--ui-text-muted);
    }
    .user-card > app-icon {
      color: var(--ui-text-faint);
    }
    .user-menu {
      position: absolute;
      left: 0;
      right: 0;
      bottom: calc(100% + 6px);
      z-index: 5;
    }

    // --- contenuto della rotta: sfondo scuro ereditato dal body ---
    .content {
      box-sizing: border-box;
      min-width: 0;
      padding: 24px;
      overflow-y: auto;
    }

    // --- telefono: barra in alto + pannello laterale sopra la pagina ---
    .dot {
      position: absolute;
      top: 6px;
      right: 6px;
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--ui-accent);
      box-shadow: 0 0 0 2px var(--ui-bg);
    }
    .topbar {
      display: flex;
      align-items: center;
      gap: 8px;
      height: 56px;
      padding: 0 10px;
      border-bottom: 1px solid var(--ui-border);
    }
    .backdrop {
      position: fixed;
      inset: 0;
      z-index: 19;
      background: rgba(0, 0, 0, 0.55);
    }
    .shell.handset {
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: auto minmax(0, 1fr);
    }
    .shell.handset .content {
      padding: 16px;
    }
    .shell.handset .sidebar {
      position: fixed;
      inset: 0 auto 0 0;
      z-index: 20;
      width: min(280px, 85vw);
      transform: translateX(-100%);
      visibility: hidden;
      transition:
        transform 0.2s ease,
        visibility 0.2s;
    }
    .shell.handset .sidebar.open {
      transform: none;
      visibility: visible;
    }
    @media (prefers-reduced-motion: reduce) {
      .shell.handset .sidebar {
        transition: none;
      }
    }
  `,
  template: `
    <div class="shell" [class.handset]="handset()">
      @if (handset()) {
        <header class="topbar" data-testid="toolbar">
          <button
            class="ui-icon-btn"
            type="button"
            data-testid="menu-toggle"
            aria-controls="app-sidebar"
            [attr.aria-expanded]="drawerOpen()"
            [attr.aria-label]="menuLabel() | transloco: { count: pending.count() }"
            (click)="drawerOpen.set(!drawerOpen())"
          >
            <app-icon name="menu" />
            @if (pending.count() > 0) {
              <span class="dot" data-testid="menu-badge" aria-hidden="true"></span>
            }
          </button>
          <span class="brand">
            <span class="logo"><app-icon name="pulse" /></span>
            {{ 'app.title' | transloco }}
          </span>
        </header>
        @if (drawerOpen()) {
          <div class="backdrop" aria-hidden="true" (click)="drawerOpen.set(false)"></div>
        }
      }

      <aside id="app-sidebar" class="sidebar" data-testid="sidebar" [class.open]="drawerOpen()">
        <div class="sidebar-head">
          <span class="brand">
            <span class="logo"><app-icon name="pulse" /></span>
            {{ 'app.title' | transloco }}
          </span>
          @if (handset()) {
            <button
              class="ui-icon-btn"
              type="button"
              data-testid="menu-close"
              [attr.aria-label]="'shell.closeMenu' | transloco"
              (click)="drawerOpen.set(false)"
            >
              <app-icon name="close" />
            </button>
          }
        </div>

        <nav [attr.aria-label]="'shell.navigation' | transloco">
          <ul>
            @for (item of navItems(); track item.link) {
              <li>
                <a
                  class="nav-link"
                  data-testid="nav-link"
                  [routerLink]="item.link"
                  routerLinkActive="active"
                  ariaCurrentWhenActive="page"
                  (click)="onNavigate()"
                >
                  <app-icon [name]="item.icon" />
                  <span data-testid="nav-label">{{ item.label | transloco }}</span>
                  @if (item.pendingBadge && pending.count() > 0) {
                    <span
                      class="ui-badge"
                      role="img"
                      data-testid="requests-badge"
                      [attr.aria-label]="badgeLabel() | transloco: { count: pending.count() }"
                      >{{ pending.count() }}</span
                    >
                  }
                </a>
              </li>
            }
          </ul>
        </nav>

        <div class="sidebar-foot">
          <app-language-toggle class="lang" />

          <div class="user" #user>
            @if (userMenuOpen()) {
              <div
                id="user-menu"
                class="ui-menu user-menu"
                data-testid="user-menu-panel"
                [attr.aria-label]="'shell.userMenu' | transloco"
                role="group"
              >
                <a class="ui-menu__item" routerLink="/profile" (click)="onNavigate()">
                  <app-icon name="user" />
                  {{ 'nav.profile' | transloco }}
                </a>
                <a
                  class="ui-menu__item"
                  routerLink="/privacy"
                  data-testid="nav-privacy"
                  (click)="onNavigate()"
                >
                  <app-icon name="lock" />
                  {{ 'nav.privacy' | transloco }}
                </a>
                <button
                  class="ui-menu__item"
                  type="button"
                  data-testid="logout"
                  (click)="auth.logout()"
                >
                  <app-icon name="logout" />
                  {{ 'shell.logout' | transloco }}
                </button>
              </div>
            }
            <button
              #userToggle
              class="user-card"
              type="button"
              data-testid="user-menu"
              aria-controls="user-menu"
              [attr.aria-expanded]="userMenuOpen()"
              (click)="userMenuOpen.set(!userMenuOpen())"
            >
              <span class="avatar" aria-hidden="true">{{ initial() }}</span>
              <span class="who">
                <span class="who-name">{{ auth.user()?.username }}</span>
                <span class="who-role">{{ roleLabel() | transloco }}</span>
              </span>
              <app-icon name="chevrons" />
            </button>
          </div>
        </div>
      </aside>

      <main class="content"><router-outlet /></main>
    </div>
  `,
})
export class ShellComponent {
  protected readonly auth = inject(AuthService);
  protected readonly pending = inject(PendingRequestsService);

  private readonly userBox = viewChild.required<ElementRef<HTMLElement>>('user');
  private readonly userToggle = viewChild.required<ElementRef<HTMLButtonElement>>('userToggle');

  protected readonly handset = toSignal(
    inject(BreakpointObserver)
      .observe(Breakpoints.Handset)
      .pipe(map((state) => state.matches)),
    { initialValue: false },
  );

  /** Aperto su desktop, chiuso su mobile; si riallinea quando cambia il breakpoint. */
  protected readonly drawerOpen = linkedSignal(() => !this.handset());

  protected readonly userMenuOpen = signal(false);

  /** Etichetta del pulsante menu: segnala anche le richieste in attesa. */
  protected readonly menuLabel = computed(() => {
    const count = this.pending.count();
    if (count === 0) return 'shell.menu';
    return count === 1 ? 'shell.menuPendingOne' : 'shell.menuPending';
  });

  /** Etichetta accessibile del badge: singolare con una sola richiesta. */
  protected readonly badgeLabel = computed(() =>
    this.pending.count() === 1 ? 'nav.pendingBadgeOne' : 'nav.pendingBadge',
  );

  protected readonly navItems = computed(() => {
    const role = this.auth.role();
    return role ? NAV_ITEMS[role] : [];
  });

  protected readonly initial = computed(() => this.auth.user()?.username?.charAt(0) ?? '');

  protected readonly roleLabel = computed(() =>
    this.auth.role() === 'coach' ? 'auth.roleCoach' : 'auth.roleAthlete',
  );

  constructor() {
    // il conteggio serve solo al coach: si carica al login e si azzera negli altri casi
    effect(() => {
      const role = this.auth.role();
      untracked(() => (role === 'coach' ? this.pending.refresh() : this.pending.clear()));
    });
  }

  /** Dopo una navigazione si chiude il menu utente e, su mobile, il pannello laterale. */
  protected onNavigate(): void {
    this.userMenuOpen.set(false);
    if (this.handset()) this.drawerOpen.set(false);
  }

  protected onEscape(): void {
    if (this.userMenuOpen()) {
      this.userMenuOpen.set(false);
      this.userToggle().nativeElement.focus();
    } else if (this.handset() && this.drawerOpen()) {
      this.drawerOpen.set(false);
    }
  }

  /** Un clic fuori dal riquadro utente chiude il suo menu. */
  protected onDocumentClick(event: MouseEvent): void {
    if (this.userMenuOpen() && !this.userBox().nativeElement.contains(event.target as Node)) {
      this.userMenuOpen.set(false);
    }
  }
}
