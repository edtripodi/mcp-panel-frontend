import { Button } from "@heroui/button";
import { Card, CardBody } from "@heroui/card";
import { Checkbox } from "@heroui/checkbox";
import { Input } from "@heroui/input";
import {
  Popover, PopoverContent, PopoverTrigger,
} from "@heroui/popover";
import { Spinner } from "@heroui/spinner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Filter, RefreshCw, Search, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { mcp } from "../../../api/managementClient";
import type {
  FeatureJob, FeatureJobsListResponse,
  LocalDev, MountBulkRow, MountsBulkResponse, ServiceLite,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { useWorkspace } from "../../../contexts/WorkspaceContext";
import { useMountsSse } from "../hooks/useMountsSse";
import { CompactServiceCard } from "../components/CompactServiceCard";
import { CreateWorktreeModal } from "../components/CreateWorktreeModal";
import { RequestMountModal } from "../components/RequestMountModal";
import type { ServiceRow } from "../components/ServiceRow";
import { ServiceDetailPanel } from "../components/ServiceDetailPanel";
import type { SandboxFilters } from "../types/filters";
import type { SandboxModalView } from "../types/modalView";

const STALE_MS = 5 * 60 * 1000;

/** Cuenta filtros avanzados (los del popover) activos. `serviceSearch` y
 *  `onlyLeased` no cuentan porque tienen su propio UI dedicado en la barra. */
function countAdvancedActive(f: SandboxFilters): number {
  return f.stackFilter ? 1 : 0;
}

function matches(s: ServiceLite, q: string): boolean {
  if (!q) return true;
  const needle = q.trim().toLowerCase();
  return (
    s.slug.toLowerCase().includes(needle)
    || s.name.toLowerCase().includes(needle)
    || (s.stack ?? "").toLowerCase().includes(needle)
    || (s.domain ?? "").toLowerCase().includes(needle)
  );
}

/** Vista principal de `/sandbox?view=services`: filtros + grid de cards +
 *  detalle. Consume `getMountsBulk` (bulk magro que reemplaza el fan-out) +
 *  catálogo de services + resolver de devs. Filtros en URL (search /
 *  stack / onlyLeased); slug seleccionado en URL para deep-links. */
export function ServicesView() {
  const [sp, setSp] = useSearchParams();
  const qc = useQueryClient();
  const { workspace } = useWorkspace();

  const filters = useMemo<SandboxFilters>(() => ({
    serviceSearch: sp.get("q") ?? "",
    stackFilter: sp.get("stack") ?? "",
    onlyLeased: sp.get("leased") === "1",
  }), [sp]);

  const selectedSlug = sp.get("slug");

  const writeUrl = useCallback((
    next: SandboxFilters,
    nextSlug: string | null | undefined,
  ) => {
    const params = new URLSearchParams(sp);
    // El toggle superior (view) se conserva. Solo tocamos las llaves de esta vista.
    if (next.serviceSearch) params.set("q", next.serviceSearch); else params.delete("q");
    if (next.stackFilter) params.set("stack", next.stackFilter); else params.delete("stack");
    if (next.onlyLeased) params.set("leased", "1"); else params.delete("leased");
    if (nextSlug) params.set("slug", nextSlug); else params.delete("slug");
    setSp(params, { replace: true });
  }, [setSp, sp]);

  const patchFilters = useCallback((patch: Partial<SandboxFilters>) => {
    writeUrl({ ...filters, ...patch }, selectedSlug);
  }, [filters, selectedSlug, writeUrl]);

  const handleSelectSlug = useCallback((slug: string) => {
    writeUrl(filters, slug);
  }, [filters, writeUrl]);

  const handleCloseDetail = useCallback(() => {
    writeUrl(filters, null);
  }, [filters, writeUrl]);

  const handleResetFilters = useCallback(() => {
    writeUrl(
      { serviceSearch: "", stackFilter: "", onlyLeased: false },
      selectedSlug,
    );
  }, [selectedSlug, writeUrl]);

  const handleRefresh = useCallback(() => {
    qc.invalidateQueries({ queryKey: ["getMountsBulk"] });
    qc.invalidateQueries({ queryKey: ["getMountState"] });
    qc.invalidateQueries({ queryKey: ["getListarServicesForSandbox"] });
    qc.invalidateQueries({ queryKey: ["getMountHistory"] });
  }, [qc]);

  const [modalView, setModalView] = useState<SandboxModalView>(null);
  const closeModal = useCallback(() => setModalView(null), []);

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

  const filteredServices = useMemo(() => {
    const all = (services.data ?? []).filter(Boolean);
    return all
      .filter((s) => readableSlugs.has(s.slug))
      .filter((s) => matches(s, filters.serviceSearch))
      .filter((s) => !filters.stackFilter || s.stack === filters.stackFilter);
  }, [
    services.data, readableSlugs,
    filters.serviceSearch, filters.stackFilter,
  ]);

  const slugsCsv = useMemo(
    () => filteredServices.map((s) => s.slug).sort().join(","),
    [filteredServices],
  );

  // Bulk endpoint del sandbox — reemplaza el fan-out N`GET /mount` (Fase 1).
  const mountsQuery = useQuery({
    queryKey: ["getMountsBulk", slugsCsv, filters.onlyLeased ? 1 : 0],
    enabled: filteredServices.length > 0,
    queryFn: async () => {
      const params: Record<string, string> = {};
      if (slugsCsv) params.services = slugsCsv;
      if (filters.onlyLeased) params.only_leased = "true";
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

  // Feature jobs activos → chip cross-link en cada card cuando corresponde.
  // 1 request global filtrado por statuses "vivos"; agrupamos client-side por
  // service_slug. Regla 23 se cumple: el filtro (status) va server-side.
  const activeFeatureJobsQuery = useQuery({
    queryKey: [
      "getListarFeatureJobsForSandbox",
      "active",
    ],
    queryFn: async () => (
      await mcp.get<FeatureJobsListResponse>(
        "/api/management/feature_jobs",
        // El endpoint no acepta un array de statuses en una request; hoy filtra
        // por 1 status. Como necesitamos "cualquier status vivo", NO mandamos
        // filter y agrupamos localmente por `status ∈ ACTIVE_SET`. Volumen
        // esperado <50; si crece, migrar a per-service query.
        { params: { limit: 100 } },
      )
    ).data,
    staleTime: 60_000,
  });

  // SSE en vivo — actualiza la cache de `getMountsBulk` sin polling. Fallback
  // silencioso a "Refrescar" manual si falla (getters + botón siguen ok).
  // Regla 1: hook custom autorizado por el plan #1765 (encapsula un stream
  // side-effect que no cabe en `useQuery`).
  useMountsSse(filteredServices.map((s) => s.slug));

  const linkedFeatureJobBySlug = useMemo(() => {
    const ACTIVE_SET = new Set<string>([
      "queued", "running", "awaiting_answers",
      "verifying", "ready_review",
    ]);
    const jobs: FeatureJob[] = (activeFeatureJobsQuery.data?.feature_jobs ?? [])
      .filter(Boolean)
      .filter((j) => j.service_slug && ACTIVE_SET.has(j.status));
    const map = new Map<string, FeatureJob>();
    for (const j of jobs) {
      // Nos quedamos con el más reciente por service — el listado del BE
      // viene ordenado más reciente primero.
      const slug = j.service_slug as string;
      if (!map.has(slug)) map.set(slug, j);
    }
    return map;
  }, [activeFeatureJobsQuery.data]);

  const rows = useMemo<ServiceRow[]>(() => {
    // Server-side ya aplicó `only_leased`; si el filtro está activo, ocultamos
    // los services que el bulk no devolvió (no forman parte del subset).
    const base = filteredServices.map<ServiceRow>((s) => {
      const linked = linkedFeatureJobBySlug.get(s.slug);
      return {
        service: s,
        mount: mountsBySlug.get(s.slug) ?? null,
        linkedFeatureJob: linked
          ? { id: linked.id, plan_id: linked.plan_id, status: linked.status }
          : null,
      };
    });
    if (!filters.onlyLeased) return base;
    return base.filter((r) => r.mount != null && r.mount.held_by_dev_id != null);
  }, [filteredServices, mountsBySlug, linkedFeatureJobBySlug, filters.onlyLeased]);

  const activeAdvanced = countAdvancedActive(filters);
  const anyActive = activeAdvanced > 0 || filters.onlyLeased || filters.serviceSearch !== "";
  const hasSelection = selectedSlug != null;

  // Auto-selección del primer service (alfabético) apenas hay data y el user
  // no eligió nada. Cubre 3 casos:
  //   1) Entrada por primera vez sin `?slug=` en URL.
  //   2) `?slug=` apunta a un service que el filtro actual excluye → saltamos
  //      al primero visible para no dejar el detalle huérfano.
  //   3) `?slug=` es de un service que dejó de existir en el catálogo.
  const desktopAutoSelect = typeof window !== "undefined"
    && window.matchMedia("(min-width: 768px)").matches;
  useEffect(() => {
    // Guard cross-view: si el toggle ya cambió a `?view=pipeline`, `ServicesView`
    // puede estar en su último render antes de desmontar. Cortamos el effect
    // para no reescribir la URL con `?slug=` cuando el user ya se fue a pipeline.
    if (sp.get("view") === "pipeline") return;
    if (rows.length === 0) return;
    const currentIsVisible = selectedSlug != null
      && rows.some((r) => r.service.slug === selectedSlug);
    if (currentIsVisible) return;
    // En mobile respetamos el flujo master-first: si el user no eligió nada,
    // le mostramos la lista antes del detalle.
    if (selectedSlug == null && !desktopAutoSelect) return;
    writeUrl(filters, rows[0].service.slug);
    // Deps: rows para actualizar cuando cambia el catálogo; selectedSlug para
    // re-evaluar tras `handleCloseDetail`; filters/writeUrl para captura fresca.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, selectedSlug]);

  const listContent = services.isLoading ? (
    <Spinner size="sm" label="Cargando services…" />
  ) : services.error ? (
    <ApiErrorMessage error={services.error} />
  ) : mountsQuery.error ? (
    <ApiErrorMessage error={mountsQuery.error} />
  ) : filteredServices.length === 0 ? (
    <p className="text-default-500 text-sm p-3">
      {anyActive
        ? "Ningún service coincide con los filtros."
        : "No hay services legibles para tu usuario."}
    </p>
  ) : mountsQuery.isLoading ? (
    <Spinner size="sm" label="Cargando estado del sandbox…" />
  ) : rows.length === 0 ? (
    <p className="text-default-500 text-sm p-3">
      No hay services con lease activo en el subset filtrado.
    </p>
  ) : (
    <ul
      role="listbox"
      aria-label="Sandbox de cada backend"
      className="flex flex-col divide-y divide-divider"
    >
      {rows.map((row) => (
        <li key={row.service.slug}>
          <CompactServiceCard
            row={row}
            isSelected={row.service.slug === selectedSlug}
            devsById={devsById}
            onClick={() => handleSelectSlug(row.service.slug)}
          />
        </li>
      ))}
    </ul>
  );

  return (
    <div className="flex flex-col gap-4 h-full min-h-0">
      <Card shadow="sm" className="flex-1 min-h-0">
        <CardBody className="flex flex-col gap-3 h-full overflow-hidden !p-3">
          {/* Filtros — se ocultan en mobile cuando hay detalle abierto para
              maximizar el área lecture del detalle. En desktop siempre se
              muestran (el sidebar los preserva). */}
          <div
            className={
              "flex flex-wrap items-center gap-2 flex-shrink-0 "
              + (hasSelection ? "hidden md:flex" : "")
            }
          >
            <Input
              size="sm"
              variant="bordered"
              placeholder="Buscar service"
              value={filters.serviceSearch}
              onValueChange={(v) => patchFilters({ serviceSearch: v })}
              startContent={<Search size={14} className="text-default-400" />}
              endContent={
                <Popover placement="bottom-end">
                  <PopoverTrigger>
                    <Button
                      size="sm"
                      isIconOnly
                      variant="light"
                      aria-label="Filtros avanzados"
                    >
                      <span className="relative inline-flex">
                        <Filter size={16} />
                        {activeAdvanced > 0 && (
                          <span
                            aria-hidden
                            className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-primary"
                          />
                        )}
                      </span>
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="p-3 min-w-[240px]">
                    <div className="flex flex-col gap-2 w-full">
                      <p className="text-xs uppercase text-default-500 font-semibold tracking-wide">
                        Stack
                      </p>
                      <Input
                        size="sm"
                        variant="bordered"
                        placeholder="ej: django, react (opcional)"
                        value={filters.stackFilter}
                        onValueChange={(v) => patchFilters({ stackFilter: v })}
                        isClearable
                        onClear={() => patchFilters({ stackFilter: "" })}
                      />
                    </div>
                  </PopoverContent>
                </Popover>
              }
              isClearable
              onClear={() => patchFilters({ serviceSearch: "" })}
              className="flex-1 min-w-[220px]"
            />
            <Checkbox
              size="sm"
              isSelected={filters.onlyLeased}
              onValueChange={(v) => patchFilters({ onlyLeased: v })}
            >
              Sólo con lease
            </Checkbox>
            {anyActive && (
              <Button
                size="sm"
                variant="light"
                startContent={<X size={14} />}
                onPress={handleResetFilters}
              >
                Limpiar
              </Button>
            )}
            <Button
              size="sm"
              variant="flat"
              startContent={<RefreshCw size={16} />}
              isLoading={mountsQuery.isFetching}
              onPress={handleRefresh}
            >
              Refrescar
            </Button>
          </div>

          {/* Layout master-detail siempre activo. Desktop (`md:`+): sidebar
              fijo 320px + panel de detalle a la derecha. Mobile: la lista
              ocupa full-width y el detalle tapa la lista cuando hay
              selección (full-screen). Fade smooth del detalle vía keyframes
              CSS (`sandbox-detail-enter`). */}
          <div className="flex-1 min-h-0 flex overflow-hidden">
            <aside
              className={
                "min-h-0 flex flex-col md:w-80 md:flex-none md:border-r md:border-divider px-2 "
                + (hasSelection ? "hidden md:flex" : "flex flex-1")
              }
              aria-label="Lista de services"
            >
              <div className="flex-1 min-h-0 overflow-y-auto">
                {listContent}
              </div>
            </aside>

            {hasSelection && (
              <div
                key={selectedSlug ?? "empty"}
                className="flex-1 min-w-0 min-h-0 sandbox-detail-enter px-2"
              >
                <ServiceDetailPanel
                  serviceSlug={selectedSlug!}
                  onClose={handleCloseDetail}
                  onRequestMount={(mount) =>
                    setModalView({ kind: "request_mount", service: mount })
                  }
                  onCreateWorktree={(mount) =>
                    setModalView({
                      kind: "create_worktree",
                      serviceSlug: mount.service_slug,
                      existingLabels: mount.worktrees,
                    })
                  }
                  onNavigateToPipeline={handleCloseDetail}
                />
              </div>
            )}
          </div>
        </CardBody>
      </Card>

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
    </div>
  );
}
