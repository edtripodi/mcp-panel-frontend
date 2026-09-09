import { Spinner } from "@heroui/spinner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { mcp } from "../../../../api/managementClient";
import {
  normalizeMountWorktrees,
  type BeProdStatusItem,
  type FeatureJob,
  type FeatureJobsListResponse,
  type LocalDev,
  type MountBulkRow,
  type MountState,
  type MountsBulkResponse,
  type ServiceLite,
} from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { useWorkspace } from "../../../../contexts/WorkspaceContext";
import { CreateWorktreeModal } from "../../../Sandbox/components/CreateWorktreeModal";
import { RequestMountModal } from "../../../Sandbox/components/RequestMountModal";
import type { ServiceRow } from "../../../Sandbox/components/ServiceRow";
import { SandboxAuditView } from "../../../Sandbox/views/SandboxAuditView";
import type { SandboxModalView } from "../../../Sandbox/types/modalView";
import { InfraHeaderFiltersSlot } from "../../components/InfraFiltersSlot";
import { logsDrawerKey } from "../../components/InfraLogsDrawerBody";
import { useInfraFilters } from "../../hooks/useInfraFilters";
import { useProdStatus } from "./hooks/useProdStatus";
import { BackendOpsModal } from "./ops/BackendOpsModal";
import type { BackendOpsModalState } from "./ops/types/backendOpsUi";
import { SbxBeBuildsHint } from "../sbx/SbxBeBuildsHint";
import { SbxBeFilters } from "../sbx/SbxBeFilters";
import { SbxBeMinicardList } from "../sbx/SbxBeMinicardList";
import { BeUnifiedDetailPanel } from "./BeUnifiedDetailPanel";

const STALE_MS = 5 * 60 * 1000;

const ACTIVE_FEATURE_JOB_STATUSES = new Set<string>([
  "queued",
  "running",
  "implementing",
  "awaiting_answers",
  "verifying",
  "ready_review",
  "awaiting_merge",
]);

function matches(s: ServiceLite, q: string): boolean {
  if (!q) return true;
  const needle = q.trim().toLowerCase();
  return (
    s.slug.toLowerCase().includes(needle) ||
    s.name.toLowerCase().includes(needle) ||
    (s.stack ?? "").toLowerCase().includes(needle) ||
    (s.domain ?? "").toLowerCase().includes(needle)
  );
}

/** Vista unificada BE (Fase 7 de #2180). Reemplaza a `SbxBeView` +
 *  `ProdBeView`. El shell (queries de services / devs / mounts bulk /
 *  feature jobs) se hereda del ex-`SbxBeView`; el DetailPanel es el
 *  nuevo layout rama-céntrico (BE-2) que integra sandbox + prod en cada
 *  card sin cambiar de pestaña.
 *
 *  Query dedup:
 *  - `["getListarServicesForSandbox"]` — lista de services.
 *  - `["getListarDevsResolver"]` — devs (para minicards + lease holder).
 *  - `["getMountsBulk", ...]` — mounts para las minicards.
 *  - `["getListarFeatureJobsForSandbox", "active"]` — FJs activos.
 *  - `["getMountState", slug]` — mount detail (dedup con el panel).
 *  - `["listServiceBuilds"]` — builds cross-backend.
 *  - `["infra","prod","be","deploys"]` — deploys cross-backend. */
