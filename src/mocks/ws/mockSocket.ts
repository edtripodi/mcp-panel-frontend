// WebSocket falso, compatible con la interfaz que usan los clientes del panel.
//
// Los dos clientes WS (`logsWsClient`, `chatWsClient`) sólo usan
// `addEventListener`, `send`, `close` y `readyState`, así que este objeto los
// satisface sin necesidad de un servidor real. Cada "servidor" mock es una
// función que recibe los frames del cliente y empuja los suyos.
//
// El handshake se respeta tal cual el contrato real (auth como PRIMER frame),
// así que si mañana vuelve un backend de verdad, los clientes no cambian.

export interface MockSocketServer {
  /** Se llama una vez, cuando el socket "abre". */
  onOpen?(ctx: MockSocketContext): void;
  /** Frame recibido del cliente, ya deserializado. */
  onFrame(frame: Record<string, unknown>, ctx: MockSocketContext): void;
  /** El cliente cerró la conexión. Para limpiar timers. */
  onClose?(ctx: MockSocketContext): void;
}

export interface MockSocketContext {
  /** Empuja un frame al cliente. */
  send(frame: unknown): void;
  /** Cierra desde el lado del "servidor" con code/reason. */
  close(code: number, reason?: string): void;
  /** Timers registrados acá se limpian solos al cerrar. */
  interval(fn: () => void, ms: number): void;
  timeout(fn: () => void, ms: number): void;
  /** Estado libre del servidor mock (topics suscritos, etc.). */
  state: Record<string, unknown>;
}

type Listener = (ev: Event) => void;

const OPEN_DELAY_MS = 120;

/** WebSocket mock. Implementa lo que consumen los clientes del panel; no
 *  pretende ser una implementación completa del estándar. */
export class MockWebSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;

  readonly url: string;
  readyState: number = MockWebSocket.CONNECTING;

  private listeners = new Map<string, Set<Listener>>();
  private timers: Array<ReturnType<typeof setTimeout>> = [];
  private intervals: Array<ReturnType<typeof setInterval>> = [];
  private server: MockSocketServer;
  private ctx: MockSocketContext;

  constructor(url: string, server: MockSocketServer) {
    this.url = url;
    this.server = server;

    this.ctx = {
      send: (frame) => this.pushToClient(frame),
      close: (code, reason) => this.serverClose(code, reason),
      interval: (fn, ms) => {
        this.intervals.push(setInterval(fn, ms));
      },
      timeout: (fn, ms) => {
        this.timers.push(setTimeout(fn, ms));
      },
      state: {},
    };

    // El open es asíncrono, igual que un socket real: los clientes registran
    // sus listeners justo después de construir.
    this.timers.push(
      setTimeout(() => {
        if (this.readyState !== MockWebSocket.CONNECTING) return;
        this.readyState = MockWebSocket.OPEN;
        this.emit("open", new Event("open"));
        this.server.onOpen?.(this.ctx);
      }, OPEN_DELAY_MS),
    );
  }

  addEventListener(type: string, listener: Listener): void {
    (this.listeners.get(type) ?? this.listeners.set(type, new Set()).get(type)!).add(listener);
  }

  removeEventListener(type: string, listener: Listener): void {
    this.listeners.get(type)?.delete(listener);
  }

  send(raw: string): void {
    if (this.readyState !== MockWebSocket.OPEN) return;
    let frame: unknown;
    try {
      frame = JSON.parse(raw);
    } catch {
      this.serverClose(4400, "frame no-JSON");
      return;
    }
    if (!frame || typeof frame !== "object") {
      this.serverClose(4400, "frame inválido");
      return;
    }
    this.server.onFrame(frame as Record<string, unknown>, this.ctx);
  }

  close(code = 1000, reason = ""): void {
    if (this.readyState === MockWebSocket.CLOSED) return;
    this.readyState = MockWebSocket.CLOSED;
    this.server.onClose?.(this.ctx);
    this.clearTimers();
    this.emit("close", makeCloseEvent(code, reason));
  }

  // ---- Interno -----------------------------------------------------------

  private pushToClient(frame: unknown): void {
    if (this.readyState !== MockWebSocket.OPEN) return;
    const ev = new MessageEvent("message", { data: JSON.stringify(frame) });
    this.emit("message", ev);
  }

  private serverClose(code: number, reason = ""): void {
    if (this.readyState === MockWebSocket.CLOSED) return;
    this.readyState = MockWebSocket.CLOSED;
    this.server.onClose?.(this.ctx);
    this.clearTimers();
    this.emit("close", makeCloseEvent(code, reason));
  }

  private clearTimers(): void {
    for (const t of this.timers) clearTimeout(t);
    for (const i of this.intervals) clearInterval(i);
    this.timers = [];
    this.intervals = [];
  }

  private emit(type: string, ev: Event): void {
    for (const l of this.listeners.get(type) ?? []) l(ev);
  }
}

/** `CloseEvent` no está disponible en todos los runtimes de test; se degrada a
 *  un `Event` con los campos que los clientes leen. */
function makeCloseEvent(code: number, reason: string): Event {
  if (typeof CloseEvent === "function") {
    return new CloseEvent("close", { code, reason, wasClean: code === 1000 });
  }
  const ev = new Event("close") as Event & { code: number; reason: string };
  ev.code = code;
  ev.reason = reason;
  return ev;
}

/** Fábrica tipada como `WebSocket` para que los clientes no cambien su firma.
 *  El cast es deliberado: `MockWebSocket` implementa el subconjunto que el
 *  panel usa, no la interfaz entera del DOM. */
export function createMockSocket(url: string, server: MockSocketServer): WebSocket {
  return new MockWebSocket(url, server) as unknown as WebSocket;
}
