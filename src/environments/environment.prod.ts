/**
 * Ambiente di produzione (sostituisce environment.ts in `ng build`): indirizzo pubblico del
 * backend, senza `/` finale. È il dominio personalizzato collegato al servizio Render
 * (Render → Settings → Custom Domains).
 */
export const environment = {
  apiBaseUrl: 'https://api.vo2maxxy.com',
};
