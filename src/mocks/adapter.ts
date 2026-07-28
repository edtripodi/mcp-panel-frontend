// Adapter axios del modo mock.
//
// Sustituye el transporte XHR de la instancia `mcp`: ninguna request sale a la
// red. Axios sigue corriendo su pipeline normal (interceptors de request y de
// response, `transformRequest`, cancelación), sólo que en vez de abrir un
// socket resuelve contra el router en memoria.
//
// Por qué a nivel de adapter y no reescribiendo los call sites: el panel tiene
// ~250 llamadas repartidas en ~150 archivos, todas contra la misma instancia.
// Interceptar el transporte deja intactos los `useQuery`/`useMutation`, sus
// keys, sus reintentos y el manejo de errores.

import { AxiosError, AxiosHeaders } from "axios";
import type {
  AxiosAdapter,
  AxiosResponse,
  InternalAxiosRequestConfig,
} from "axios";
import { MockHttpError, isMockResponse, type HttpMethod, type MockRequest } from "./http";
import { matchRoute } from "./router";

/** Latencia simulada. Suficiente para que se vean los skeletons y spinners
 *  sin volver la navegación lenta. */
const LATENCY_MIN_MS = 60;
const LATENCY_MAX_MS = 180;

function latency(): number {
  return LATENCY_MIN_MS + Math.random() * (LATENCY_MAX_MS - LATENCY_MIN_MS);
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

// ---- Normalización del request ------------------------------------------

function splitUrl(rawUrl: string): { path: string; search: string } {
  const qIdx = rawUrl.indexOf("?");
  if (qIdx === -1) return { path: rawUrl, search: "" };
  return { path: rawUrl.slice(0, qIdx), search: rawUrl.slice(qIdx + 1) };
}

/** Junta los params que vienen embebidos en la URL con los del objeto
 *  `config.params`. Con un adapter custom axios NO serializa `params`, así que
 *  hay que leer las dos fuentes. */
function collectQuery(
  search: string,
  params: unknown,
): { query: Record<string, string>; queryAll: Record<string, string[]> } {
  const queryAll: Record<string, string[]> = {};

  const push = (key: string, value: unknown): void => {
    if (value === undefined || value === null || value === "") return;
    const str = String(value);
    (queryAll[key] ??= []).push(str);
  };

  for (const [k, v] of new URLSearchParams(search).entries()) push(k, v);

  if (params && typeof params === "object") {
    for (const [k, v] of Object.entries(params as Record<string, unknown>)) {
      if (Array.isArray(v)) for (const item of v) push(k, item);
      else push(k, v);
    }
  }

  const query: Record<string, string> = {};
  for (const [k, list] of Object.entries(queryAll)) query[k] = list[list.length - 1];
  return { query, queryAll };
}

function parseBody(data: unknown): Record<string, unknown> {
  if (data === undefined || data === null || data === "") return {};
  if (typeof data === "string") {
    try {
      const parsed = JSON.parse(data) as unknown;
      return parsed && typeof parsed === "object"
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
  if (typeof data === "object") return data as Record<string, unknown>;
  return {};
}

// ---- Adapter -------------------------------------------------------------

function buildResponse(
  config: InternalAxiosRequestConfig,
  status: number,
  data: unknown,
): AxiosResponse {
  return {
    data,
    status,
    statusText: status === 204 ? "No Content" : "OK",
    headers: new AxiosHeaders({ "content-type": "application/json" }),
    config,
    request: { mock: true },
  };
}

function buildError(
  config: InternalAxiosRequestConfig,
  status: number,
  data: unknown,
): AxiosError {
  const response = buildResponse(config, status, data);
  response.statusText = `Mock ${status}`;
  const err = new AxiosError(
    `Request failed with status code ${status}`,
    status >= 500 ? AxiosError.ERR_BAD_RESPONSE : AxiosError.ERR_BAD_REQUEST,
    config,
    response.request,
    response,
  );
  return err;
}

export const mockAdapter: AxiosAdapter = async (config) => {
  const method = (config.method ?? "get").toLowerCase() as HttpMethod;
  const { path, search } = splitUrl(config.url ?? "");
  const { query, queryAll } = collectQuery(search, config.params);

  await sleep(latency());

  const match = matchRoute(method, path);
  if (!match) {
    // Ruta no cubierta por el mock. Se avisa fuerte en consola (con el método
    // y el path exactos, listos para pegar en una ruta nueva) y se responde
    // 404 estructurado en vez de colgar la promesa.
    console.warn(
      `[mock-api] sin handler para ${method.toUpperCase()} ${path} — ` +
        `agregalo en src/mocks/handlers/`,
    );
    throw buildError(config, 404, {
      error: "mock_route_not_found",
      detail: `El modo mock no implementa ${method.toUpperCase()} ${path}.`,
    });
  }

  const req: MockRequest = {
    method,
    path,
    params: match.params,
    query,
    queryAll,
    body: parseBody(config.data),
  };

  try {
    const result = await match.handler(req);
    if (isMockResponse(result)) {
      return buildResponse(config, result.status, result.data);
    }
    return buildResponse(config, 200, result ?? null);
  } catch (err) {
    if (err instanceof MockHttpError) {
      throw buildError(config, err.status, err.data);
    }
    // Un bug en un handler no debe verse como un error de red silencioso.
    console.error(`[mock-api] handler falló en ${method.toUpperCase()} ${path}`, err);
    throw buildError(config, 500, {
      error: "mock_handler_error",
      detail: err instanceof Error ? err.message : String(err),
    });
  }
};
