import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { getAccessToken } from "../../../auth/token";
import { MCP_API_BASE } from "../../../lib/config";
import { openMockMountsSse } from "../../../mocks/sse/mountsStream";
import type {
  MountBulkRow, MountsBulkResponse,
} from "../../../api/types";

/** Estado observable del stream SSE del /sandbox. El caller lo puede usar
 *  para mostrar un indicador "en vivo" o degradar la UI a polling manual
 *  cuando el server no responde. */
export interface UseMountsSseState {
  connected: boolean;
  /** Último error del stream (parse, red, HTTP). null si no hubo. */
  lastError: string | null;
}

interface MountStateChangedFrame {
  service_slug: string;
  event_kind: string;
  actor_dev_id?: number | null;
  from_label?: string | null;
  to_label?: string | null;
  payload?: unknown;
  state: {
    initialized?: boolean;
    applied_label?: string | null;
    held_by_dev_id?: number | null;
    expires_in_sec?: number | null;
    queue_length?: number;
    worktrees_count?: number;
  };
}

const DEFAULT_STATE: UseMountsSseState = { connected: false, lastError: null };

/** Consume `GET /api/management/sse/mounts` (SSE del sandbox). El BE
 *  autentica por Bearer, así que NO usamos `EventSource` (no soporta
 *  Authorization header). En su lugar, hacemos `fetch()` con stream reader y
 *  parseamos SSE manualmente. Cada frame `mount_state_changed` patchea el
 *  cache de `getMountsBulk` en vivo — reemplaza el polling manual del botón
 *  Refrescar. Si algo falla, degradamos silenciosamente (fallback a
 *  Refrescar manual del user).
 *
 *  Cleanup: al desmontar o cambiar los slugs, aborta el fetch — no queda un
 *  stream colgado. */
