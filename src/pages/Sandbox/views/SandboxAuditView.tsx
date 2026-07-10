import { Card, CardBody } from "@heroui/card";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, ListTree } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { mcp } from "../../../api/managementClient";
import type {
  FeatureJob, FeatureJobsListResponse, LocalDev, MountBulkRow,
  MountsBulkResponse, MountState, ServiceLite,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { TableColumnsMenu } from "../../../components/TableColumnsMenu";
import { useWorkspace } from "../../../contexts/WorkspaceContext";
import {
  getStoredVisibility, setStoredVisibility,
  type TableColumnVisibility,
} from "../../../lib/tableColumns";
import { SandboxAuditDetailPanel } from "../components/audit/SandboxAuditDetailPanel";
import { SandboxAuditFilters } from "../components/audit/SandboxAuditFilters";
import { SandboxAuditKpiStrip } from "../components/audit/SandboxAuditKpiStrip";
import {
  SANDBOX_AUDIT_COLUMNS, SANDBOX_AUDIT_TABLE_ID,
  SandboxAuditTable, type SandboxAuditColumnKey,
} from "../components/audit/SandboxAuditTable";
import { SandboxAuditTimeline } from "../components/audit/SandboxAuditTimeline";
import { useMountsSse } from "../hooks/useMountsSse";
import {
  EMPTY_AUDIT_FILTERS, type SandboxAuditFilters as Filters,
} from "../types/auditFilters";
import { computeAuditMetrics, filterAuditRows } from "../utils/auditMetrics";
import {
  buildAuditRows, toAuditRowFeatureJob, type AuditRow,
  type AuditRowFeatureJob,
} from "../utils/auditRows";

type AuditSubTab = "live" | "timeline";

const VALID_SUB_TABS = new Set<AuditSubTab>(["live", "timeline"]);

function parseSubTab(raw: string | null): AuditSubTab {
  return raw && VALID_SUB_TABS.has(raw as AuditSubTab)
    ? (raw as AuditSubTab)
    : "live";
}

const STALE_MS = 5 * 60 * 1000;
const MOUNT_STATE_STALE_MS = 15_000;

/** Statuses de un feature_job que consideramos "vivo" (worker todavía puede
 *  estar tocando el sandbox del service). Excluye `merged` / `failed` para no
 *  pintar el cross-link cuando el pipeline ya cerró. */
const LIVE_FEATURE_JOB_STATUSES = new Set([
  "queued", "running", "awaiting_answers", "verifying", "ready_review",
  "need_human",
]);

/** Dashboard de auditoría de la infra del sandbox. Reemplaza el master-detail
 *  de jobs del pipeline (que se movió a `/bugs > Pipeline` y
 *  `/feature-requests > Pipeline`).
 *
 *  Data flow:
 *  - Catálogo `getListarServicesForSandbox` (compartido con ServicesView).
 *  - Devs `getListarDevsResolver` (compartido).
 *  - Bulk mounts `getMountsBulk` (compartido).
 *  - Full mount state por slug visible vía `useQueries<MountState>` con la
 *    misma queryKey que ServiceDetailPanel — cache compartida.
 *  - Feature jobs vivos filtrados client-side por status (mismo patrón que
 *    ServicesView, endpoint no soporta multi-status).
 *  - SSE `useMountsSse` mantiene el bulk vivo.
 *
 *  Estado UI en URL (`?slug=` para el detalle, `?q=`, `?leased/autofix/dirty/
 *  pipe=1` para los filtros) para deep-links. */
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
    setSp(params, { replace: true });
  }, [sp, setSp]);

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

  const mountsQuery = useQuery({
    queryKey: ["getMountsBulk", slugsCsv, 0],
    enabled: readableServices.length > 0,
    queryFn: async () => {
      const params: Record<string, string> = {};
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

  // Per-slug full mount state → enriquece git/worktrees/queue. `useQueries`
  // dispara N queries en paralelo (dedup via queryKey compartida con
  // ServiceDetailPanel: `["getMountState", slug]`). staleTime 15s para no
  // hammer del BE cuando hay muchos services activos.
  //
  // Solo se disparan los slugs que llegaron al bulk — así no fetcheamos
  // sandboxes que no están inicializados. `enabled` controla el kick-off por
  // slug — si el bulk todavía no llegó, quedan en pending sin fetchear.
  const mountStateQueries = useQueries({
    queries: readableServices.map((s) => ({
      queryKey: ["getMountState", s.slug],
      queryFn: async () => (
        await mcp.get<MountState>(`/api/management/services/${s.slug}/mount`)
      ).data,
      enabled: bulkBySlug.has(s.slug),
      staleTime: MOUNT_STATE_STALE_MS,
      refetchOnMount: false,
    })),
  });

  const mountBySlug = useMemo(() => {
    const map = new Map<string, MountState>();
    readableServices.forEach((s, i) => {
      const q = mountStateQueries[i];
      if (q?.data) map.set(s.slug, q.data);
    });
    return map;
  }, [mountStateQueries, readableServices]);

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

  useMountsSse(readableServices.map((s) => s.slug));

  const allRows: AuditRow[] = useMemo(
    () => buildAuditRows(
      readableServices,
      bulkBySlug,
      mountBySlug,
      linkedFeatureJobBySlug,
      readableSlugs,
    ),
    [readableServices, bulkBySlug, mountBySlug, linkedFeatureJobBySlug, readableSlugs],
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
    qc.invalidateQueries({ queryKey: ["getMountState"] });
    qc.invalidateQueries({ queryKey: ["getListarFeatureJobsForSandbox"] });
  }, [qc]);

  const selectedRow = useMemo(
    () => selectedSlug ? filteredRows.find((r) => r.service.slug === selectedSlug) ?? null : null,
    [filteredRows, selectedSlug],
  );

  // Column visibility persistida en localStorage por `SANDBOX_AUDIT_TABLE_ID`.
  // Mismo patrón que `PlansTable` / `MountHistoryTable` — regla de diseño del
  // proyecto: toda tabla del panel expone toggle de columnas.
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

  const isLoading = services.isLoading
    || (mountsQuery.isLoading && !mountsQuery.data);
  const anyError = services.error ?? mountsQuery.error ?? featureJobsQuery.error ?? null;

  return (
    <Card shadow="sm" className="flex-1 min-h-0">
      <CardBody className="flex flex-col gap-3 h-full overflow-hidden !p-3">
        <div className="flex flex-col gap-2 flex-shrink-0">
          <SandboxAuditKpiStrip
            metrics={metrics}
            isFetching={mountsQuery.isFetching || featureJobsQuery.isFetching}
          />
          <SubTabsNav value={subTab} onChange={setSubTab} />
          {/* Filtros + toggle de columnas se ocultan cuando hay detalle
              abierto: no aplican a esa vista y liberan espacio vertical. */}
          {subTab === "live" && !selectedRow && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex-1 min-w-[240px]">
                <SandboxAuditFilters
                  filters={filters}
                  onPatch={patchFilters}
                  onReset={handleResetFilters}
                  onRefresh={handleRefresh}
                  isFetching={mountsQuery.isFetching}
                />
              </div>
              <TableColumnsMenu
                columns={SANDBOX_AUDIT_COLUMNS}
                value={columnVisibility}
                onChange={handleColumnVisibilityChange}
              />
            </div>
          )}
        </div>

        {subTab === "live" && (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {anyError ? (
              <div className="p-3">
                <ApiErrorMessage error={anyError} />
              </div>
            ) : selectedRow ? (
              // Detail toma toda la altura + ancho de la sección. Cerrar
              // (botón X del header del panel) vuelve a la tabla.
              <div
                key={selectedRow.service.slug}
                className="flex-1 min-h-0 sandbox-detail-enter border border-divider rounded-md overflow-hidden flex flex-col"
              >
                <SandboxAuditDetailPanel
                  row={selectedRow}
                  devsById={devsById}
                  onClose={handleCloseDetail}
                />
              </div>
            ) : (
              <div className="flex-1 min-h-0 overflow-y-auto">
                <SandboxAuditTable
                  rows={filteredRows}
                  devsById={devsById}
                  selectedSlug={selectedSlug}
                  onSelectSlug={handleSelectSlug}
                  isLoading={isLoading}
                  hasFilters={filters.search !== ""
                    || filters.onlyWithLease
                    || filters.onlyAutofix
                    || filters.onlyDirty
                    || filters.onlyWithPipeline}
                  columnVisibility={columnVisibility}
                />
              </div>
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
      </CardBody>
    </Card>
  );
}

/** Segmented control entre "Sandboxes vivos" (tabla + detalle master-detail)
 *  y "Timeline unificado" (feed cross-sandbox de mount_events). Persiste en
 *  URL vía `?audit=timeline` (default `live` sin escribir). */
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
