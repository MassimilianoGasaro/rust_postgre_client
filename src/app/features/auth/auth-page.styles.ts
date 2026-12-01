/**
 * Stili condivisi dal contenuto delle pagine di accesso (dentro `app-auth-layout`).
 * Campi, bottoni e avvisi usano le classi globali `.ui-*` (src/styles/_ui.scss).
 */
export const AUTH_PAGE_STYLES = `
  :host { display: block; }
  form, .stack { display: flex; flex-direction: column; gap: 14px; }
  .intro { margin: 0 0 16px; font-size: 13.5px; line-height: 1.5; color: var(--ui-text-muted); }
  .ui-alert { margin-bottom: 16px; }
  .forgot { align-self: flex-end; margin-top: -4px; font-size: 12.5px; }
  .ui-btn { margin-top: 4px; }
  .foot { margin: 18px 0 0; text-align: center; font-size: 13px; color: var(--ui-text-muted); }
  .foot .ui-link { color: var(--ui-text-strong); font-weight: 500; }
`;
