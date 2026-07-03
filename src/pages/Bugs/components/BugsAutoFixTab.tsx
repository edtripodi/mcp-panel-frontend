import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Select, SelectItem } from "@heroui/select";
import { Spinner } from "@heroui/spinner";
import { Tooltip } from "@heroui/tooltip";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, X } from "lucide-react";
import { useMemo, useState } from "react";
import { mcp } from "../../../api/managementClient";
import {
  fixJobLastErrorMeta, isKnownFixJobLastError,
} from "../../../api/labels";
import type {
  FixJob, FixJobStatus, FixJobsListResponse, ServiceLite,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { FixJobCard } from "../../../components/FixJobCard";
import { FixJobDetailModal } from "../../../components/FixJobDetailModal";
import { Selector } from "../../../components/Selector";
import { useWorkspace } from "../../../contexts/WorkspaceContext";

const STATUS_OPTIONS: { value: FixJobStatus; label: string }[] = [
  { value: "queued", label: "En cola" },
  { value: "running", label: "Ejecutando" },
  { value: "verifying", label: "Verificando" },
  { value: "pushed", label: "Pushed" },
  { value: "failed", label: "Falló" },
  { value: "abandoned", label: "Abandonado" },
];

interface ServiceItem { value: string; label: string }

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
 *  opcionales por service y status. La ACL del backend ya recorta lo que
 *  el caller puede ver (sólo corridas sobre bugs visibles). */
export function BugsAutoFixTab({
  onOpenBug, onRequeueBug,
}: BugsAutoFixTabProps) {
  const [serviceSlug, setServiceSlug] = useState<string>("");
  const [status, setStatus] = useState<FixJobStatus | "">("");
  const [selectedJob, setSelectedJob] = useState<FixJob | null>(null);
  const { has, isAdmin } = useWorkspace();

  // Gate por scope: fix_jobs corren siempre sobre un service, así que el
  // scope efectivo es `service:<service_slug>`. Cheap check por job — la
  // capability vive en un Map en memoria (`has()` = lookup).
  const canRequeueJob = (job: FixJob) =>
    isAdmin || has("reopen_bug", { type: "service", id: job.service_slug });

  const { data, isLoading, error } = useQuery({
    queryKey: ["getListarFixJobsGlobal", serviceSlug || "any", status || "any"],
    queryFn: async () => {
      const params: Record<string, string | number> = { limit: 50 };
      if (serviceSlug) params.service_slug = serviceSlug;
      if (status) params.status = status;
      return (
        await mcp.get<FixJobsListResponse>(
          "/api/management/fix_jobs",
          { params },
        )
      ).data;
    },
  });

  const jobs = (data?.fix_jobs ?? []).filter(Boolean);
  const hasFilters = Boolean(serviceSlug || status);

  // Agregación client-side por `last_error`. NO filtra (regla 23) — solo
  // resume las corridas en la página cargada. Solo cuenta valores conocidos
  // por el registry (`isKnownFixJobLastError`) para no explotar con mensajes
  // libres del BE; los demás se ven en el chip por-card. El filtro server-side
  // por `last_error` está bloqueado hasta que el BE lo soporte (FR #1606).
  //
  // Agrupamos por meta.label (no por raw): así `claim_for_autofix: xxx` y
  // `claim_for_autofix: yyy` cuentan como un solo bucket "Claim rechazado".
  const lastErrorCounts = useMemo(() => {
    const map = new Map<string, { label: string; color: "warning" | "danger" | "default"; count: number }>();
    for (const j of jobs) {
      if (!isKnownFixJobLastError(j.last_error)) continue;
      const meta = fixJobLastErrorMeta(j.last_error);
      if (!meta) continue;
      const entry = map.get(meta.label);
      if (entry) entry.count++;
      else map.set(meta.label, { label: meta.label, color: meta.color, count: 1 });
    }
    return [...map.values()].sort((a, b) => b.count - a.count);
  }, [jobs]);

  return (
    <div className="flex flex-col gap-4 h-full overflow-hidden">
      <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4 md:gap-5 xl:gap-6 items-end flex-shrink-0">
        <div className="col-span-4 md:col-span-4 xl:col-span-5">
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
            value={serviceSlug}
            onChange={(v) => setServiceSlug((v ?? "") as string)}
            includeNone
            noneLabel="Todos los services"
            label="Service"
            searchable
            ariaLabel="Filtrar fix_jobs por service"
          />
        </div>
        <div className="col-span-4 md:col-span-3 xl:col-span-4">
          <Select
            size="sm"
            variant="bordered"
            label="Status"
            selectedKeys={status ? new Set([status]) : new Set()}
            onSelectionChange={(keys) => {
              const k = Array.from(keys)[0] as FixJobStatus | undefined;
              setStatus(k ?? "");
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
        <div className="col-span-4 md:col-span-1 xl:col-span-3 flex flex-wrap items-center justify-end">
          {hasFilters && (
            <Button
              size="sm"
              variant="light"
              color="default"
              startContent={<X size={14} />}
              onPress={() => {
                setServiceSlug("");
                setStatus("");
              }}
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
              {lastErrorCounts.map((entry) => (
                <Tooltip
                  key={entry.label}
                  content={`${entry.count} corrida${entry.count === 1 ? "" : "s"} con este error de infra en la página cargada. Filtro server-side por last_error pendiente (FR #1606 al MCP).`}
                >
                  <Chip
                    size="sm"
                    variant="flat"
                    color={entry.color}
                    startContent={<AlertTriangle size={12} />}
                  >
                    {entry.count} {entry.label.toLowerCase()}
                  </Chip>
                </Tooltip>
              ))}
            </div>
            <ul className="space-y-3">
              {jobs.map((j) => (
                <FixJobCard
                  key={j.id}
                  job={j}
                  showServiceSlug={!serviceSlug}
                  onOpenBug={onOpenBug}
                  onOpenDetail={setSelectedJob}
                  onRequeueBug={
                    canRequeueJob(j) ? onRequeueBug : undefined
                  }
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
        onRequeueBug={
          selectedJob && canRequeueJob(selectedJob)
            ? (planId) => {
              setSelectedJob(null);
              onRequeueBug(planId);
            }
            : undefined
        }
      />
    </div>
  );
}
