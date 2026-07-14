import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity, ListTree, PieChart,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { mcp } from "../../../api/managementClient";
import {
  normalizeMountWorktrees,
  type FeatureJob, type FeatureJobsListResponse, type LocalDev,
  type MountBulkRow, type MountsBulkResponse,
  type PlanScopeSummaryResponse, type PlanScopeSummaryRow,
  type ServiceLite,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { TableColumnsMenu } from "../../../components/TableColumnsMenu";
import { useWorkspace } from "../../../contexts/WorkspaceContext";
import {
  getStoredVisibility, setStoredVisibility,
  type TableColumnVisibility,
} from "../../../lib/tableColumns";
import { PlansModal } from "../../Plans/components/PlansModal";
import type { PlansModalView } from "../../Plans/types/modalView";
import { CreateWorktreeModal } from "../components/CreateWorktreeModal";
import { RequestMountModal } from "../components/RequestMountModal";
import { SandboxEmptyState } from "../components/SandboxEmptyState";
import type { ServiceRow } from "../components/ServiceRow";
import { SandboxAuditCards } from "../components/audit/SandboxAuditCards";
import { SandboxAuditDetailPanel } from "../components/audit/SandboxAuditDetailPanel";
import { SandboxAuditFilters } from "../components/audit/SandboxAuditFilters";
import { SandboxAuditKpiStrip } from "../components/audit/SandboxAuditKpiStrip";
import {
  SANDBOX_AUDIT_COLUMNS, SANDBOX_AUDIT_TABLE_ID,
  SandboxAuditTable, type SandboxAuditColumnKey,
} from "../components/audit/SandboxAuditTable";
import { SandboxAuditTimeline } from "../components/audit/SandboxAuditTimeline";
import {
  EMPTY_AUDIT_FILTERS, type SandboxAuditFilters as Filters,
} from "../types/auditFilters";
import { computeAuditMetrics, filterAuditRows } from "../utils/auditMetrics";
import {
  buildAuditRows, toAuditRowFeatureJob,
  type AuditRow, type AuditRowFeatureJob,
} from "../utils/auditRows";
import {
  ViewModeSwitch, parseViewMode, readStoredViewMode, writeStoredViewMode,
  type ViewMode,
} from "../../../components/ViewModeSwitch";

type AuditSubTab = "live" | "timeline" | "general";

interface ModalView {
  kind: "request_mount" | "create_worktree";
  row: AuditRow;
}

const VALID_SUB_TABS = new Set<AuditSubTab>(["live", "timeline", "general"]);

function parseSubTab(raw: string | null): AuditSubTab {
  return raw && VALID_SUB_TABS.has(raw as AuditSubTab)
    ? (raw as AuditSubTab)
    : "live";
}

/** Section para persistir el ViewMode (table|cards) en localStorage. */
const VIEW_MODE_SECTION = "sandbox-audit";

/** Default de este dashboard: `cards` (vista más rica en info por sandbox).
 *  El toggle sigue disponible para bajar a tabla. */
const VIEW_MODE_DEFAULT = "cards" as const;

const STALE_MS = 5 * 60 * 1000;

const LIVE_FEATURE_JOB_STATUSES = new Set([
  "queued", "running", "implementing", "awaiting_answers", "verifying",
  "ready_review", "awaiting_merge", "need_human",
]);

/** Dashboard de auditoría de la infra del sandbox. Reemplaza el master-detail
 *  de jobs (movido a `/bugs > Pipeline` y `/feature-requests > Pipeline`).
 *
 *  Layout:
 *  - `CardBody` es **flex-row** (no column) para que el detail panel viva a
 *    la derecha con altura completa (de arriba del KPI strip al fondo).
 *  - Columna izquierda: KPI strip + view switcher + sub-tabs + filtros +
 *    tabla/cards. `overflow-x-auto` en el contenedor del listado para que la
 *    tabla siga scrolleable horizontalmente cuando el detail achica el ancho.
 *  - Columna derecha (detail): `w-[420px]` fijo, aparece cuando hay
 *    `selectedRow`. En mobile se colapsa (usa full-screen igual que
 *    ServicesView por espacio).
 *
 *  Sub-tabs: "Sandboxes vivos" | "Timeline".
 *  View modes (dentro de "Sandboxes vivos"): "Tabla" | "Cards". */
export function SandboxAuditView() {
  const [sp, setSp] = useSearchParams();
  const qc = useQueryClient();
  const { workspace } = useWorkspace();

  const filters = useMemo<Filters>(() => ({
    search: sp.get("q") ?? "",
    onlyWithLease: sp.get("leased") === "1",
    onlyAutofix: sp.get("autofix") === "1",
    onlyDirty: sp.get("dirty") === "1",
    onlyWithPipeline: sp.get("pipe") === "1",
  }), [sp]);

  const selectedSlug = sp.get("slug");
  const subTab = useMemo(() => parseSubTab(sp.get("audit")), [sp]);
  const viewMode = useMemo(
    () => parseViewMode(sp.get("ui"), VIEW_MODE_DEFAULT),
    [sp],
  );

  const writeUrl = useCallback((
    next: Filters,
    nextSlug: string | null | undefined,
  ) => {
    const params = new URLSearchParams(sp);
    if (next.search) params.set("q", next.search); else params.delete("q");
    if (next.onlyWithLease) params.set("leased", "1"); else params.delete("leased");
    if (next.onlyAutofix) params.set("autofix", "1"); else params.delete("autofix");
    if (next.onlyDirty) params.set("dirty", "1"); else params.delete("dirty");
    if (next.onlyWithPipeline) params.set("pipe", "1"); else params.delete("pipe");
    if (nextSlug === null) params.delete("slug");
    else if (nextSlug) params.set("slug", nextSlug);
    setSp(params, { replace: true });
  }, [sp, setSp]);

  const setSubTab = useCallback((next: AuditSubTab) => {
    const params = new URLSearchParams(sp);
    if (next === "live") params.delete("audit");
    else params.set("audit", next);
    // Cambiar a un sub-tab distinto de "live" cierra el drawer del detalle
    // (que solo aplica a la vista de sandboxes vivos). El slug queda fuera
    // de la URL — al volver a "live" hay que seleccionar de nuevo.
    if (next !== "live") params.delete("slug");
    setSp(params, { replace: true });
  }, [sp, setSp]);

  const setViewMode = useCallback((next: ViewMode) => {
    writeStoredViewMode(VIEW_MODE_SECTION, next, VIEW_MODE_DEFAULT);
    const params = new URLSearchParams(sp);
    if (next === VIEW_MODE_DEFAULT) params.delete("ui");
    else params.set("ui", next);
    setSp(params, { replace: true });
  }, [sp, setSp]);

  // Seed inicial del ViewMode desde localStorage: mismo patrón que las otras
  // páginas con toggle. Solo en mount — después la URL manda. Escribimos `?ui=`
  // únicamente cuando el modo persistido difiere del default (`cards`).
  useEffect(() => {
    if (sp.has("ui")) return;
    const stored = readStoredViewMode(VIEW_MODE_SECTION);
    if (stored && stored !== VIEW_MODE_DEFAULT) {
      const params = new URLSearchParams(sp);
      params.set("ui", stored);
      setSp(params, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const patchFilters = useCallback((patch: Partial<Filters>) => {
    writeUrl({ ...filters, ...patch }, selectedSlug);
  }, [filters, selectedSlug, writeUrl]);

  const handleResetFilters = useCallback(() => {
    writeUrl(EMPTY_AUDIT_FILTERS, selectedSlug);
  }, [selectedSlug, writeUrl]);

  const handleSelectSlug = useCallback((slug: string) => {
    writeUrl(filters, slug);
  }, [filters, writeUrl]);

  const handleCloseDetail = useCallback(() => {
    writeUrl(filters, null);
  }, [filters, writeUrl]);

  const services = useQuery({
    queryKey: ["getListarServicesForSandbox"],
    queryFn: async () => (
      await mcp.get<ServiceLite[]>("/api/management/services")
    ).data,
    staleTime: STALE_MS,
    refetchOnMount: false,
  });

  const devsQuery = useQuery({
    queryKey: ["getListarDevsResolver"],
    queryFn: async () => (
      await mcp.get<LocalDev[]>("/api/management/devs")
    ).data,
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

  const readableServices = useMemo(
    () => (services.data ?? []).filter((s) => readableSlugs.has(s.slug)),
    [services.data, readableSlugs],
  );

  const slugsCsv = useMemo(
    () => readableServices.map((s) => s.slug).sort().join(","),
    [readableServices],
  );

  // Bulk enriquecido (FR MCP #1892): además del lease magro, viene con
  // `applied_git` + `canonical_head_sha` cuando pasamos `?enrich=git`. Con
  // eso el listado se pinta sin fan-outear un `GET /mount` por sandbox —
  // el detalle del drawer sigue haciendo el fetch single on-demand.
  const mountsQuery = useQuery({
    queryKey: ["getMountsBulk", slugsCsv, "enrich:git"],
    enabled: readableServices.length > 0,
    queryFn: async () => {
      const params: Record<string, string> = { enrich: "git" };
      if (slugsCsv) params.services = slugsCsv;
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

  const bulkBySlug = useMemo(() => {
    const map = new Map<string, MountBulkRow>();
    for (const r of mountsQuery.data?.results ?? []) {
      if (r?.service_slug) map.set(r.service_slug, r);
    }
    return map;
  }, [mountsQuery.data]);

  const featureJobsQuery = useQuery({
    queryKey: [
      "getListarFeatureJobsForSandbox",
      "active",
    ],
    queryFn: async () => (
      await mcp.get<FeatureJobsListResponse>(
        "/api/management/feature_jobs",
        { params: { limit: 100 } },
      )
    ).data,
    staleTime: 60_000,
  });

  // Feature requests con acción humana pendiente, agregado server-side por
  // scope. Se cruza contra `service.slug` para pintar el bloque "FR pendientes"
  // en cada card. `summary_by_scope` agrega todos los scopes visibles en una
  // sola query — no hace falta paralelizar por slug.
  const frPendingSummaryQuery = useQuery({
    queryKey: ["getSandboxFrPendingSummary"],
    queryFn: async () => (
      await mcp.get<PlanScopeSummaryResponse>(
        "/api/management/plans/summary_by_scope",
        { params: { awaiting_human: true, kind_in: "feature_request" } },
      )
    ).data,
    staleTime: 60_000,
    refetchOnMount: false,
  });

  const frPendingBySlug = useMemo(() => {
    const map = new Map<string, PlanScopeSummaryRow>();
    for (const row of frPendingSummaryQuery.data?.results ?? []) {
      if (row?.scope_type === "service" && row.scope_id) {
        map.set(row.scope_id, row);
      }
    }
    return map;
  }, [frPendingSummaryQuery.data]);

  const linkedFeatureJobBySlug = useMemo(() => {
    const map = new Map<string, AuditRowFeatureJob>();
    const jobs: FeatureJob[] = (featureJobsQuery.data?.feature_jobs ?? [])
      .filter(Boolean)
      .filter((j) => j.service_slug && LIVE_FEATURE_JOB_STATUSES.has(j.status));
    for (const j of jobs) {
      const slug = j.service_slug as string;
      if (!map.has(slug)) map.set(slug, toAuditRowFeatureJob(j));
    }
    return map;
  }, [featureJobsQuery.data]);

  // SSE: lo abre `SandboxPage` una vez para toda `workspace.services`;
  // acá solo leemos la cache patcheada.

  // El `mount` single ya no se fan-outea a nivel listado (FR MCP #1892 dejó
  // los campos que necesitábamos en el bulk `applied_git` + `held_by_kind`
  // + `canonical_head_sha`). Cada row se hidrata con `bulk` únicamente;
  // el drawer sigue haciendo su `getMountState` on-demand cuando el user
  // selecciona un sandbox.
  const allRows: AuditRow[] = useMemo(
    () => buildAuditRows(
      readableServices,
      bulkBySlug,
      null,
      linkedFeatureJobBySlug,
      readableSlugs,
    ),
    [readableServices, bulkBySlug, linkedFeatureJobBySlug, readableSlugs],
  );

  const resolveHolderName = useCallback((row: AuditRow): string | null => {
    const holderId = row.mount?.lease?.held_by_dev_id ?? row.bulk.held_by_dev_id ?? null;
    if (holderId == null) return null;
    return devsById.get(holderId)?.name ?? null;
  }, [devsById]);

  const filteredRows = useMemo(
    () => filterAuditRows(allRows, filters, resolveHolderName),
    [allRows, filters, resolveHolderName],
  );

  const metrics = useMemo(
    () => computeAuditMetrics(filteredRows),
    [filteredRows],
  );

  const handleRefresh = useCallback(() => {
    qc.invalidateQueries({ queryKey: ["getMountsBulk"] });
    // Invalida el `getMountState` por si el user tiene el drawer abierto —
    // el listado no lo consume, pero el detail panel sí (on-demand).
    qc.invalidateQueries({ queryKey: ["getMountState"] });
    qc.invalidateQueries({ queryKey: ["getListarFeatureJobsForSandbox"] });
    qc.invalidateQueries({ queryKey: ["getSandboxFrPendingSummary"] });
  }, [qc]);

  const selectedRow = useMemo(
    () => selectedSlug ? filteredRows.find((r) => r.service.slug === selectedSlug) ?? null : null,
    [filteredRows, selectedSlug],
  );

  const [columnVisibility, setColumnVisibility] = useState<
    TableColumnVisibility<SandboxAuditColumnKey>
  >(() => getStoredVisibility(SANDBOX_AUDIT_TABLE_ID, SANDBOX_AUDIT_COLUMNS));

  useEffect(() => {
    setColumnVisibility(
      getStoredVisibility(SANDBOX_AUDIT_TABLE_ID, SANDBOX_AUDIT_COLUMNS),
    );
  }, []);

  const handleColumnVisibilityChange = useCallback(
    (next: TableColumnVisibility<SandboxAuditColumnKey>) => {
      setColumnVisibility(next);
      setStoredVisibility(SANDBOX_AUDIT_TABLE_ID, next);
    },
    [],
  );

  // Modal local para acciones que se disparan desde los cards (request_mount
  // / create_worktree). Detail panel también las puede disparar pero para
  // este MVP quedan solo en cards — el detail sigue read-only con cross-link
  // a services view para las acciones full.
  const [modalView, setModalView] = useState<ModalView | null>(null);
  const closeModal = useCallback(() => setModalView(null), []);

  const handleRequestMount = useCallback((row: AuditRow) => {
    if (row.mount) setModalView({ kind: "request_mount", row });
  }, []);

  // Modal del plan asociado al chip "plan #N" de la columna Pipeline.
  // Reusa el PlansModal completo (misma UX que /plans o /bugs); vive acá
  // porque el chip de Sandboxes vivos no tiene otro contenedor Modal a la
  // mano.
  const [planModalView, setPlanModalView] = useState<PlansModalView>(null);
  const closePlanModal = useCallback(() => setPlanModalView(null), []);
  const handleOpenPlan = useCallback((planId: number) => {
    setPlanModalView({ kind: "detail", planId });
  }, []);

  const anyError = services.error ?? mountsQuery.error ?? featureJobsQuery.error ?? null;
  const isLoading = services.isLoading
    || (mountsQuery.isLoading && !mountsQuery.data);

  const hasActiveLiveFilters = filters.search !== ""
    || filters.onlyWithLease
    || filters.onlyAutofix
    || filters.onlyDirty
    || filters.onlyWithPipeline;

  // Adapter `AuditRow` → `ServiceRow` para reutilizar `SandboxEmptyState`
  // en el sub-tab "General" (Panorama del catálogo). `ServiceRow` espera el
  // MountBulkRow lite; el enrich completo de `MountState` no lo pide.
  const auditRowsAsServiceRows: ServiceRow[] = useMemo(
    () => filteredRows.map((row) => ({
      service: row.service,
      mount: row.bulk,
      linkedFeatureJob: row.linkedFeatureJob
        ? {
            id: row.linkedFeatureJob.id,
            plan_id: row.linkedFeatureJob.plan_id,
            status: row.linkedFeatureJob.status,
          }
        : null,
    })),
    [filteredRows],
  );

  // Click de un sandbox desde el sub-tab "General" → mover a "live" y
  // seleccionar el slug (el drawer se abre solo).
  const handleSelectFromGeneral = useCallback((slug: string) => {
    const params = new URLSearchParams(sp);
    params.delete("audit");
    params.set("slug", slug);
    setSp(params, { replace: true });
  }, [sp, setSp]);

  return (
    <div className="flex-1 min-h-0 flex flex-col h-full overflow-hidden relative">
      {/* Antes envolvía en `<Card><CardBody>`; ahora es plano para embed
          dentro del Card del contenedor (`ServicesView` o `SandboxPage`).
          El Card externo evita el nested-card y sus paddings duplicados. */}
        {/* Columna principal: KPI + view switch + sub-tabs + filtros + listado.
            Toma el ancho completo del Card; cuando hay detalle abierto,
            se le agrega `pr-[480px+p-3]` para reservar el espacio del drawer
            overlay (evita que el contenido quede tapado). En desktop la
            tabla siempre queda accesible con scroll horizontal (los anchos
            fijos de columnas fuerzan un intrinsic width mayor al available
            cuando el drawer overlaya la parte derecha). En mobile, el
            drawer ocupa todo el ancho y tapa la columna (padding-right no
            aplica en < md). */}
        <div
          className={
            "min-w-0 flex-1 min-h-0 flex flex-col gap-3 p-3 overflow-hidden "
            + "transition-[padding] duration-150 "
            + (selectedRow ? "md:pr-[calc(480px+0.75rem)]" : "")
          }
        >
          <div className="flex flex-col gap-2 flex-shrink-0">
            <div className="flex items-start justify-between gap-2">
              <div className="flex-1 min-w-0">
                <SandboxAuditKpiStrip
                  metrics={metrics}
                  isFetching={mountsQuery.isFetching || featureJobsQuery.isFetching}
                />
              </div>
              {subTab === "live" && (
                <ViewModeSwitch value={viewMode} onChange={setViewMode} />
              )}
            </div>
            <SubTabsNav value={subTab} onChange={setSubTab} />
            {subTab === "live" && (
              <div className="flex items-center gap-2 overflow-x-auto">
                <div className="flex-1 min-w-[220px]">
                  <SandboxAuditFilters
                    filters={filters}
                    onPatch={patchFilters}
                    onReset={handleResetFilters}
                    onRefresh={handleRefresh}
                    isFetching={mountsQuery.isFetching}
                  />
                </div>
                {viewMode === "table" && (
                  <div className="flex-shrink-0">
                    <TableColumnsMenu
                      columns={SANDBOX_AUDIT_COLUMNS}
                      value={columnVisibility}
                      onChange={handleColumnVisibilityChange}
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {subTab === "live" && (
            <div className="flex-1 min-h-0 overflow-x-auto overflow-y-auto">
              {anyError ? (
                <div className="p-3">
                  <ApiErrorMessage error={anyError} />
                </div>
              ) : viewMode === "table" ? (
                <SandboxAuditTable
                  rows={filteredRows}
                  devsById={devsById}
                  selectedSlug={selectedSlug}
                  onSelectSlug={handleSelectSlug}
                  isLoading={isLoading}
                  hasFilters={hasActiveLiveFilters}
                  columnVisibility={columnVisibility}
                  onOpenPlan={handleOpenPlan}
                />
              ) : (
                <SandboxAuditCards
                  rows={filteredRows}
                  devsById={devsById}
                  selectedSlug={selectedSlug}
                  onSelectSlug={handleSelectSlug}
                  onRequestMount={handleRequestMount}
                  isLoading={isLoading}
                  hasFilters={hasActiveLiveFilters}
                  onOpenPlan={handleOpenPlan}
                  frPendingBySlug={frPendingBySlug}
                />
              )}
            </div>
          )}

          {subTab === "timeline" && (
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <SandboxAuditTimeline
                slugs={readableServices.map((s) => s.slug)}
                devsById={devsById}
              />
            </div>
          )}

          {subTab === "general" && (
            <div className="flex-1 min-h-0 overflow-hidden">
              <SandboxEmptyState
                rows={auditRowsAsServiceRows}
                hasFilters={hasActiveLiveFilters}
                devsById={devsById}
                onSelectSlug={handleSelectFromGeneral}
              />
            </div>
          )}
        </div>

        {/* Drawer (absolute overlay). En desktop se posiciona a la derecha
            con ancho fijo (~480px), altura completa del CardBody, sombra
            fuerte para separación visual. En mobile toma full-screen (tapa
            la columna principal). Como es `absolute` NO empuja el flujo:
            el padding-right de la columna principal reserva el espacio
            visualmente y la tabla queda con scroll horizontal para las
            columnas que caen bajo el drawer. */}
        {selectedRow && (
          <aside
            key={selectedRow.service.slug}
            className={
              "absolute top-0 right-0 bottom-0 z-10 "
              + "bg-content1 sandbox-detail-enter "
              + "flex flex-col overflow-hidden "
              + "w-full md:w-[480px] md:border-l md:border-divider md:shadow-2xl"
            }
          >
            <SandboxAuditDetailPanel
              row={selectedRow}
              devsById={devsById}
              onClose={handleCloseDetail}
            />
          </aside>
        )}

      {modalView?.kind === "request_mount" && modalView.row.mount && (
        <RequestMountModal
          serviceSlug={modalView.row.service.slug}
          mount={modalView.row.mount}
          onClose={closeModal}
        />
      )}
      {modalView?.kind === "create_worktree" && modalView.row.mount && (
        <CreateWorktreeModal
          serviceSlug={modalView.row.service.slug}
          existingLabels={normalizeMountWorktrees(modalView.row.mount).map(
            (wt) => wt.label,
          )}
          onClose={closeModal}
        />
      )}

      <PlansModal
        view={planModalView}
        onClose={closePlanModal}
        onSetView={setPlanModalView}
      />
    </div>
  );
}

function SubTabsNav({
  value, onChange,
}: {
  value: AuditSubTab;
  onChange: (next: AuditSubTab) => void;
}) {
  return (
    <nav
      role="tablist"
      aria-label="Sub-vista del audit dashboard"
      className="flex flex-wrap gap-1 border-b border-divider"
    >
      <SubTabBtn
        active={value === "general"}
        onClick={() => onChange("general")}
        icon={<PieChart size={13} />}
      >
        General
      </SubTabBtn>
      <SubTabBtn
        active={value === "live"}
        onClick={() => onChange("live")}
        icon={<Activity size={13} />}
      >
        Sandboxes vivos
      </SubTabBtn>
      <SubTabBtn
        active={value === "timeline"}
        onClick={() => onChange("timeline")}
        icon={<ListTree size={13} />}
      >
        Timeline
      </SubTabBtn>
    </nav>
  );
}

function SubTabBtn({
  active, onClick, icon, children,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={
        "min-h-9 px-3 text-xs transition border-b-2 inline-flex items-center gap-1.5 "
        + (active
          ? "border-primary text-primary font-medium"
          : "border-transparent text-default-500 hover:text-foreground")
      }
    >
      {icon}
      {children}
    </button>
  );
}
