import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { mcp } from "../../../api/managementClient";
import {
  normalizeMountWorktrees,
  type LocalDev, type MountState,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { MountActionsBar } from "./MountActionsBar";
import { MountHistoryTable } from "./MountHistoryTable";
import { MountQueueList } from "./MountQueueList";
import { MountRecentActivityBlock } from "./MountRecentActivityBlock";
import { MountRecentCommitsList } from "./MountRecentCommitsList";
import { MountStatusCard } from "./MountStatusCard";
import { ServicePipelineTab } from "./ServicePipelineTab";
import { WorktreesTable } from "./WorktreesTable";

const DETAIL_STALE_MS = 5 * 60 * 1000;

export type ServiceDetailTab =
  | "summary" | "worktrees" | "commits" | "history" | "queue" | "pipeline";

const TAB_LABELS: Record<ServiceDetailTab, string> = {
  summary: "Resumen",
  worktrees: "Worktrees",
  commits: "Commits",
  history: "Historial",
  queue: "Cola",
  pipeline: "Pipeline",
};

const TAB_ORDER: ServiceDetailTab[] = [
  "summary", "worktrees", "commits", "history", "queue", "pipeline",
];

export interface ServiceDetailTabsProps {
  serviceSlug: string;
  /** Tab a preseleccionar cuando el drawer abre (default "summary"). El
   *  caller lo usa para deep-link al tab "Pipeline vinculado" desde el
   *  chip cross-link de la card. */
  initialTab?: ServiceDetailTab;
  onRequestMount: (mount: MountState) => void;
  onCreateWorktree: (mount: MountState) => void;
  /** Callback opcional que se dispara cuando el usuario clickea "Ver en
   *  Pipeline" dentro del tab del pipeline vinculado — el caller cierra
   *  el drawer para no tapar la vista destino. */
  onNavigateToPipeline?: () => void;
}

/** Tabs internos del drawer detalle. Fetchea `getMountState` una sola vez y
 *  pasa el mount por props a los hijos. Refresco local invalida solo lo
 *  visible del slug abierto. */
export function ServiceDetailTabs(
  {
    serviceSlug,
    initialTab = "summary",
    onRequestMount,
    onCreateWorktree,
    onNavigateToPipeline,
  }: ServiceDetailTabsProps,
) {
  const mountQuery = useQuery({
    queryKey: ["getMountState", serviceSlug],
    queryFn: async () => (
      await mcp.get<MountState>(
        `/api/management/services/${serviceSlug}/mount`,
      )
    ).data,
    staleTime: DETAIL_STALE_MS,
    refetchOnMount: false,
  });

  const devsQuery = useQuery({
    queryKey: ["getListarDevsResolver"],
    queryFn: async () => (
      await mcp.get<LocalDev[]>("/api/management/devs")
    ).data,
    staleTime: DETAIL_STALE_MS,
    refetchOnMount: false,
  });
  const devsById = useMemo(() => {
    const map = new Map<number, LocalDev>();
    for (const d of devsQuery.data ?? []) {
      if (d) map.set(d.id, d);
    }
    return map;
  }, [devsQuery.data]);

  const [tab, setTab] = useState<ServiceDetailTab>(initialTab);

  if (mountQuery.isLoading) {
    return (
      <div className="p-3">
        <Spinner size="sm" label="Cargando estado del sandbox…" />
      </div>
    );
  }
  if (mountQuery.error) return <ApiErrorMessage error={mountQuery.error} />;
  if (!mountQuery.data) return null;

  const mount = mountQuery.data;

  return (
    <div className="flex flex-col gap-3 h-full min-h-0">
      <nav
        role="tablist"
        aria-label="Detalle del sandbox"
        className="flex flex-wrap gap-1 border-b border-divider flex-shrink-0"
      >
        {TAB_ORDER.map((k) => (
          <button
            type="button"
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={
              "min-h-11 px-4 text-sm transition border-b-2 " + (
                tab === k
                  ? "border-primary text-primary font-medium"
                  : "border-transparent text-default-500 hover:text-foreground"
              )
            }
          >
            {TAB_LABELS[k]}
          </button>
        ))}
      </nav>

      {/* Contenedor de scroll único del detalle. Vertical con barra visible;
          horizontal bloqueado (para que MountHistoryTable no desborde). */}
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
        {tab === "summary" && (
          <SummaryTab
            serviceSlug={serviceSlug}
            mount={mount}
            devsById={devsById}
            onRequestMount={() => onRequestMount(mount)}
            onOpenHistory={() => setTab("history")}
          />
        )}
        {tab === "worktrees" && (
          <WorktreesTable
            serviceSlug={serviceSlug}
            worktrees={normalizeMountWorktrees(mount)}
            appliedLabel={mount.applied_label ?? null}
            onOpenCreate={() => onCreateWorktree(mount)}
          />
        )}
        {tab === "commits" && (
          <MountRecentCommitsList serviceSlug={serviceSlug} mount={mount} />
        )}
        {tab === "history" && (
          <MountHistoryTable serviceSlug={serviceSlug} devsById={devsById} />
        )}
        {tab === "queue" && (
          <MountQueueList queue={mount.queue} devsById={devsById} />
        )}
        {tab === "pipeline" && (
          <ServicePipelineTab
            serviceSlug={serviceSlug}
            onNavigateToPipeline={onNavigateToPipeline}
          />
        )}
      </div>
    </div>
  );
}

interface SummaryTabProps {
  serviceSlug: string;
  mount: MountState;
  devsById: Map<number, LocalDev>;
  onRequestMount: () => void;
  onOpenHistory: () => void;
}

function SummaryTab(
  {
    serviceSlug, mount, devsById, onRequestMount, onOpenHistory,
  }: SummaryTabProps,
) {
  return (
    <div className="flex flex-col gap-3">
      <MountStatusCard mount={mount} devsById={devsById} />
      <MountActionsBar
        serviceSlug={serviceSlug}
        mount={mount}
        onRequestMount={onRequestMount}
      />
      <MountRecentActivityBlock
        serviceSlug={serviceSlug}
        devsById={devsById}
        onOpenHistory={onOpenHistory}
      />
    </div>
  );
}

