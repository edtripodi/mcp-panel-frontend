// Punto de entrada de los WebSocket mock.
//
// Los clientes (`logsWsClient`, `chatWsClient`) llaman a `openMockWebSocket`
// en vez de `new WebSocket(url)`. El ruteo es por sufijo de la URL, igual que
// lo haría el nginx del mundo real: `/ws/chat` al supervisor del chat y `/ws`
// al bus de eventos.

import { chatBusServer } from "./chatBus";
import { logsBusServer } from "./logsBus";
import { createMockSocket } from "./mockSocket";

export function openMockWebSocket(url: string): WebSocket {
  // El path se compara sin query string ni barra final.
  const path = url.split("?")[0].replace(/\/$/, "");

  if (path.endsWith("/ws/chat")) {
    return createMockSocket(url, chatBusServer);
  }
  if (path.endsWith("/ws")) {
    return createMockSocket(url, logsBusServer);
  }

  // Cualquier otro path no está servido en modo local. Se devuelve un socket
  // que abre y cierra enseguida: los clientes ya saben degradar.
  console.warn(`[mock-ws] sin servidor para ${url} — se cierra la conexión`);
  return createMockSocket(url, {
    onOpen: (ctx) => ctx.close(4404, "ruta WS no implementada en modo local"),
    onFrame: () => undefined,
  });
}

export { createMockSocket } from "./mockSocket";
export type { MockSocketContext, MockSocketServer } from "./mockSocket";
