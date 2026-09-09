import { AxiosError } from "axios";

// Mapea errores axios / Error genéricos / payloads JSON-RPC del MCP transport
// a un mensaje user-friendly en español. Decora con sugerencia accionable
// cuando el error es por permisos (`scope_not_accessible`).

export interface ApiError {
  /** Mensaje breve listo para mostrar al usuario. */
  message: string;
  /** Sugerencia accionable (opcional). Cuando aplica, se renderiza debajo. */
  hint?: string;
  /** Código original del backend (si vino estructurado). Útil para tests. */
  code?: string;
  /** HTTP status si fue un AxiosError con response. */
  status?: number;
}

interface ScopeNotAccessiblePayload {
  error: "scope_not_accessible";
  scope_type: string;
  scope_id: string;
  required_role: string;
}

function isScopeNotAccessible(data: unknown): data is ScopeNotAccessiblePayload {
  if (!data || typeof data !== "object") return false;
  const o = data as Record<string, unknown>;
  return (
    o.error === "scope_not_accessible" &&
    typeof o.scope_type === "string" &&
    typeof o.scope_id === "string" &&
    typeof o.required_role === "string"
  );
}

/** `hint` que manda el propio BE. Vale más que cualquier copy genérico
 *  nuestro: sabe **por qué** falló este recurso puntual. Ej. el 403 de
 *  `/pipeline/runs/{plan_id}` explica las tres vías de acceso
 *  ("author/assignee del ticket, read_full del backend, o admin"), que es
 *  bastante más accionable que "revisá tus capabilities". */
function payloadHint(o: Record<string, unknown>): string | undefined {
  return typeof o.hint === "string" && o.hint.trim() !== ""
    ? o.hint
    : undefined;
}

/** Codes que son sinónimos pelados del status HTTP: no agregan nada a lo que
 *  ya dice el status, y mostrarlos crudos deja al usuario leyendo "forbidden".
 *
 *  Deliberadamente **corto**. Los codes de dominio (`run_not_found`,
 *  `executor_disabled`, `pipeline_unavailable`…) NO van acá: ésos sí llevan
 *  información que se perdería al traducirlos a un mensaje genérico. */
const BARE_HTTP_CODES: Record<string, string> = {
  forbidden: "No tenés permiso para ver esto.",
  unauthorized: "Sesión expirada o inválida.",
  not_found: "El recurso no existe o ya no está disponible.",
};

