import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight, GitBranch, GitCommit, Workflow,
} from "lucide-react";
import { useMemo, useState } from "react";
import { mcp } from "../../../api/managementClient";
import {
  CANONICAL_WORKTREE_LABEL,
  normalizeMountWorktrees,
  type FeatureJob, type FeatureJobsListResponse,
  type LocalDev, type MountRecentCommitsResponse, type MountState,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { appliedDiffersFromCanonical } from "../utils/auditRows";
import { formatRelative } from "../utils/formatRelative";
import { MountActionsBar } from "./MountActionsBar";
import { MountHistoryTable } from "./MountHistoryTable";
import { MountQueueList } from "./MountQueueList";
import { MountRecentActivityBlock } from "./MountRecentActivityBlock";
import { MountRecentCommitsList } from "./MountRecentCommitsList";
import { MountStatusCard } from "./MountStatusCard";
import { ServicePipelineTab } from "./ServicePipelineTab";
import { WorktreesTable } from "./WorktreesTable";
import { ServiceBuildsTab } from "./builds/ServiceBuildsTab";

const DETAIL_STALE_MS = 5 * 60 * 1000;
const COMMITS_PREVIEW_LIMIT = 3;
const COMMITS_STALE_MS = 30 * 1000;
const FEATURE_JOBS_STALE_MS = 60 * 1000;

/** Statuses del feature_job que consideramos "vivos" — cualquiera en este
 *  set gatea el bloque `LivePipelineBlock` del resumen. Alineado con
 *  `SandboxAuditView.LIVE_FEATURE_JOB_STATUSES`. */
const LIVE_FEATURE_JOB_STATUSES = new Set<string>([
  "queued", "running", "implementing", "awaiting_answers", "verifying",
  "ready_review", "awaiting_merge", "need_human",
]);

export type ServiceDetailTab =
  | "summary" | "worktrees" | "commits" | "history" | "builds" | "queue" | "pipeline";

const TAB_LABELS: Record<ServiceDetailTab, string> = {
  summary: "Resumen",
  worktrees: "Worktrees",
  commits: "Commits",
  history: "Historial",
  builds: "Builds",
  queue: "Cola",
  pipeline: "Pipeline",
};

const TAB_ORDER: ServiceDetailTab[] = [
  "summary", "worktrees", "commits", "history", "builds", "queue", "pipeline",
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
            onOpenTab={setTab}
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
        {tab === "builds" && (
          <ServiceBuildsTab serviceSlug={serviceSlug} devsById={devsById} />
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
  onOpenTab: (tab: ServiceDetailTab) => void;
}

/** Resumen del sandbox: KPIs condicionales arriba (cola / dirty / ≠canonical
 *  / branch ref), bloque de estado principal, pipeline vivo cuando hay
 *  feature_job linkeado, acciones labeled (redundancia deliberada con la
 *  action strip del header — más descubribles en el hub), preview de últimos
 *  commits, y actividad reciente. Cada bloque tiene su propio deep-link al
 *  tab correspondiente para que el user vea la vista completa sin buscar. */
function SummaryTab(
  {
    serviceSlug, mount, devsById, onRequestMount, onOpenTab,
  }: SummaryTabProps,
) {
  return (
    <div className="flex flex-col gap-3">
      <QuickFactsStrip mount={mount} onOpenTab={onOpenTab} />
      <MountStatusCard mount={mount} devsById={devsById} />
      <LivePipelineBlock
        serviceSlug={serviceSlug}
        onOpenPipeline={() => onOpenTab("pipeline")}
      />
      <MountActionsBar
        serviceSlug={serviceSlug}
        mount={mount}
        onRequestMount={onRequestMount}
      />
      <RecentCommitsPreview
        serviceSlug={serviceSlug}
        mount={mount}
        onSeeAll={() => onOpenTab("commits")}
      />
      <MountRecentActivityBlock
        serviceSlug={serviceSlug}
        devsById={devsById}
        onOpenHistory={() => onOpenTab("history")}
      />
    </div>
  );
}

interface QuickFactsStripProps {
  mount: MountState;
  onOpenTab: (tab: ServiceDetailTab) => void;
}

/** Chips condicionales de estado que MountStatusCard no cubre: cola de
 *  espera, dirty del worktree corriendo, divergencia con canonical, y ref
 *  git del branch aplicado. Sin condiciones activas y sin ref, se oculta
 *  entero para no ocupar espacio en el flow feliz. */
function QuickFactsStrip(
  { mount, onOpenTab }: QuickFactsStripProps,
) {
  const worktrees = useMemo(
    () => normalizeMountWorktrees(mount),
    [mount],
  );
  const appliedLabel = mount.applied_label ?? CANONICAL_WORKTREE_LABEL;
  const appliedWt = worktrees.find((w) => w.label === appliedLabel) ?? null;
  const isDirty = appliedWt?.git?.dirty ?? false;
  const diverges = appliedDiffersFromCanonical(mount);
  const queueLen = mount.queue?.length ?? 0;
  const branchRef = appliedWt?.git?.ref ?? null;

  const anyChip = queueLen > 0 || isDirty || diverges === true
    || branchRef != null;
  if (!anyChip) return null;

  return (
    <div className="flex flex-wrap gap-1.5 items-center">
      <span className="text-[10px] uppercase tracking-wide text-default-500 font-semibold">
        Estado
      </span>
      {branchRef && (
        <Chip
          size="sm"
          variant="flat"
          color="default"
          startContent={<GitBranch size={12} />}
        >
          {branchRef}
        </Chip>
      )}
      {diverges === true && (
        <Chip size="sm" variant="flat" color="warning">
          ≠ canonical
        </Chip>
      )}
      {isDirty && (
        <Chip size="sm" variant="flat" color="warning">
          dirty
        </Chip>
      )}
      {queueLen > 0 && (
        <Button
          size="sm"
          variant="flat"
          color="warning"
          className="h-6 min-h-0 px-2 text-xs"
          onPress={() => onOpenTab("queue")}
          endContent={<ArrowRight size={10} />}
        >
          {queueLen} en cola
        </Button>
      )}
    </div>
  );
}

interface RecentCommitsPreviewProps {
  serviceSlug: string;
  mount: MountState;
  onSeeAll: () => void;
}

/** Preview de {COMMITS_PREVIEW_LIMIT} commits del worktree corriendo. Fetch
 *  independiente del tab "Commits" — ese hace 5 con selector, este solo 3
 *  del applied. Compartir cache no aplica porque los queryKeys difieren
 *  por `limit`. */
function RecentCommitsPreview(
  { serviceSlug, mount, onSeeAll }: RecentCommitsPreviewProps,
) {
  const worktree = mount.applied_label ?? CANONICAL_WORKTREE_LABEL;

  const query = useQuery({
    queryKey: [
      "mountRecentCommits", serviceSlug, worktree, COMMITS_PREVIEW_LIMIT,
    ],
    queryFn: async () => (
      await mcp.get<MountRecentCommitsResponse>(
        `/api/management/services/${serviceSlug}/mount/recent_commits`,
        { params: { worktree, limit: COMMITS_PREVIEW_LIMIT } },
      )
    ).data,
    staleTime: COMMITS_STALE_MS,
    refetchOnMount: false,
  });

  return (
    <section className="border border-divider rounded-lg p-4 bg-content1 space-y-2">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <h3 className="text-xs uppercase text-default-500 font-semibold tracking-wide">
            Últimos commits
          </h3>
          <Chip
            size="sm"
            variant="flat"
            color="default"
            startContent={<GitBranch size={12} />}
          >
            {worktree}
          </Chip>
        </div>
        <Button
          size="sm"
          variant="light"
          endContent={<ArrowRight size={14} />}
          onPress={onSeeAll}
        >
          Ver todos
        </Button>
      </div>

      {query.isLoading ? (
        <Spinner size="sm" label="Cargando commits…" />
      ) : query.isError ? (
        <p className="text-xs text-default-500 italic">
          No se pudieron traer los commits (host git posiblemente offline).
        </p>
      ) : (query.data?.commits.length ?? 0) === 0 ? (
        <p className="text-xs text-default-400 italic">
          Sin commits en la ref.
        </p>
      ) : (
        <ul className="space-y-1.5">
          {(query.data?.commits ?? []).map((c) => (
            <li
              key={c.sha}
              className="flex items-start gap-2 text-xs"
            >
              <GitCommit
                size={12}
                className="text-default-400 mt-0.5 flex-shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2 flex-wrap">
                  <code className="text-default-500">{c.short}</code>
                  <p
                    className="text-sm text-foreground truncate"
                    title={c.subject}
                  >
                    {c.subject}
                  </p>
                </div>
                <p className="text-[11px] text-default-500 truncate">
                  {c.author_name} · {formatRelative(c.at)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

interface LivePipelineBlockProps {
  serviceSlug: string;
  onOpenPipeline: () => void;
}

/** Bloque compacto del `feature_job` vivo linkeado al sandbox (auto-fixer).
 *  Muestra plan #N, feature_job #M, status, branch — con CTA al tab
 *  Pipeline. Se oculta silenciosamente cuando no hay job activo (flow
 *  feliz — el sandbox no está siendo trabajado por el bot). */
function LivePipelineBlock(
  { serviceSlug, onOpenPipeline }: LivePipelineBlockProps,
) {
  // Comparte cache con `SandboxAuditView.featureJobsQuery` (mismo queryKey)
  // — cuando el user llegó vía audit, no re-pega al BE.
  const query = useQuery({
    queryKey: ["getListarFeatureJobsForSandbox", "active"],
    queryFn: async () => (
      await mcp.get<FeatureJobsListResponse>(
        "/api/management/feature_jobs",
        { params: { limit: 100 } },
      )
    ).data,
    staleTime: FEATURE_JOBS_STALE_MS,
    refetchOnMount: false,
  });

  const linkedJob: FeatureJob | null = useMemo(() => {
    const jobs = (query.data?.feature_jobs ?? [])
      .filter(Boolean)
      .filter((j) => j.service_slug === serviceSlug
        && LIVE_FEATURE_JOB_STATUSES.has(j.status));
    return jobs[0] ?? null;
  }, [query.data, serviceSlug]);

  if (!linkedJob) return null;

  return (
    <section className="border border-primary-200 rounded-lg p-4 bg-primary-50/40 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs uppercase text-primary-700 font-semibold tracking-wide inline-flex items-center gap-1.5">
          <Workflow size={14} />
          Pipeline vivo
        </h3>
        <Button
          size="sm"
          variant="flat"
          color="primary"
          endContent={<ArrowRight size={14} />}
          onPress={onOpenPipeline}
        >
          Ver en Pipeline
        </Button>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-x-3 gap-y-1 text-xs text-default-700">
        <div>
          <span className="text-default-500">Plan:</span>{" "}
          <code>#{linkedJob.plan_id}</code>
        </div>
        <div>
          <span className="text-default-500">feature_job:</span>{" "}
          <code>#{linkedJob.id}</code>
        </div>
        <div>
          <span className="text-default-500">Status:</span>{" "}
          <code>{linkedJob.status}</code>
        </div>
        {linkedJob.branch && (
          <div className="md:col-span-3">
            <span className="text-default-500">Branch:</span>{" "}
            <code className="break-all">{linkedJob.branch}</code>
          </div>
        )}
        {linkedJob.result_commit && (
          <div className="md:col-span-3">
            <span className="text-default-500">Commit:</span>{" "}
            <code className="break-all">{linkedJob.result_commit}</code>
          </div>
        )}
      </div>
    </section>
  );
}
