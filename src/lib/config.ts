// Endpoints del panel.
//
// El panel corre 100% local: no hay backend, ni servidor de auth, ni bus de
// eventos publicado. Estas constantes se mantienen porque los clientes las
// siguen consumiendo, pero su valor sólo sirve como identificador —
// `managementClient` resuelve contra el adapter mock y los dos clientes WS
// abren sockets mock (ver `src/mocks/`).
//
// Si vuelve un backend real, este archivo es el único lugar donde hay que
// apuntar las URLs, y `managementClient.ts` el único donde sacar el adapter.

/** Base del management API. Vacío = mismo origin. */
export const MCP_API_BASE = "";

/** URL nominal del WS del chat IA. En local la sirve el supervisor mock. */
export const CHAT_WS_URL: string = (() => {
  if (typeof window === "undefined") return "";
  const proto = window.location.protocol === "https:" ? "wss" : "ws";
  return `${proto}://${window.location.host}/ws/chat`;
})();

/** URL nominal del bus de eventos (live tail de logs). En local la sirve el
 *  bus mock, que emite líneas del mismo universo que el histórico REST. */
export const MCP_WS_URL: string = (() => {
  if (typeof window === "undefined") return "";
  const proto = window.location.protocol === "https:" ? "wss" : "ws";
  return `${proto}://${window.location.host}/ws`;
})();