export function useMountsSse(serviceSlugs: string[]): UseMountsSseState {
  const qc = useQueryClient();
  const csv = [...serviceSlugs].sort().join(",");
  const [state, setState] = useState<UseMountsSseState>(DEFAULT_STATE);
  // El ref evita rearmar el effect por dependencias que capturen el token
  // rotativo; usamos `getAccessToken()` fresco en cada handshake.
  const csvRef = useRef(csv);
  csvRef.current = csv;

  useEffect(() => {
    if (!csv) {
      setState(DEFAULT_STATE);
      return;
    }

    const abort = new AbortController();
    let disposed = false;

    // Aplica el snapshot a la cache. Usamos `setQueriesData` sin filtro fino
    // para que cualquier key `["getMountsBulk", ...]` reciba el push (el
    // csv puede diferir con onlyLeased/filtros del componente).
    const applySnapshot = (rows: MountBulkRow[]) => {
      qc.setQueriesData<MountsBulkResponse>(
        { queryKey: ["getMountsBulk"] },
        (prev) => {
          if (!prev) return { results: rows };
          const byPrevSlug = new Map<string, MountBulkRow>();
          for (const r of rows) byPrevSlug.set(r.service_slug, r);
          const merged: MountBulkRow[] = prev.results.map(
            (r) => byPrevSlug.get(r.service_slug) ?? r,
          );
          for (const r of rows) {
            if (!prev.results.find((p) => p.service_slug === r.service_slug)) {
              merged.push(r);
            }
          }
          return { results: merged };
        },
      );
    };

    const applyChanged = (frame: MountStateChangedFrame) => {
      const slug = frame.service_slug;
      qc.setQueriesData<MountsBulkResponse>(
        { queryKey: ["getMountsBulk"] },
        (prev) => {
          if (!prev) return prev;
          const idx = prev.results.findIndex((r) => r.service_slug === slug);
          if (idx < 0) return prev;
          const cur = prev.results[idx];
          const next: MountBulkRow = {
            ...cur,
            initialized: frame.state.initialized ?? cur.initialized,
            applied_label: frame.state.applied_label ?? cur.applied_label,
            held_by_dev_id: frame.state.held_by_dev_id ?? null,
            expires_in_sec: frame.state.expires_in_sec ?? null,
            queue_length: frame.state.queue_length ?? cur.queue_length,
            worktrees_count: frame.state.worktrees_count ?? cur.worktrees_count,
          };
          const results = prev.results.slice();
          results[idx] = next;
          return { results };
        },
      );
      // Invalida el detail para forzar refetch cuando el user lo abra (o si
      // ya está abierto). Menos costoso que patchear el shape completo aquí.
      qc.invalidateQueries({ queryKey: ["getMountState", slug] });
      qc.invalidateQueries({ queryKey: ["getMountHistory", slug] });
      qc.invalidateQueries({ queryKey: ["getMountHistoryInfinite", slug] });
    };

    const runStream = async () => {
      const token = getAccessToken();
      if (!token) {
        // Sin token no hay sesión → dejamos que el interceptor del REST
        // maneje la re-login; el SSE simplemente no arranca.
        setState({ connected: false, lastError: "no_token" });
        return;
      }

      try {
        const url = `${MCP_API_BASE}/api/management/sse/mounts?services=${encodeURIComponent(csv)}`;
        // Modo local: el stream lo sirve el mock. Es el único consumidor que
        // no pasa por axios (necesita el header Authorization, que
        // `EventSource` no soporta), así que el adapter no lo cubre y hay que
        // reemplazarlo acá. Para volver al backend real, restaurar el
        // `fetch(url, { headers: { Authorization: \`Bearer ${token}\` }, … })`.
        const res = await openMockMountsSse(url, abort.signal);

        if (!res.ok || !res.body) {
          setState({
            connected: false,
            lastError: `http_${res.status}`,
          });
          return;
        }

        setState({ connected: true, lastError: null });

        const reader = res.body
          .pipeThrough(new TextDecoderStream())
          .getReader();

        // Buffer para acumular chunks parciales entre `\n\n` (frame end).
        let buf = "";
        while (!disposed) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += value;

          let sep: number;
          while ((sep = buf.indexOf("\n\n")) >= 0) {
            const frame = buf.slice(0, sep);
            buf = buf.slice(sep + 2);
            parseSseFrame(frame, applySnapshot, applyChanged);
          }
        }

        setState({ connected: false, lastError: null });
      } catch (err) {
        if (disposed) return;
        const msg = err instanceof Error ? err.message : String(err);
        // AbortError esperado al desmontar / cambiar slugs — no lo reportamos.
        if (msg.toLowerCase().includes("abort")) return;
        setState({ connected: false, lastError: msg });
      }
    };

    void runStream();

    return () => {
      disposed = true;
      abort.abort();
      setState(DEFAULT_STATE);
    };
  }, [csv, qc]);

  return state;
}

function parseSseFrame(
  raw: string,
  onSnapshot: (rows: MountBulkRow[]) => void,
  onChanged: (frame: MountStateChangedFrame) => void,
): void {
  const lines = raw.split(/\r?\n/);
  let event = "message";
  const dataLines: string[] = [];
  for (const line of lines) {
    if (line.startsWith(":")) continue; // heartbeat
    if (line.startsWith("event:")) {
      event = line.slice("event:".length).trim();
    } else if (line.startsWith("data:")) {
      dataLines.push(line.slice("data:".length).trim());
    }
    // `id:` lo maneja EventSource nativo; con fetch-reader lo ignoramos
    // porque la reconexión con Last-Event-ID no está implementada acá (el
    // browser reintenta el fetch si el server cierra; el snapshot inicial
    // del servidor cubre el gap).
  }
  if (dataLines.length === 0) return;
  const dataStr = dataLines.join("\n");

  try {
    if (event === "snapshot") {
      const parsed = JSON.parse(dataStr) as { results?: MountBulkRow[] };
      onSnapshot(parsed.results ?? []);
    } else if (event === "mount_state_changed") {
      const parsed = JSON.parse(dataStr) as MountStateChangedFrame;
      onChanged(parsed);
    }
  } catch {
    // Frame mal formado — lo ignoramos silencioso (no rompe el stream).
  }
}