export function extractApiError(err: unknown): ApiError {
  if (err instanceof AxiosError) {
    const status = err.response?.status;
    const data = err.response?.data;

    if (isScopeNotAccessible(data)) {
      return {
        message: `Sin acceso a ${data.scope_type}:${data.scope_id} — falta la capability "${data.required_role}".`,
        hint: "Pedile a un admin que te dé el grant correspondiente sobre ese scope.",
        code: data.error,
        status,
      };
    }

    if (data && typeof data === "object") {
      const o = data as Record<string, unknown>;
      // `{error: "ref_not_in_remote", detail: "…"}` — 400 del mount-server v2
      // en `POST /services/{slug}/build` cuando el SHA no está en `origin`.
      // El detail del BE es bueno pero al pasarlo por la rama genérica queda
      // como "ref_not_in_remote: <detail>", con el prefijo de código
      // ruideando el mensaje principal. Lo movemos a `hint` para que el
      // mensaje quede legible y el detail siga visible debajo. El modal usa
      // el `code` para decidir mostrar la CTA "Volver al modo latest".
      if (o.error === "ref_not_in_remote") {
        const detail = typeof o.detail === "string" ? o.detail : undefined;
        return {
          message: "El commit no está en el remoto — el build lo rechazó.",
          hint: detail ?? payloadHint(o),
          code: "ref_not_in_remote",
          status,
        };
      }
      // ---- Contratos v2 mount-server (directive #2436) ---------------
      // Estos tres codes distinguen situaciones que antes venían todas como
      // `worktree_not_found` (o 500 pelado). Mismo tratamiento que
      // `ref_not_in_remote`: mensaje user-friendly, detail del BE como
      // hint, y `code` preservado para que el caller pueda ramificar UI.
      if (o.error === "ref_not_found") {
        const detail = typeof o.detail === "string" ? o.detail : undefined;
        return {
          message: "La rama no existe en el repo.",
          hint: detail ?? payloadHint(o),
          code: "ref_not_found",
          status,
        };
      }
      if (o.error === "invalid_ref") {
        const detail = typeof o.detail === "string" ? o.detail : undefined;
        return {
          message: "Nombre de rama inválido.",
          hint: detail ?? payloadHint(o),
          code: "invalid_ref",
          status,
        };
      }
      if (o.error === "commit_not_found") {
        const detail = typeof o.detail === "string" ? o.detail : undefined;
        return {
          message: "El commit no está en el repo del server.",
          hint: detail ?? payloadHint(o),
          code: "commit_not_found",
          status,
        };
      }
      // ---- Contratos exec BE (sprint 128, plan #2528) ----------------
      // La denylist dura del MCP + hook rechaza comandos vetados (`shell`,
      // `migrate`, `flush`, …) con `command_denied`. Regex-fail en el
      // command y en cada arg devuelve `invalid_command` / `invalid_arg`.
      // Los tres los mostramos con detail si vino (nombre concreto).
      if (o.error === "command_denied") {
        return {
          message: "Comando bloqueado por política del servidor.",
          hint: payloadHint(o) ?? "Los comandos permitidos son los que están en la allowlist del hook de .1.",
          code: "command_denied",
          status,
        };
      }
      if (o.error === "invalid_command") {
        const detail = typeof o.detail === "string" ? o.detail : undefined;
        return {
          message: detail
            ? `Nombre de comando inválido: ${detail}`
            : "Nombre de comando inválido.",
          hint: payloadHint(o) ?? "Sólo letras, dígitos, guiones y guion-bajo — máximo 64 caracteres.",
          code: "invalid_command",
          status,
        };
      }
      if (o.error === "invalid_arg") {
        const detail = typeof o.detail === "string" ? o.detail : undefined;
        return {
          message: detail
            ? `Argumento rechazado: ${detail}`
            : "Argumento rechazado.",
          hint: payloadHint(o) ?? "Sin metachars de shell (`| & ; > <`). Máximo 128 caracteres por argumento.",
          code: "invalid_arg",
          status,
        };
      }
      // 502 `request_failed` en POST /exec cuando el hook de .1 todavía no
      // implementó `/be/exec` (contrato propuesto en el MCP). La orden queda
      // registrada como `request_failed` en `/services/commands` — el user
      // debe saber que no se ejecutó nada.
      if (
        status === 502 &&
        o.error === "request_failed"
      ) {
        return {
          message: "exec aún no habilitado en el host.",
          hint: "La orden quedó registrada en Comandos pero no se ejecutó. Contactá a Giuliano para habilitar `/be/exec` en el hook de .1.",
          code: "request_failed",
          status,
        };
      }
      // `{error: "missing_capability", capability: "read_plans"}` — el BE lo
      // usa cuando el caller no tiene la cap requerida sobre el scope del
      // recurso. Traducimos a algo accionable en vez de `missing_capability`
      // pelado.
      if (o.error === "missing_capability" && typeof o.capability === "string") {
        return {
          message: `Sin permiso — falta la capability "${o.capability}".`,
          // El hint del BE gana si vino: es específico del recurso.
          hint: payloadHint(o)
            ?? "Pedile a un admin que revise tus grants sobre el scope del recurso, o consultá al dueño del team_role que lo staffea.",
          code: "missing_capability",
          status,
        };
      }
      // Convención frecuente: { error: "code", detail: "msg" }, con `hint`
      // opcional. El `hint` se propaga SIEMPRE — antes se descartaba, y como
      // esta rama devuelve antes que el fallback por status, un 403 con hint
      // terminaba mostrando "forbidden" pelado y sin ninguna explicación.
      if (typeof o.error === "string") {
        const detail = typeof o.detail === "string" ? o.detail : null;
        const bare = BARE_HTTP_CODES[o.error];
        return {
          message: detail
            ? `${o.error}: ${detail}`
            : bare ?? o.error,
          hint: payloadHint(o),
          code: o.error,
          status,
        };
      }
      // DRF style: { detail: "..." }.
      if (typeof o.detail === "string") {
        return { message: o.detail, hint: payloadHint(o), status };
      }
    }

    // Fallback por status HTTP.
    if (status === 401) {
      return {
        message: "Sesión expirada o inválida.",
        hint: "Reiniciá sesión.",
        status,
      };
    }
    if (status === 403) {
      return {
        message: "No tenés permiso para esta acción.",
        hint: "Pedile a un admin que revise tus capabilities.",
        status,
      };
    }
    if (status === 404) {
      return {
        message: "El recurso no existe o ya no está disponible.",
        status,
      };
    }
    if (status === 409) {
      return {
        message: "Conflicto: el recurso fue modificado o el estado no permite la operación.",
        status,
      };
    }
    if (status && status >= 500) {
      return {
        message: `Error del servidor (${status}).`,
        hint: "Probá de nuevo en un rato; si persiste, avisá al equipo de backend.",
        status,
      };
    }
    return {
      message: err.message || `Error HTTP ${status ?? "?"}`,
      status,
    };
  }
  if (err instanceof Error) {
    return { message: err.message };
  }
  return { message: String(err) };
}
