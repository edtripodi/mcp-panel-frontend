/** Persistencia del `lease_token` que devuelve POST /mount para poder
 *  renovarlo/liberarlo entre navegaciones sin volver a reclamarlo.
 *
 *  Namespace por service_slug — un dev puede tener leases activos sobre
 *  distintos backends al mismo tiempo. Se limpia al `release` exitoso y
 *  al 401 (via `clearAllLeaseTokens()` desde el interceptor de auth). */

const NS = "mcp-sandbox:lease:";

export function getLeaseToken(serviceSlug: string): string | null {
  try {
    return sessionStorage.getItem(NS + serviceSlug);
  } catch {
    return null;
  }
}

export function setLeaseToken(serviceSlug: string, token: string): void {
  try {
    sessionStorage.setItem(NS + serviceSlug, token);
  } catch {
    // Quota exhausted / storage disabled: seguir sin persistir; el usuario
    // pierde renew/release en próxima navegación pero no rompe la sesión.
  }
}

export function clearLeaseToken(serviceSlug: string): void {
  try {
    sessionStorage.removeItem(NS + serviceSlug);
  } catch {
    // ignore
  }
}

export function clearAllLeaseTokens(): void {
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const key = sessionStorage.key(i);
      if (key && key.startsWith(NS)) toRemove.push(key);
    }
    for (const k of toRemove) sessionStorage.removeItem(k);
  } catch {
    // ignore
  }
}
