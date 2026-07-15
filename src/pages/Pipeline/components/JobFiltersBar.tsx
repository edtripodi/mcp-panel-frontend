import { Button } from "@heroui/button";
import { Select, SelectItem } from "@heroui/select";
import { RotateCw, X } from "lucide-react";
import { mcp } from "../../../api/managementClient";
import type { ServiceLite } from "../../../api/types";
import { Selector } from "../../../components/Selector";

interface ServiceItem { value: string; label: string }

export interface StatusOption { value: string; label: string }

export interface JobFiltersBarProps {
  serviceSlug: string;
  status: string;
  statusOptions: StatusOption[];
  onChangeService: (v: string) => void;
  onChangeStatus: (v: string) => void;
  /** Refresco manual (regla congelada: sin polling). */
  onReload: () => void;
  isFetching: boolean;
  /** Prefijo para aria-labels e identidad del query de services. */
  ariaPrefix: string;
}

/** Barra de filtros server-side compartida por las bandejas de /pipeline
 *  (triage / design / feature). Service + status + recargar/limpiar. El
 *  filtrado es server-side (regla 23): estos valores viajan como query
 *  params del endpoint de cada bandeja. */
export function JobFiltersBar({
  serviceSlug, status, statusOptions,
  onChangeService, onChangeStatus, onReload, isFetching, ariaPrefix,
}: JobFiltersBarProps) {
  const hasFilters = Boolean(serviceSlug || status);
  // Cuando no hay statusOptions (stage="all" — enum distinto por etapa),
  // ocultamos el dropdown y damos el ancho a Service.
  const showStatus = statusOptions.length > 0;

  return (
    <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4 md:gap-5 xl:gap-6 items-end flex-shrink-0">
      <div
        className={
          showStatus
            ? "col-span-4 md:col-span-4 xl:col-span-5"
            : "col-span-4 md:col-span-6 xl:col-span-9"
        }
      >
        <Selector<ServiceItem>
          query={{
            key: ["getListarServicesPipeline"],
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
          onChange={(v) => onChangeService(v ?? "")}
          includeNone
          noneLabel="Todos los services"
          label="Service"
          searchable
          ariaLabel={`Filtrar ${ariaPrefix} por service`}
        />
      </div>
      {showStatus && (
        <div className="col-span-4 md:col-span-2 xl:col-span-4">
          <Select
            size="sm"
            variant="bordered"
            label="Status"
            selectedKeys={status ? new Set([status]) : new Set()}
            onSelectionChange={(keys) => {
              const k = Array.from(keys)[0] as string | undefined;
              onChangeStatus(k ?? "");
            }}
            aria-label={`Filtrar ${ariaPrefix} por status`}
          >
            <>
              <SelectItem key="">Todos</SelectItem>
              {statusOptions.map((s) => (
                <SelectItem key={s.value}>{s.label}</SelectItem>
              ))}
            </>
          </Select>
        </div>
      )}
      <div className="col-span-4 md:col-span-2 xl:col-span-3 flex flex-wrap items-center justify-end gap-1">
        {hasFilters && (
          <Button
            size="sm"
            variant="light"
            color="default"
            startContent={<X size={14} />}
            onPress={() => {
              onChangeService("");
              onChangeStatus("");
            }}
          >
            Limpiar
          </Button>
        )}
        <Button
          size="sm"
          variant="flat"
          color="default"
          startContent={<RotateCw size={14} />}
          isLoading={isFetching}
          onPress={onReload}
        >
          Recargar
        </Button>
      </div>
    </div>
  );
}
