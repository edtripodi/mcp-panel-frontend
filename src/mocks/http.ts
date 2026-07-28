// Primitivas del transporte mock: el shape de request que ven los handlers,
// los helpers para leer query params tipados y la fábrica de errores HTTP.
//
// Los errores se construyen como payloads que `extractApiError` ya sabe
// traducir (`{error, detail}` / `{error: "missing_capability", capability}`),
// así que un 404 del mock se ve en la UI exactamente igual que uno del
// backend real.

export type HttpMethod = "get" | "post" | "put" | "patch" | "delete";

/** Request normalizado que recibe cada handler. */
export interface MockRequest {
  method: HttpMethod;
  /** Path sin query string, ej. `/api/management/plans/12/events`. */
  path: string;
  /** Segmentos capturados por el patrón de la ruta (`:id` → `params.id`). */
  params: Record<string, string>;
  /** Query params ya parseados. Repetidos quedan como el último valor; usar
   *  `queryAll` para el array completo. */
  query: Record<string, string>;
  queryAll: Record<string, string[]>;
  /** Body ya deserializado (objeto vacío en GET/DELETE sin body). */
  body: Record<string, unknown>;
}

/** Lo que devuelve un handler. Si devuelve un valor pelado se asume 200. */
export interface MockResponse {
  status: number;
  data: unknown;
}

export type MockHandler = (
  req: MockRequest,
) => unknown | Promise<unknown>;

/** Error HTTP del mock. El adapter lo convierte en `AxiosError` con
 *  `response.status` + `response.data` para que el flujo de errores de la UI
 *  (interceptor 401, `ApiErrorMessage`) funcione sin cambios. */
export class MockHttpError extends Error {
  readonly status: number;
  readonly data: unknown;

  constructor(status: number, data: unknown) {
    super(typeof data === "string" ? data : `HTTP ${status}`);
    this.name = "MockHttpError";
    this.status = status;
    this.data = data;
  }
}

export function httpError(
  status: number,
  code: string,
  detail?: string,
): MockHttpError {
  return new MockHttpError(
    status,
    detail ? { error: code, detail } : { error: code },
  );
}

export const notFound = (detail = "El recurso no existe."): MockHttpError =>
  httpError(404, "not_found", detail);

export const badRequest = (code: string, detail?: string): MockHttpError =>
  httpError(400, code, detail);

export const conflict = (code: string, detail?: string): MockHttpError =>
  httpError(409, code, detail);

/** Respuesta con status explícito (202 de los endpoints async, 201 de altas). */
export function withStatus(status: number, data: unknown): MockResponse {
  return { status, data };
}

export function isMockResponse(value: unknown): value is MockResponse {
  return (
    !!value &&
    typeof value === "object" &&
    "status" in value &&
    "data" in value &&
    typeof (value as MockResponse).status === "number"
  );
}

// ---- Lectura de query params --------------------------------------------

export function qStr(req: MockRequest, key: string): string | undefined {
  const v = req.query[key];
  return v === undefined || v === "" ? undefined : v;
}

export function qNum(req: MockRequest, key: string): number | undefined {
  const v = qStr(req, key);
  if (v === undefined) return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

export function qBool(req: MockRequest, key: string): boolean | undefined {
  const v = qStr(req, key);
  if (v === undefined) return undefined;
  return v === "true" || v === "1";
}

/** Lista de un query param que puede venir repetido (`?kind=a&kind=b`) o
 *  como CSV (`?kind=a,b`). El backend acepta ambas formas según el endpoint. */
export function qList(req: MockRequest, key: string): string[] {
  const all = req.queryAll[key] ?? [];
  const out: string[] = [];
  for (const raw of all) {
    for (const piece of raw.split(",")) {
      const t = piece.trim();
      if (t) out.push(t);
    }
  }
  return out;
}

// ---- Lectura de body -----------------------------------------------------

export function bStr(req: MockRequest, key: string): string | undefined {
  const v = req.body[key];
  return typeof v === "string" && v !== "" ? v : undefined;
}

export function bNum(req: MockRequest, key: string): number | undefined {
  const v = req.body[key];
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v !== "") {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

export function bBool(req: MockRequest, key: string): boolean | undefined {
  const v = req.body[key];
  return typeof v === "boolean" ? v : undefined;
}

/** Campo requerido del body — 400 con el código que usa el BE real. */
export function requireStr(req: MockRequest, key: string): string {
  const v = bStr(req, key);
  if (v === undefined) {
    throw badRequest("missing_field", `Falta el campo requerido "${key}".`);
  }
  return v;
}
