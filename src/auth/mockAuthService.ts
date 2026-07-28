// Reemplazo local de `createAuthService` del submódulo serviceAuth.
//
// El submódulo exponía ~60 métodos contra el auth server de Boxito. El panel
// sólo consumía 8 (todos desde `/profile`), así que acá está exactamente esa
// superficie resuelta contra datos en memoria. Cualquier método que se agregue
// después tiene que sumarse acá a mano — es intencional: la idea es que la
// superficie de auth quede chica y visible, no que se vuelva a arrastrar un
// cliente entero.
//
// Todas las respuestas son `Promise` con una latencia simulada chica, para que
// los estados `isLoading` de TanStack Query se sigan viendo en la UI.

import { MOCK_SESSION_USER } from "./session";
import type { PatchPerfilBody, PerfilUsuario } from "./perfilTypes";

const LATENCY_MS = 120;

function resolve<T>(value: T): Promise<T> {
  return new Promise((r) => setTimeout(() => r(value), LATENCY_MS));
}

function iso(offsetMs: number): string {
  return new Date(Date.now() + offsetMs).toISOString();
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

// ---- Estado mutable en memoria ------------------------------------------

const perfil: PerfilUsuario = {
  id: MOCK_SESSION_USER.id,
  username: MOCK_SESSION_USER.username,
  first_name: "Dev",
  last_name: "Local",
  email_masked: "d••••••••l@example.test",
  phone_masked: "+54 9 11 ••••-••32",
  has_email: true,
  has_phone: true,
};

interface MockSessionRow {
  id: number;
  issued_at: string;
  last_used_at: string;
  expires_at: string;
  is_revoked: boolean;
  is_current_session: boolean;
  is_current_fsid: boolean;
  valid_now: boolean;
  fs: {
    fsid: string;
    session_assurance: string;
    security_level: number;
    hard_expires_at: string;
  };
  security: {
    session_label: string;
    session_source: string;
    effective_level: number;
  };
  device: {
    id: number;
    plataforma: string;
    friendly_name: string;
    estado: string;
    ultimo_uso: string;
  };
}

const CURRENT_FSID = "fs_local_0001";
const CURRENT_DSID = 501;

let sessions: MockSessionRow[] = [
  {
    id: 9001,
    issued_at: iso(-2 * HOUR),
    last_used_at: iso(-3 * 60_000),
    expires_at: iso(6 * HOUR),
    is_revoked: false,
    is_current_session: true,
    is_current_fsid: true,
    valid_now: true,
    fs: {
      fsid: CURRENT_FSID,
      session_assurance: "high",
      security_level: 3,
      hard_expires_at: iso(6 * HOUR),
    },
    security: {
      session_label: "Sesión reforzada",
      session_source: "password + 2FA",
      effective_level: 3,
    },
    device: {
      id: CURRENT_DSID,
      plataforma: "web",
      friendly_name: "Chrome · localhost",
      estado: "trusted",
      ultimo_uso: iso(-3 * 60_000),
    },
  },
  {
    id: 9002,
    issued_at: iso(-3 * DAY),
    last_used_at: iso(-19 * HOUR),
    expires_at: iso(4 * DAY),
    is_revoked: false,
    is_current_session: false,
    is_current_fsid: false,
    valid_now: true,
    fs: {
      fsid: "fs_local_0002",
      session_assurance: "medium",
      security_level: 2,
      hard_expires_at: iso(4 * DAY),
    },
    security: {
      session_label: "Sesión estándar",
      session_source: "password",
      effective_level: 2,
    },
    device: {
      id: 502,
      plataforma: "android",
      friendly_name: "Pixel 8 · app",
      estado: "known",
      ultimo_uso: iso(-19 * HOUR),
    },
  },
  {
    id: 9003,
    issued_at: iso(-11 * DAY),
    last_used_at: iso(-9 * DAY),
    expires_at: iso(-2 * DAY),
    is_revoked: false,
    is_current_session: false,
    is_current_fsid: false,
    valid_now: false,
    fs: {
      fsid: "fs_local_0003",
      session_assurance: "low",
      security_level: 1,
      hard_expires_at: iso(-2 * DAY),
    },
    security: {
      session_label: "Sesión básica",
      session_source: "password",
      effective_level: 1,
    },
    device: {
      id: 503,
      plataforma: "web",
      friendly_name: "Firefox · notebook",
      estado: "known",
      ultimo_uso: iso(-9 * DAY),
    },
  },
];

/** Tickets de step-up vivos. El código válido es siempre el mismo en local —
 *  ver `MOCK_STEPUP_CODE`. */
const stepupTickets = new Map<string, { destination: string }>();

/** Código que acepta el flujo de verificación de contacto en modo mock. */
export const MOCK_STEPUP_CODE = "123456";

let ticketSeq = 0;

// ---- Servicio ------------------------------------------------------------

export interface MockAuthService {
  getPerfilUsuario(): Promise<unknown>;
  patchActualizarPerfilUsuario(body: PatchPerfilBody): Promise<unknown>;
  getInformacionSesion(): Promise<unknown>;
  getListarSesionesDelUsuario(): Promise<unknown>;
  postRevocarDispositivoSesion(id: string): Promise<unknown>;
  patchCambiarPassword(body: { password: string }): Promise<unknown>;
  postEnviarCodigoStepup(body: {
    channel: string;
    destination: string;
    replace?: boolean;
  }): Promise<unknown>;
  postConfigurar2FA(body: {
    ticket_id: string;
    code: string;
  }): Promise<unknown>;
}

export function createMockAuthService(): MockAuthService {
  return {
    getPerfilUsuario: () => resolve({ ...perfil }),

    patchActualizarPerfilUsuario: (body) => {
      if (body.first_name !== undefined) perfil.first_name = body.first_name;
      if (body.last_name !== undefined) perfil.last_name = body.last_name;
      return resolve({ ...perfil });
    },

    getInformacionSesion: () =>
      resolve({
        security: {
          user_level: 3,
          session_level: 3,
          effective_level: 3,
          session_label: "Sesión reforzada",
          session_source: "mock local",
          issued_at: iso(-2 * HOUR),
        },
        device: {
          friendly_name: "Chrome · localhost",
          plataforma: "web",
          estado: "trusted",
          ultimo_uso: iso(-3 * 60_000),
        },
        fs: {
          fsid: CURRENT_FSID,
          hard_expires_at: iso(6 * HOUR),
          last_seen: iso(-60_000),
          session_assurance: "high",
        },
      }),

    getListarSesionesDelUsuario: () =>
      resolve({
        count: sessions.filter((s) => !s.is_revoked).length,
        current_fsid: CURRENT_FSID,
        current_dsid: CURRENT_DSID,
        sessions: sessions.map((s) => ({ ...s })),
      }),

    postRevocarDispositivoSesion: (id) => {
      const numId = Number(id);
      sessions = sessions.map((s) =>
        s.id === numId ? { ...s, is_revoked: true, valid_now: false } : s,
      );
      return resolve({ revoked: true, id: numId });
    },

    patchCambiarPassword: () => resolve({ ok: true, changed: true }),

    postEnviarCodigoStepup: (body) => {
      ticketSeq += 1;
      const ticketId = `stepup_local_${ticketSeq}`;
      stepupTickets.set(ticketId, { destination: body.destination });
      return resolve({
        ticket_id: ticketId,
        challenge: { sent_to: body.destination },
      });
    },

    postConfigurar2FA: (body) => {
      const ticket = stepupTickets.get(body.ticket_id);
      if (!ticket) {
        return Promise.reject(
          new Error("El ticket de verificación no existe o ya venció."),
        );
      }
      if (body.code.trim() !== MOCK_STEPUP_CODE) {
        return Promise.reject(
          new Error(
            `Código inválido. En modo local el código es ${MOCK_STEPUP_CODE}.`,
          ),
        );
      }
      stepupTickets.delete(body.ticket_id);
      const dest = ticket.destination;
      if (dest.includes("@")) {
        perfil.has_email = true;
        perfil.email_masked = maskEmail(dest);
      } else {
        perfil.has_phone = true;
        perfil.phone_masked = maskPhone(dest);
      }
      return resolve({ need_refresh_token: false });
    },
  };
}

function maskEmail(value: string): string {
  const [user, domain] = value.split("@");
  if (!domain) return value;
  const head = user.slice(0, 1);
  const tail = user.slice(-1);
  return `${head}${"•".repeat(Math.max(user.length - 2, 1))}${tail}@${domain}`;
}

function maskPhone(value: string): string {
  const tail = value.slice(-2);
  return `${value.slice(0, Math.max(value.length - 6, 0))}••••-••${tail}`;
}
