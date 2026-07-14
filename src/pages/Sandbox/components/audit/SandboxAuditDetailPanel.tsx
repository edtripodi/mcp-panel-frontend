import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Skeleton } from "@heroui/skeleton";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle, ExternalLink, History, Info, Settings2, Workflow, X,
} from "lucide-react";
import { useMemo } from "react";
import { Link } from "react-router-dom";
import { mcp } from "../../../../api/managementClient";
import type {
  FeatureJob, FeatureJobWorker, LocalDev, MountState,
} from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { AppTooltip } from "../../../../components/ChartTooltipCard";
import { MountQueueList } from "../MountQueueList";
import { MountRecentCommitsList } from "../MountRecentCommitsList";
import { MountStatusCard } from "../MountStatusCard";
import type { AuditRow, AuditRowFeatureJob } from "../../utils/auditRows";

const MOUNT_STATE_STALE_MS = 15_000;

export interface SandboxAuditDetailPanelProps {
  row: AuditRow;
  devsById: Map<number, LocalDev>;
  onClose: () => void;
}

/** Panel derecho del master-detail del audit view. Read-only: NO monta
 *  botones de gestión (request / release / preempt / create worktree /
 *  delete worktree). Para management, cross-link a `/sandbox?view=services`
 *  con el slug preseleccionado.
 *
 *  Contenido: `MountStatusCard` (lease/holder/TTL/worktrees/last-flip) +
 *  `MountQueueList` cuando hay cola + `MountRecentCommitsList` (últimos N
 *  commits del worktree corriendo). Todos son componentes existentes reusados
 *  tal cual — la ventaja de la nueva vista es la agregación, no re-hacer los
 *  bloques informativos.
 *
 *  Además de los agregados: si hay un `linkedFeatureJob`, se muestra un
 *  bloque con cross-link a `/feature-requests > Pipeline` (o `/bugs >
 *  Pipeline`) para resolverlo. Y espacios stub para lo que le pedimos al BE
 *  (presencia SSH / worker state) — renderizados como "—" hasta que llegue
 *  el payload en la Fase D. */
export function SandboxAuditDetailPanel({
  row, devsById, onClose,
}: SandboxAuditDetailPanelProps) {
  const slug = row.service.slug;

  // La row viene con `mount` opcional (venía del prefetch bulk); el detalle
  // arma un fetch full — comparte la cache con `ServicesView` porque usa la
  // misma queryKey. Refresca en background cada 15s (evita polling agresivo
  // cuando el user tiene el detalle abierto un rato).
  const mountQuery = useQuery({
    queryKey: ["getMountState", slug],
    queryFn: async () => (
      await mcp.get<MountState>(`/api/management/services/${slug}/mount`)
    ).data,
    initialData: row.mount ?? undefined,
    staleTime: MOUNT_STATE_STALE_MS,
    refetchInterval: MOUNT_STATE_STALE_MS,
  });

  const mount = mountQuery.data ?? row.mount ?? null;
  const queue = mount?.queue ?? [];

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-5 py-3 border-b border-divider flex-shrink-0 space-y-2">
        {/* Fila 1: título + stack + pipeline chip (si linkeado). En ancho
            fijo del aside (480px) los 3 chips pueden wrap a línea nueva sin
            problema — el título con `truncate` para casos edge. */}
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <h2 className="text-base md:text-lg font-semibold text-foreground truncate">
            {slug}
          </h2>
          {row.service.stack && (
            <Chip size="sm" variant="flat" color="default">
              {row.service.stack}
            </Chip>
          )}
          {row.linkedFeatureJob && (
            <Chip
              size="sm"
              variant="flat"
              color="primary"
              startContent={<Workflow size={12} />}
            >
              plan #{row.linkedFeatureJob.plan_id} · {row.linkedFeatureJob.status}
            </Chip>
          )}
        </div>
        {/* Fila 2: acciones — Gestionar y Historial cross-linkean a services
            view; X cierra el detail. */}
        <div className="flex flex-wrap items-center gap-1">
          <Button
            as={Link}
            to={`/sandbox?view=services&slug=${encodeURIComponent(slug)}`}
            size="sm"
            variant="flat"
            startContent={<Settings2 size={14} />}
          >
            Gestionar
          </Button>
          <Button
            as={Link}
            to={`/sandbox?view=services&slug=${encodeURIComponent(slug)}&tab=history`}
            size="sm"
            variant="light"
            startContent={<History size={14} />}
          >
            Historial completo
          </Button>
          <Button
            size="sm"
            variant="light"
            isIconOnly
            aria-label="Cerrar detalle"
            onPress={onClose}
            className="ml-auto"
          >
            <X size={16} />
          </Button>
        </div>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-5 space-y-3">
        {mountQuery.isLoading && !mount ? (
          <Spinner size="sm" label="Cargando estado del sandbox…" />
        ) : mountQuery.error && !mount ? (
          <ApiErrorMessage error={mountQuery.error} />
        ) : mount ? (
          <>
            <MountStatusCard mount={mount} devsById={devsById} />

            {queue.length > 0 && (
              <section className="border border-divider rounded-lg p-4 bg-content1 space-y-2">
                <h3 className="text-xs uppercase text-default-500 font-semibold tracking-wide">
                  Cola de espera ({queue.length})
                </h3>
                <MountQueueList queue={queue} devsById={devsById} />
              </section>
            )}

            {row.linkedFeatureJob && (
              <LinkedPipelineBlock
                planId={row.linkedFeatureJob.plan_id}
                jobId={row.linkedFeatureJob.id}
                status={row.linkedFeatureJob.status}
                branch={row.linkedFeatureJob.branch}
                resultCommit={row.linkedFeatureJob.result_commit}
              />
            )}

            <MountRecentCommitsList serviceSlug={slug} mount={mount} />

            {row.linkedFeatureJob && (
              <WorkerStatusBlock
                job={row.linkedFeatureJob}
              />
            )}

            {/* Stub de "Presencia SSH" — FR MCP #1867 aún abierto. */}
            <PendingSshBlock />
          </>
        ) : (
          <p className="text-sm text-default-500">
            Sandbox sin estado disponible.
          </p>
        )}
      </main>
    </div>
  );
}

