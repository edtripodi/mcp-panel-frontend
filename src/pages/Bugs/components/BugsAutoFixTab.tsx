import { Button } from "@heroui/button";
import { Select, SelectItem } from "@heroui/select";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import { useState } from "react";
import { mcp } from "../../../api/managementClient";
import type {
  FixJob, FixJobStatus, FixJobsListResponse, ServiceLite,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { FixJobCard } from "../../../components/FixJobCard";
import { FixJobDetailModal } from "../../../components/FixJobDetailModal";
import { Selector } from "../../../components/Selector";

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
}

/** Tab "Auto-fix" de /bugs: lista global de corridas del bot con filtros
 *  opcionales por service y status. La ACL del backend ya recorta lo que
 *  el caller puede ver (sólo corridas sobre bugs visibles). */
export function BugsAutoFixTab({ onOpenBug }: BugsAutoFixTabProps) {
  const [serviceSlug, setServiceSlug] = useState<string>("");
  const [status, setStatus] = useState<FixJobStatus | "">("");
  const [selectedJob, setSelectedJob] = useState<FixJob | null>(null);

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
            <p className="text-xs text-default-500">
              {jobs.length} corrida{jobs.length === 1 ? "" : "s"} — ordenadas
              por más reciente primero.
            </p>
            <ul className="space-y-3">
              {jobs.map((j) => (
                <FixJobCard
                  key={j.id}
                  job={j}
                  showServiceSlug={!serviceSlug}
                  onOpenBug={onOpenBug}
                  onOpenDetail={setSelectedJob}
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
      />
    </div>
  );
}
