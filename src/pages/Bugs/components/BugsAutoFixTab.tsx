import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Select, SelectItem } from "@heroui/select";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, X } from "lucide-react";
import { useMemo, useState } from "react";
import { mcp } from "../../../api/managementClient";
import {
  FIX_JOB_LAST_ERROR_META, fixJobLastErrorMeta, fixJobLastErrorSlug,
} from "../../../api/labels";
import type {
  FixJob, FixJobOutcome, FixJobStatus, FixJobsListResponse, ServiceLite,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import { FixJobCard } from "../../../components/FixJobCard";
import { FixJobDetailModal } from "../../../components/FixJobDetailModal";
import { Selector } from "../../../components/Selector";
import { SelectSprint } from "../../Plans/components/SelectSprint";

const STATUS_OPTIONS: { value: FixJobStatus; label: string }[] = [
  { value: "queued", label: "En cola" },
  { value: "running", label: "Ejecutando" },
  { value: "verifying", label: "Verificando" },
  { value: "pushed", label: "Pushed" },
  { value: "failed", label: "Falló" },
  { value: "abandoned", label: "Abandonado" },
];

// FR MCP #1963 — outcome server-side sobre fix_jobs.
const OUTCOME_OPTIONS: { value: FixJobOutcome; label: string }[] = [
  { value: "fixed", label: "Fixed" },
  { value: "no_fix_needed", label: "No fix needed" },
  { value: "needs_human", label: "Needs human" },
  { value: "merged", label: "Merged" },
];

// Opciones del filtro "Error de infra": SOLO los markers `exactFilterable`
// del registry. El BE filtra `?last_error=<slug>` por valor exacto (id 2389),
// y los categorizados (`claim_for_autofix: xxx`, `reaped: xxx`) se guardan con
// sufijo → el exact-match del slug base no matchea. Hasta que el BE matchee por
// prefijo, solo ofrecemos los bare (hoy `need_login_llm`).
const LAST_ERROR_OPTIONS = Object.entries(FIX_JOB_LAST_ERROR_META)
  .filter(([, meta]) => meta.exactFilterable)
  .map(([value, meta]) => ({ value, label: meta.label }));

interface ServiceItem { value: string; label: string }

interface FiltrosState {
  serviceSlug: string;
  status: FixJobStatus | "";
  lastError: string;
  outcome: FixJobOutcome | "";
  /** String para permitir el valor especial `"no_sprint"` sin cast. */
  sprintId: string;
}

const EMPTY_FILTROS: FiltrosState = {
  serviceSlug: "", status: "", lastError: "",
  outcome: "", sprintId: "",
};

export interface BugsAutoFixTabProps {
  /** Callback al abrir un bug desde la card. Lo dispara la página
   *  contenedora para mostrar el detail en el modal global. */
  onOpenBug: (planId: number) => void;
  /** Callback al pedir reencolar un bug (icon button del card / botón del
   *  detail modal del fix_job). La página contenedora resuelve el
   *  `PlanFull` para abrir el form de re-encolado. */
  onRequeueBug: (planId: number) => void;
}

/** Tab "Auto-fix" de /bugs: lista global de corridas del bot con filtros
 *  server-side por service, status, `last_error`, `outcome` y `sprint_id`
 *  (FR MCP #1963). La ACL del backend ya recorta lo que el caller puede
 *  ver (sólo corridas sobre bugs visibles); cualquier job visible es
 *  reencolable (gate BE = read_public, id 2461). */
export function BugsAutoFixTab({
  onOpenBug, onRequeueBug,
}: BugsAutoFixTabProps) {
  const [filtros, setFiltros] = useState<FiltrosState>(EMPTY_FILTROS);
  const [selectedJob, setSelectedJob] = useState<FixJob | null>(null);

  const handleChangeFiltro = <K extends keyof FiltrosState>(
    key: K, value: FiltrosState[K],
  ) => setFiltros((prev) => ({ ...prev, [key]: value }));

  const { data, isLoading, error } = useQuery({
    queryKey: [
      "getListarFixJobsGlobal",
      filtros.serviceSlug || "any",
      filtros.status || "any",
      filtros.lastError || "any",
      filtros.outcome || "any",
      filtros.sprintId || "any",
    ],
    queryFn: async () => {
      const params: Record<string, string | number> = { limit: 50 };
      if (filtros.serviceSlug) params.service_slug = filtros.serviceSlug;
      if (filtros.status) params.status = filtros.status;
      if (filtros.lastError) params.last_error = filtros.lastError;
      if (filtros.outcome) params.outcome = filtros.outcome;
      if (filtros.sprintId) params.sprint_id = filtros.sprintId;
      return (
        await mcp.get<FixJobsListResponse>(
          "/api/management/fix_jobs",
          { params },
        )
      ).data;
    },
  });

  const jobs = (data?.fix_jobs ?? []).filter(Boolean);
  const hasFilters = Boolean(
    filtros.serviceSlug || filtros.status || filtros.lastError
    || filtros.outcome || filtros.sprintId,
  );

  const noSprintActive = filtros.sprintId === "no_sprint";
  const numericSprint = filtros.sprintId && !noSprintActive
    ? Number(filtros.sprintId) : null;

  // Resumen por `last_error` sobre la vista actual (regla 23: no filtra
  // client-side — sólo cuenta). Un chip togglea el filtro server-side sólo
  // si su marker es `exactFilterable`; los categorizados quedan como conteo
  // no clickeable hasta que el BE matchee por prefijo.
  const lastErrorCounts = useMemo(() => {
    const map = new Map<
      string,
      { slug: string; label: string; color: "warning" | "danger" | "default"; count: number; filterable: boolean }
    >();
    for (const j of jobs) {
      const slug = fixJobLastErrorSlug(j.last_error);
      if (!slug) continue;
      const meta = fixJobLastErrorMeta(j.last_error);
      if (!meta) continue;
      const entry = map.get(slug);
      if (entry) entry.count++;
      else map.set(slug, {
        slug,
        label: meta.label,
        color: meta.color,
        count: 1,
        filterable: !!FIX_JOB_LAST_ERROR_META[slug]?.exactFilterable,
      });
    }
    return [...map.values()].sort((a, b) => b.count - a.count);
  }, [jobs]);

  return (
    <div className="flex flex-col gap-4 h-full overflow-hidden">
      <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4 md:gap-5 xl:gap-6 items-end flex-shrink-0">
        <div className="col-span-4 md:col-span-4 xl:col-span-2">
          <Selector<ServiceItem>
            query={{
              key: ["getListarServicesFixJobs"],
              fn: async () => {
                const services = (
                  await mcp.get<ServiceLite[]>("/api/management/services")
                ).data;
                return (services ?? [])
                  .filter(Boolean)
                  .map((s) => ({ value: s.slug, label: s.name || s.slug }));
              },
              staleTime: 5 * 60_000,
            }}
            getKey={(i) => i.value}
            getPrimary={(i) => i.label}
            getSecondary={(i) => i.value}
            value={filtros.serviceSlug}
            onChange={(v) => handleChangeFiltro("serviceSlug", (v ?? "") as string)}
            includeNone
            noneLabel="Todos los services"
            label="Service"
            searchable
            ariaLabel="Filtrar fix_jobs por service"
          />
        </div>
        <div className="col-span-4 md:col-span-2 xl:col-span-2">
          <Select
            size="sm"
            variant="bordered"
            label="Status"
            selectedKeys={filtros.status ? new Set([filtros.status]) : new Set()}
            onSelectionChange={(keys) => {
              const k = Array.from(keys)[0] as FixJobStatus | undefined;
              handleChangeFiltro("status", k ?? "");
            }}
            aria-label="Filtrar fix_jobs por status"
          >
            <>
              <SelectItem key="">Todos</SelectItem>
              {STATUS_OPTIONS.map((s) => (
                <SelectItem key={s.value}>{s.label}</SelectItem>
              ))}
            </>
          </Select>
        </div>
        <div className="col-span-4 md:col-span-2 xl:col-span-2">
          <Select
            size="sm"
            variant="bordered"
            label="Outcome"
            selectedKeys={filtros.outcome ? new Set([filtros.outcome]) : new Set()}
            onSelectionChange={(keys) => {
              const k = Array.from(keys)[0] as FixJobOutcome | undefined;
              handleChangeFiltro("outcome", k ?? "");
            }}
            aria-label="Filtrar fix_jobs por outcome"
          >
            <>
              <SelectItem key="">Todos</SelectItem>
              {OUTCOME_OPTIONS.map((o) => (
                <SelectItem key={o.value}>{o.label}</SelectItem>
              ))}
            </>
          </Select>
        </div>
        <div className="col-span-4 md:col-span-2 xl:col-span-2">
          <Select
            size="sm"
            variant="bordered"
            label="Error de infra"
            selectedKeys={filtros.lastError ? new Set([filtros.lastError]) : new Set()}
            onSelectionChange={(keys) => {
              const k = Array.from(keys)[0] as string | undefined;
              handleChangeFiltro("lastError", k ?? "");
            }}
            aria-label="Filtrar fix_jobs por error de infra"
          >
            <>
              <SelectItem key="">Todos</SelectItem>
              {LAST_ERROR_OPTIONS.map((o) => (
                <SelectItem key={o.value}>{o.label}</SelectItem>
              ))}
            </>
          </Select>
        </div>
        <div className="col-span-4 md:col-span-4 xl:col-span-3 flex items-end gap-2">
          <div className="flex-1 min-w-0">
            <SelectSprint
              value={numericSprint}
              onChange={(id) => handleChangeFiltro(
                "sprintId", id != null ? String(id) : "",
              )}
              label="Sprint"
              description=""
            />
          </div>
          <button
            type="button"
            aria-pressed={noSprintActive}
            onClick={() => handleChangeFiltro(
              "sprintId", noSprintActive ? "" : "no_sprint",
            )}
            className="pb-1 shrink-0"
          >
            <Chip
              size="sm"
              variant={noSprintActive ? "solid" : "flat"}
              color={noSprintActive ? "warning" : "default"}
              className="cursor-pointer"
            >
              Sin sprint
            </Chip>
          </button>
        </div>
        <div className="col-span-4 md:col-span-8 xl:col-span-1 flex flex-wrap items-center justify-end">
          {hasFilters && (
            <Button
              size="sm"
              variant="light"
              color="default"
              startContent={<X size={14} />}
              onPress={() => setFiltros(EMPTY_FILTROS)}
            >
              Limpiar
            </Button>
          )}
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto">
        {isLoading ? (
          <Spinner size="sm" label="Cargando corridas del bot…" />
        ) : error ? (
          <ApiErrorMessage error={error} />
        ) : jobs.length === 0 ? (
          <p className="text-default-500 mt-2">
            {hasFilters
              ? "No hay corridas que matcheen estos filtros."
              : "No hay corridas del bot visibles para vos todavía."}
          </p>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs text-default-500">
                {jobs.length} corrida{jobs.length === 1 ? "" : "s"} — ordenadas
                por más reciente primero.
              </p>
              {lastErrorCounts.map((entry) => {
                const active = filtros.lastError === entry.slug;
                if (!entry.filterable) {
                  return (
                    <AppTooltip
                      key={entry.slug}
                      variant="action"
                      title={`${entry.count} en la vista actual. Filtro server-side no disponible para este error todavía (el BE lo guarda con detalle; pendiente match por prefijo).`}
                    >
                      <Chip
                        size="sm"
                        variant="flat"
                        color={entry.color}
                        startContent={<AlertTriangle size={12} />}
                      >
                        {entry.count} {entry.label.toLowerCase()}
                      </Chip>
                    </AppTooltip>
                  );
                }
                return (
                  <AppTooltip
                    key={entry.slug}
                    variant="action"
                    title={
                      active
                        ? "Filtro activo. Click para quitarlo."
                        : `Click para filtrar server-side por este error. ${entry.count} en la vista actual.`
                    }
                  >
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        handleChangeFiltro("lastError", active ? "" : entry.slug)
                      }
                    >
                      <Chip
                        size="sm"
                        variant={active ? "solid" : "flat"}
                        color={entry.color}
                        startContent={<AlertTriangle size={12} />}
                      >
                        {entry.count} {entry.label.toLowerCase()}
                      </Chip>
                    </button>
                  </AppTooltip>
                );
              })}
            </div>
            <ul className="space-y-3">
              {jobs.map((j) => (
                <FixJobCard
                  key={j.id}
                  job={j}
                  showServiceSlug={!filtros.serviceSlug}
                  onOpenBug={onOpenBug}
                  onOpenDetail={setSelectedJob}
                  onRequeueBug={onRequeueBug}
                />
              ))}
            </ul>
          </div>
        )}
      </div>

      <FixJobDetailModal
        job={selectedJob}
        onClose={() => setSelectedJob(null)}
        onOpenBug={(planId) => {
          setSelectedJob(null);
          onOpenBug(planId);
        }}
        onRequeueBug={(planId) => {
          setSelectedJob(null);
          onRequeueBug(planId);
        }}
      />
    </div>
  );
}