interface LinkedPipelineBlockProps {
  planId: number;
  jobId: number;
  status: string;
  branch: string | null;
  resultCommit: string | null;
}

/** Cross-link al pipeline del auto-fixer que está usando este sandbox. La
 *  navegación va a `/feature-requests` (los FR pasan siempre por el
 *  pipeline); si el plan es un bug complex el usuario puede seguir hacia
 *  `/bugs > Pipeline`. El link default es genérico — el user elige. */
function LinkedPipelineBlock({
  planId, jobId, status, branch, resultCommit,
}: LinkedPipelineBlockProps) {
  return (
    <section className="border border-primary-200 rounded-lg p-4 bg-primary-50/40 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs uppercase text-primary-700 font-semibold tracking-wide inline-flex items-center gap-1">
          <Workflow size={14} /> Pipeline corriendo
        </h3>
        <div className="flex items-center gap-1">
          <Button
            as={Link}
            to={`/feature-requests?tab=pipeline`}
            size="sm"
            variant="flat"
            color="primary"
            endContent={<ExternalLink size={12} />}
          >
            Feature requests
          </Button>
          <Button
            as={Link}
            to={`/bugs`}
            size="sm"
            variant="light"
            color="primary"
            endContent={<ExternalLink size={12} />}
          >
            Bugs
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs text-default-700">
        <div>
          <span className="text-default-500">Plan:</span>{" "}
          <code>#{planId}</code>
        </div>
        <div>
          <span className="text-default-500">feature_job:</span>{" "}
          <code>#{jobId}</code>
        </div>
        <div>
          <span className="text-default-500">Status:</span>{" "}
          <code>{status}</code>
        </div>
        {branch && (
          <div>
            <span className="text-default-500">Branch:</span>{" "}
            <code>{branch}</code>
          </div>
        )}
        {resultCommit && (
          <div className="md:col-span-2">
            <span className="text-default-500">Commit:</span>{" "}
            <code className="break-all">{resultCommit}</code>
          </div>
        )}
      </div>
    </section>
  );
}

/** Statuses del `feature_job` durante los cuales el `worker` está corriendo
 *  y el BE persiste el bloque `worker` en `GET /feature_jobs/{id}`
 *  (FR MCP #1868). Fuera de estos, `worker` es null. */
const WORKER_ACTIVE_STATUSES = new Set<string>([
  "implementing", "pushing", "mounting", "validating",
  "global_review", "merging",
  // Compat: nombres viejos que aún pueden emitirse. Se mantienen para no
  // dejar de pollear si el BE agrega/renombra alguno.
  "running", "verifying",
]);

/** Umbral de "el worker está trabado" — si `elapsed_sec` supera el heartbeat
 *  cap (~30s persistencia + margen), sospechamos que se colgó. */
const STALE_HEARTBEAT_SEC = 90;

const WORKER_POLL_MS = 5_000;

/** Renderer del bloque "Worker autofix" del `SandboxAuditDetailPanel`.
 *  Consume `GET /feature_jobs/{id}` con polling cada 5s cuando el job está
 *  en fase activa; muestra host / PID / elapsed / worktree_path / current_step
 *  y el tail del log (últimas líneas del stream del agente). Chip warning
 *  "Trabado?" cuando el heartbeat quedó muy atrás (FR MCP #1868). */
