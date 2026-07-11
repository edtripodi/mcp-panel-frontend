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
      // `{error: "missing_capability", capability: "read_plans"}` — el BE lo
      // usa cuando el caller no tiene la cap requerida sobre el scope del
      // recurso. Traducimos a algo accionable en vez de `missing_capability`
      // pelado.
      if (o.error === "missing_capability" && typeof o.capability === "string") {
        return {
          message: `Sin permiso — falta la capability "${o.capability}".`,
          hint: "Pedile a un admin que revise tus grants sobre el scope del recurso, o consultá al dueño del team_role que lo staffea.",
          code: "missing_capability",
          status,
        };
      }
      // Convención frecuente: { error: "code", detail: "msg" }.
      if (typeof o.error === "string") {
        const detail = typeof o.detail === "string" ? o.detail : null;
        return {
          message: detail ? `${o.error}: ${detail}` : o.error,
          code: o.error,
          status,
        };
      }
      // DRF style: { detail: "..." }.
      if (typeof o.detail === "string") {
        return { message: o.detail, status };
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