export function BeUnifiedView() {
  const { filters, patchFilters } = useInfraFilters();
  const [sp, setSp] = useSearchParams();
  const qc = useQueryClient();
  const { workspace } = useWorkspace();
  const [modalView, setModalView] = useState<SandboxModalView>(null);
  const closeModal = useCallback(() => setModalView(null), []);
  const [busyMountSlug, setBusyMountSlug] = useState<string | null>(null);
  const [opsModalView, setOpsModalView] = useState<BackendOpsModalState | null>(
    null,
  );

  const svcStack = sp.get("svc_stack") ?? "";

  const setSvcStack = useCallback(
    (next: string) => {
      setSp(
        (prev) => {
          const p = new URLSearchParams(prev);
          if (next) p.set("svc_stack", next);
          else p.delete("svc_stack");
          return p;
        },
        { replace: true },
      );
    },
    [setSp],
  );

  const handleSelectSlug = useCallback(
    (slug: string) => {
      // `c` se limpia al cambiar de backend: el short SHA expandido pertenece
      // al slug anterior y no tiene fila donde caer en el nuevo.
      patchFilters({ slug, tab: null, drawer: null, c: null });
    },
    [patchFilters],
  );

  // Las acciones del footer de las minicards (reclamar / worktree) necesitan
  // el `MountState` completo, que la lista no tiene (solo el `MountBulkRow`
  // liviano del bulk). Lo traemos on-demand con `ensureQueryData` reusando la
  // key del detalle (`["getMountState", slug]`) → dedup con el panel, sin
  // fan-out por fila. Logs no lo necesita: solo abre el drawer.
  const ensureMountState = useCallback(
    (slug: string) =>
      qc.ensureQueryData({
        queryKey: ["getMountState", slug],
        queryFn: async () =>
          (
            await mcp.get<MountState>(
              `/api/management/services/${slug}/mount`,
            )
          ).data,
        staleTime: STALE_MS,
      }),
    [qc],
  );

  const handleListRequestMount = useCallback(
    async (slug: string) => {
      setBusyMountSlug(slug);
      try {
        const mount = await ensureMountState(slug);
        setModalView({ kind: "request_mount", service: mount });
      } catch {
        // El fetch del mount falló: seleccionamos el backend para que el panel
        // de detalle muestre el error con su ApiErrorMessage en vez de tragarlo.
        handleSelectSlug(slug);
      } finally {
        setBusyMountSlug(null);
      }
    },
    [ensureMountState, handleSelectSlug],
  );

  const handleListCreateWorktree = useCallback(
    async (slug: string) => {
      setBusyMountSlug(slug);
      try {
        const mount = await ensureMountState(slug);
        setModalView({
          kind: "create_worktree",
          serviceSlug: slug,
          existingLabels: normalizeMountWorktrees(mount).map((wt) => wt.label),
        });
      } catch {
        handleSelectSlug(slug);
      } finally {
        setBusyMountSlug(null);
      }
    },
    [ensureMountState, handleSelectSlug],
  );

  const handleListOpenLogs = useCallback(
    (slug: string) => {
      patchFilters({ slug, tab: null, drawer: logsDrawerKey("sandbox", slug) });
    },
    [patchFilters],
  );

  const handleCloseDetail = useCallback(() => {
    patchFilters({ slug: null, tab: null, drawer: null, c: null });
  }, [patchFilters]);

  const handleToggleCommit = useCallback(
    (key: string | null) => {
      patchFilters({ c: key });
    },
    [patchFilters],
  );

  const handleReset = useCallback(() => {
    patchFilters({ q: "", leased: false });
    setSvcStack("");
  }, [patchFilters, setSvcStack]);

  const handleRefresh = useCallback(() => {
    qc.invalidateQueries({ queryKey: ["getMountsBulk"] });
    qc.invalidateQueries({ queryKey: ["getMountState"] });
    qc.invalidateQueries({ queryKey: ["getListarServicesForSandbox"] });
    qc.invalidateQueries({ queryKey: ["listServiceBuilds"] });
    qc.invalidateQueries({ queryKey: ["infra", "prod", "be", "deploys"] });
    qc.invalidateQueries({ queryKey: ["getMountHistory"] });
    qc.invalidateQueries({ queryKey: ["getMountHistoryInfinite"] });
  }, [qc]);

  const services = useQuery({
    queryKey: ["getListarServicesForSandbox"],
    queryFn: async () =>
      (await mcp.get<ServiceLite[]>("/api/management/services")).data,
    staleTime: STALE_MS,
    refetchOnMount: false,
  });

  const devsQuery = useQuery({
    queryKey: ["getListarDevsResolver"],
    queryFn: async () =>
      (await mcp.get<LocalDev[]>("/api/management/devs")).data,
    staleTime: STALE_MS,
    refetchOnMount: false,
  });

  const devsById = useMemo(() => {
    const map = new Map<number, LocalDev>();
    for (const d of devsQuery.data ?? []) {
      if (d) map.set(d.id, d);
    }
    return map;
  }, [devsQuery.data]);

  const readableSlugs = useMemo(
    () => new Set(workspace.services.map((s) => s.slug)),
    [workspace.services],
  );

  const filteredServices = useMemo(() => {
    const all = (services.data ?? []).filter(Boolean);
    return all
      .filter((s) => readableSlugs.has(s.slug))
      .filter((s) => matches(s, filters.q))
      .filter((s) => !svcStack || s.stack === svcStack);
  }, [services.data, readableSlugs, filters.q, svcStack]);

  const slugsCsv = useMemo(
    () => filteredServices.map((s) => s.slug).sort().join(","),
    [filteredServices],
  );

  const mountsQuery = useQuery({
    queryKey: ["getMountsBulk", slugsCsv, filters.leased ? 1 : 0],
    enabled: filteredServices.length > 0,
    queryFn: async () => {
      // `enrich=git` trae `applied_git.head_sha` + `canonical_head_sha` por
      // service — el único lugar donde viaja el SHA corriendo en sandbox. El
      // detalle `/mount` NO lo expone (worktrees vacío para canonical), así que
      // sin esto el registry no puede marcar "corre en Sandbox". Aditivo:
      // no rompe a las minicards, que solo leen `applied_label`.
      const params: Record<string, string> = { enrich: "git" };
      if (slugsCsv) params.services = slugsCsv;
      if (filters.leased) params.only_leased = "true";
      return (
        await mcp.get<MountsBulkResponse>(
          "/api/management/services/mounts",
          { params },
        )
      ).data;
    },
    staleTime: STALE_MS,
    refetchOnMount: false,
  });

  const mountsBySlug = useMemo(() => {
    const map = new Map<string, MountBulkRow>();
    for (const r of mountsQuery.data?.results ?? []) {
      if (r?.service_slug) map.set(r.service_slug, r);
    }
    return map;
  }, [mountsQuery.data]);

  // `useProdStatus` se llama UNA vez a nivel de la vista: los dos entry points
  // (banner Prod + chip por minicard) leen del mismo Map indexado por slug.
  // Endpoint barato, `refetchInterval: 30_000` en el hook → status siempre
  // fresco sin fan-out por row.
  const prodStatusQuery = useProdStatus();
  const prodStatusBySlug = useMemo(() => {
    const map = new Map<string, BeProdStatusItem>();
    for (const it of prodStatusQuery.data?.items ?? []) {
      if (it?.service_slug) map.set(it.service_slug, it);
    }
    return map;
  }, [prodStatusQuery.data]);

  const activeFeatureJobsQuery = useQuery({
    queryKey: ["getListarFeatureJobsForSandbox", "active"],
    queryFn: async () =>
      (
        await mcp.get<FeatureJobsListResponse>(
          "/api/management/feature_jobs",
          { params: { limit: 100 } },
        )
      ).data,
    staleTime: 60_000,
  });

  const linkedFeatureJobBySlug = useMemo(() => {
    const jobs: FeatureJob[] = (
      activeFeatureJobsQuery.data?.feature_jobs ?? []
    )
      .filter(Boolean)
      .filter(
        (j) => j.service_slug && ACTIVE_FEATURE_JOB_STATUSES.has(j.status),
      );
    const map = new Map<string, FeatureJob>();
    for (const j of jobs) {
      const slug = j.service_slug as string;
      if (!map.has(slug)) map.set(slug, j);
    }
    return map;
  }, [activeFeatureJobsQuery.data]);

  const linkedFeatureJobBySlugForCards = useMemo(() => {
    const out = new Map<
      string,
      { id: number; plan_id: number; status: string }
    >();
    for (const [slug, j] of linkedFeatureJobBySlug) {
      if (j.plan_id == null) continue;
      out.set(slug, { id: j.id, plan_id: j.plan_id, status: j.status });
    }
    return out;
  }, [linkedFeatureJobBySlug]);

  const rows = useMemo<ServiceRow[]>(() => {
    const base = filteredServices.map<ServiceRow>((s) => {
      const linked = linkedFeatureJobBySlugForCards.get(s.slug) ?? null;
      return {
        service: s,
        mount: mountsBySlug.get(s.slug) ?? null,
        linkedFeatureJob: linked,
      };
    });
    if (!filters.leased) return base;
    return base.filter(
      (r) => r.mount != null && r.mount.held_by_dev_id != null,
    );
  }, [
    filteredServices,
    mountsBySlug,
    linkedFeatureJobBySlugForCards,
    filters.leased,
  ]);

  useEffect(() => {
    if (filters.slug == null) return;
    if (rows.length === 0) return;
    const currentIsVisible = rows.some((r) => r.service.slug === filters.slug);
    if (currentIsVisible) return;
    patchFilters({ slug: null, tab: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, filters.slug]);

  const linkedJobForSlug = filters.slug
    ? (linkedFeatureJobBySlug.get(filters.slug) ?? null)
    : null;

  // Git enriquecido del slug seleccionado, del bulk (`?enrich=git`). El detalle
  // `/mount` no trae git (worktrees vacío para canonical), así que se lo pasamos
  // al panel para el badge del registry + la card canonical + el snapshot.
  const selectedBulkRow = filters.slug
    ? (mountsBySlug.get(filters.slug) ?? null)
    : null;

  return (
    <div className="flex flex-col gap-3 flex-1 min-h-0">
      <InfraHeaderFiltersSlot>
        <SbxBeFilters
          q={filters.q}
          svcStack={svcStack}
          leased={filters.leased}
          isRefreshing={mountsQuery.isFetching}
          onCommitSearch={(q) => patchFilters({ q })}
          onSetSvcStack={setSvcStack}
          onSetLeased={(leased) => patchFilters({ leased })}
          onReset={handleReset}
          onRefresh={handleRefresh}
        />
      </InfraHeaderFiltersSlot>

      {services.error && <ApiErrorMessage error={services.error} />}
      {mountsQuery.error && <ApiErrorMessage error={mountsQuery.error} />}

      {/* `grid-rows-*` con `minmax(0,…)`: sin esto las filas se dimensionan por
          contenido y el detail panel puede crecer más alto que el contenedor
          (las filas de un grid no encogen ante déficit). Stack (<xl): lista
          auto + panel flexible. Split (xl): una sola fila acotada.
          Proporción 1.25fr : 9fr (#2359 rediseño v3) — replica el spec del
          user, donde backends = 1.25fr y las 3 cols internas del panel
          suman 3+4+2 = 9fr en la fila. */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(200px,1.25fr)_minmax(0,9fr)] grid-rows-[auto_minmax(0,1fr)] xl:grid-rows-[minmax(0,1fr)] gap-4 flex-1 min-h-0 overflow-hidden">
        <div className="flex flex-col min-h-0 max-h-[40vh] xl:max-h-none overflow-hidden border border-divider rounded-lg bg-content1">
          <div className="p-3 border-b border-divider flex-shrink-0 flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold text-default-700 uppercase tracking-wide">
              Backends ({rows.length})
            </h2>
            <SbxBeBuildsHint
              devsById={devsById}
              onSelectService={handleSelectSlug}
            />
          </div>
          <div className="flex-1 overflow-auto">
            {services.isLoading || mountsQuery.isLoading ? (
              <div className="p-3">
                <Spinner size="sm" label="Cargando…" />
              </div>
            ) : (
              <SbxBeMinicardList
                rows={rows}
                selectedSlug={filters.slug}
                devsById={devsById}
                busySlug={busyMountSlug}
                prodStatusBySlug={prodStatusBySlug}
                onSelect={handleSelectSlug}
                onRequestMount={handleListRequestMount}
                onCreateWorktree={handleListCreateWorktree}
                onOpenLogs={handleListOpenLogs}
                onOpenOpsMenu={(item) =>
                  setOpsModalView({ kind: "menu", item })
                }
              />
            )}
          </div>
        </div>

        {/* `overflow-x-hidden` y no `auto`: la matriz ya no tiene ancho mínimo
            (ver `matrixCols.ts`), así que nada debería desbordar — y si algo
            desborda, queremos que trunque, no que aparezca una barra
            horizontal. */}
        <div className="relative flex flex-col min-h-0 overflow-hidden border border-divider rounded-lg bg-content1">
          {filters.slug ? (
            <BeUnifiedDetailPanel
              selectedSlug={filters.slug}
              devsById={devsById}
              linkedFeatureJob={linkedJobForSlug}
              appliedGit={selectedBulkRow?.applied_git ?? null}
              canonicalHeadSha={selectedBulkRow?.canonical_head_sha ?? null}
              drawerKey={filters.drawer}
              expandedCommitKey={filters.c}
              prodStatusItem={prodStatusBySlug.get(filters.slug) ?? null}
              onToggleCommit={handleToggleCommit}
              onCloseDetail={handleCloseDetail}
              onOpenDrawer={(key) => patchFilters({ drawer: key })}
              onCloseDrawer={() => patchFilters({ drawer: null })}
              onOpenOpsMenu={(item) => setOpsModalView({ kind: "menu", item })}
            />
          ) : (
            <div className="flex flex-col flex-1 min-w-0 min-h-0 overflow-hidden">
              <SandboxAuditView />
            </div>
          )}
        </div>
      </div>

      {modalView?.kind === "request_mount" && (
        <RequestMountModal
          serviceSlug={modalView.service.service_slug}
          mount={modalView.service}
          onClose={closeModal}
        />
      )}
      {modalView?.kind === "create_worktree" && (
        <CreateWorktreeModal
          serviceSlug={modalView.serviceSlug}
          existingLabels={modalView.existingLabels}
          onClose={closeModal}
        />
      )}

      {/* `BackendOpsModal` — modal padre + sub-modales apilados (HeroUI). Un
       *  solo state en `BeUnifiedView` alimenta todo el flujo migrate /
       *  restart / exec sin deep-link (decisión del user). Al cerrar
       *  cualquiera, el state vuelve a `null`. */}
      {opsModalView && (
        <BackendOpsModal
          state={opsModalView}
          onSetState={setOpsModalView}
          onClose={() => setOpsModalView(null)}
        />
      )}
    </div>
  );
}