function WorkerStatusBlock({ job }: { job: AuditRowFeatureJob }) {
  const jobIsActive = WORKER_ACTIVE_STATUSES.has(job.status);

  const query = useQuery({
    queryKey: ["getFeatureJob", job.id],
    queryFn: async () => (
      await mcp.get<FeatureJob>(`/api/management/feature_jobs/${job.id}`)
    ).data,
    // Polling solo mientras el worker está activo — evita traffic contra un
    // job ya finalizado. Comparte la queryKey con el `FeatureJobDetail` del
    // pipeline (cache reusable en ambos sentidos).
    refetchInterval: jobIsActive ? WORKER_POLL_MS : false,
    staleTime: WORKER_POLL_MS,
  });

  const worker = query.data?.worker ?? null;
  const isStale = useMemo(() => (
    worker != null && worker.elapsed_sec > STALE_HEARTBEAT_SEC
    && worker.heartbeat_at != null
    && Date.now() - Date.parse(worker.heartbeat_at) > STALE_HEARTBEAT_SEC * 1000
  ), [worker]);

  return (
    <section className="border border-default-200 rounded-lg p-4 bg-content1 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs uppercase text-default-500 font-semibold tracking-wide inline-flex items-center gap-1.5">
          <Workflow size={14} /> Worker autofix
        </h3>
        {isStale && (
          <AppTooltip
            variant="action"
            title={`Sin heartbeat hace ${Math.round((Date.now() - Date.parse(worker!.heartbeat_at!)) / 1000)}s — el worker puede estar trabado`}
          >
            <Chip
              size="sm"
              variant="flat"
              color="warning"
              startContent={<AlertTriangle size={12} />}
            >
              Trabado?
            </Chip>
          </AppTooltip>
        )}
      </div>

      {!jobIsActive ? (
        <p className="text-xs text-default-500 italic">
          Sin worker activo — job en <code>{job.status}</code>.
        </p>
      ) : query.isLoading && !query.data ? (
        <Skeleton className="rounded-md">
          <div className="h-16" />
        </Skeleton>
      ) : query.error ? (
        <ApiErrorMessage error={query.error} />
      ) : worker == null ? (
        <p className="text-xs text-default-500 italic">
          Job activo, pero el BE aún no entregó el heartbeat del worker.
        </p>
      ) : (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-default-700">
            <div>
              <span className="uppercase text-[10px] tracking-wide text-default-400">
                Host · PID
              </span>
              <p className="font-mono">
                {worker.host} · <span className="tabular-nums">{worker.pid}</span>
              </p>
            </div>
            <div>
              <span className="uppercase text-[10px] tracking-wide text-default-400">
                Elapsed
              </span>
              <p className="tabular-nums">
                {formatElapsed(worker.elapsed_sec)}
              </p>
            </div>
            {worker.current_step && (
              <div className="col-span-2">
                <span className="uppercase text-[10px] tracking-wide text-default-400">
                  Fase actual
                </span>
                <p>
                  <Chip size="sm" variant="flat" color="primary">
                    {worker.current_step}
                  </Chip>
                </p>
              </div>
            )}
            <div className="col-span-2">
              <span className="uppercase text-[10px] tracking-wide text-default-400">
                Worktree
              </span>
              <p className="font-mono text-[11px] break-all">
                {worker.worktree_path}
              </p>
            </div>
          </div>

          {worker.log_tail && worker.log_tail.length > 0 && (
            <div>
              <span className="uppercase text-[10px] tracking-wide text-default-400">
                Log tail
              </span>
              <pre className="mt-1 max-h-40 overflow-y-auto text-[11px] font-mono bg-default-100 text-default-700 rounded p-2 whitespace-pre-wrap break-all">
                {worker.log_tail.join("\n")}
              </pre>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/** Formatea segundos como `Nh Nm Ns` o `Nm Ns` o `Ns`. */
function formatElapsed(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

/** Slot "Presencia SSH" — FR MCP #1867 aún abierto. Renderizado como
 *  placeholder con cross-link al FR. Cuando cierre, se llena sin cambiar el
 *  layout. */
function PendingSshBlock() {
  return (
    <section className="border border-dashed border-default-300 rounded-lg p-4 bg-default-50 space-y-2">
      <div className="flex items-center gap-2">
        <Info size={14} className="text-default-400" />
        <h3 className="text-xs uppercase text-default-500 font-semibold tracking-wide">
          Presencia SSH (BE pendiente)
        </h3>
      </div>
      <p className="text-xs text-default-500">—</p>
      <p className="text-[10px] text-default-400 italic">
        Espera{" "}
        <Link
          to="/feature-requests?id=1867"
          className="text-primary hover:underline"
        >
          FR #1867
        </Link>{" "}
        (service:mcp).
      </p>
    </section>
  );
}
