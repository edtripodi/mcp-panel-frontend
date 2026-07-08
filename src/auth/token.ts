// Lector del access token para el resto del panel (interceptor axios, WS del
// chat, SSE del sandbox). El submódulo serviceAuth persiste tokens como un
// blob JSON `authTokens = { access_token, exp, ... }` en localStorage — este
// helper es la única indirección entre ese contrato y los consumidores del
// panel. Si el submódulo cambia el nombre de la key o el shape, tocás acá.
export function getAccessToken(): string | null {
  try {
    const raw = localStorage.getItem("authTokens");
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { access_token?: string } | null;
    return parsed?.access_token ?? null;
  } catch {
    return null;
  }
}
