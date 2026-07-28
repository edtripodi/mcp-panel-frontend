// Stream SSE mock del sandbox (`GET /api/management/sse/mounts`).
//
// Es el único consumidor del panel que NO pasa por axios: usa `fetch()` con
// stream reader porque necesita mandar el header `Authorization` (que
// `EventSource` no soporta). Por eso el adapter de axios no lo cubre y hace
// falta este reemplazo dedicado.
//
// Devuelve un `Response` real con un `ReadableStream` de bytes, así el hook
// (`useMountsSse`) lo consume sin cambiar una línea de su parser: mismo
// `event: snapshot` inicial y mismos frames `mount_state_changed`.

import { CURRENT_DEV_ID, devById } from "../data/catalog";
import { addMountEvent, mounts, worktreesOf } from "../data/infra";

/** Cada cuánto se emite un cambio de estado simulado. */
const CHANGE_INTERVAL_MS = 12_000;
/** Heartbeat del server, para que el stream no lo corte un proxy. */
const HEARTBEAT_MS = 15_000;

function bulkRow(slug: string) {
  const mount = mounts.get(slug);
  if (!mount) return null;
  const lease = mount.lease;
  return {
    service_slug: slug,
    initialized: mount.initialized ?? true,
    applied_label: mount.applied_label ?? null,
    held_by_dev_id: lease?.held_by_dev_id ?? null,
    held_by_kind: !lease?.held
      ? null
      : lease.held_by_me
        ? "self"
        : lease.held_by_kind === "autofix"
          ? "autofix"
          : "dev",
    expires_in_sec: lease?.expires_in_sec ?? null,
    queue_length: mount.queue.length,
    worktrees_count: worktreesOf(slug).length,
  };
}

function frame(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

/** Emite un cambio de estado plausible sobre uno de los sandboxes vigilados:
 *  alterna entre tomar y liberar el lease, que es lo que la UI refleja. */
function simulateChange(slug: string): string | null {
  const mount = mounts.get(slug);
  if (!mount || mount.initialized === false) return null;

  const lease = mount.lease;
  const wasHeld = Boolean(lease?.held);

  if (wasHeld) {
    mount.lease = {
      held: false,
      held_by_me: false,
      held_by_kind: "free",
      held_by_dev_id: null,
      held_label: null,
      held_until: null,
      expires_in_sec: null,
      expired: false,
    };
    mount.held_by_dev_id = null;
    mount.expires_in_sec = null;
    addMountEvent(slug, "released", lease?.held_by_dev_id ?? null, mount.applied_label ?? null, "canonical", null);
  } else {
    const holderId = CURRENT_DEV_ID;
    mount.lease = {
      held: true,
      held_by_me: true,
      held_by_kind: "dev",
      held_by_dev_id: holderId,
      held_label: devById(holderId)?.name ?? null,
      held_until: new Date(Date.now() + 3_600_000).toISOString(),
      expires_in_sec: 3600,
      expired: false,
    };
    mount.held_by_dev_id = holderId;
    mount.expires_in_sec = 3600;
    addMountEvent(slug, "granted", holderId, "canonical", mount.applied_label ?? null, null);
  }

  const row = bulkRow(slug);
  if (!row) return null;

  return frame("mount_state_changed", {
    service_slug: slug,
    event_kind: wasHeld ? "released" : "granted",
    actor_dev_id: CURRENT_DEV_ID,
    from_label: mount.applied_label ?? null,
    to_label: mount.applied_label ?? null,
    payload: null,
    state: {
      initialized: row.initialized,
      applied_label: row.applied_label,
      held_by_dev_id: row.held_by_dev_id,
      expires_in_sec: row.expires_in_sec,
      queue_length: row.queue_length,
      worktrees_count: row.worktrees_count,
    },
  });
}

/** Abre el stream mock. `signal` corta los timers y cierra el stream, igual
 *  que abortar un fetch real. */
export function openMockMountsSse(url: string, signal?: AbortSignal): Promise<Response> {
  const query = new URLSearchParams(url.split("?")[1] ?? "");
  const slugs = (query.get("services") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const encoder = new TextEncoder();
  let changeTimer: ReturnType<typeof setInterval> | null = null;
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  let cursor = 0;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const push = (text: string) => {
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          /* stream ya cerrado */
        }
      };

      const cleanup = () => {
        if (changeTimer) clearInterval(changeTimer);
        if (heartbeatTimer) clearInterval(heartbeatTimer);
        changeTimer = null;
        heartbeatTimer = null;
        try {
          controller.close();
        } catch {
          /* ya cerrado */
        }
      };

      if (signal?.aborted) {
        cleanup();
        return;
      }
      signal?.addEventListener("abort", cleanup, { once: true });

      // Snapshot inicial — el contrato dice que llega primero y cubre el gap
      // de cualquier reconexión.
      const results = slugs
        .map(bulkRow)
        .filter((r): r is NonNullable<typeof r> => r !== null);
      push(frame("snapshot", { results }));

      if (slugs.length === 0) return;

      changeTimer = setInterval(() => {
        const slug = slugs[cursor % slugs.length];
        cursor += 1;
        const payload = simulateChange(slug);
        if (payload) push(payload);
      }, CHANGE_INTERVAL_MS);

      heartbeatTimer = setInterval(() => push(": keep-alive\n\n"), HEARTBEAT_MS);
    },
  });

  return Promise.resolve(
    new Response(stream, {
      status: 200,
      headers: { "content-type": "text/event-stream" },
    }),
  );
}
