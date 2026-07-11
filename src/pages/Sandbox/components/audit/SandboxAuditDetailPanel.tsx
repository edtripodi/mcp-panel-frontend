import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import {
  ExternalLink, History, Info, Settings2, Workflow, X,
} from "lucide-react";
import { Link } from "react-router-dom";
import { mcp } from "../../../../api/managementClient";
import type { LocalDev, MountState } from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { MountQueueList } from "../MountQueueList";
import { MountRecentCommitsList } from "../MountRecentCommitsList";
import { MountStatusCard } from "../MountStatusCard";
import type { AuditRow } from "../../utils/auditRows";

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

            {/* Stubs Fase D: infra que hoy no viene del BE. Se renderizan
                como bloque "—" para dejar el shape listo y que el user vea
                el placeholder mientras esperamos los FRs BE. */}
            <PendingInfraBlock />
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

/** Slots visibles del payload que hoy no expone el BE (Fase D pendiente).
 *  Se renderizan explícitos con "—" y un cross-link al FR que rastrea el
 *  trabajo BE. Cuando lleguen los payloads, se llenan sin cambiar el layout. */
function PendingInfraBlock() {
  return (
    <section className="border border-dashed border-default-300 rounded-lg p-4 bg-default-50 space-y-2">
      <div className="flex items-center gap-2">
        <Info size={14} className="text-default-400" />
        <h3 className="text-xs uppercase text-default-500 font-semibold tracking-wide">
          Infra en vivo (BE pendiente)
        </h3>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs text-default-500">
        <div>
          <span className="uppercase text-[10px] tracking-wide text-default-400">
            Presencia SSH
          </span>
          <p>—</p>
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
        </div>
        <div>
          <span className="uppercase text-[10px] tracking-wide text-default-400">
            Worker autofix (PID · host · log tail)
          </span>
          <p>—</p>
          <p className="text-[10px] text-default-400 italic">
            Espera{" "}
            <Link
              to="/feature-requests?id=1868"
              className="text-primary hover:underline"
            >
              FR #1868
            </Link>{" "}
            (service:mcp).
          </p>
        </div>
      </div>
    </section>
  );
}
