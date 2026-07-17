import { Button } from "@heroui/button";
import { Select, SelectItem } from "@heroui/select";
import { RotateCw, X } from "lucide-react";
import { mcp } from "../../../api/managementClient";
import type { ServiceLite } from "../../../api/types";
import { Selector } from "../../../components/Selector";
import {
  hasActiveJobFilters, type PipelineJobFilters,
} from "../types/filters";
import { JobFiltersAdvancedPopover } from "./JobFiltersAdvancedPopover";

interface ServiceItem { value: string; label: string }

export interface StatusOption { value: string; label: string }

export interface JobFiltersBarProps {
  /** Set completo de filtros. Se renderiza service + status inline;
   *  todo lo demás vive en el popover Avanzado. */
  filters: PipelineJobFilters;
  statusOptions: StatusOption[];
  onPatch: (patch: Partial<PipelineJobFilters>) => void;
  /** Limpia TODO — service, status y avanzados. */
  onReset: () => void;
  /** Refresco manual (regla congelada: sin polling). */
  onReload: () => void;
  isFetching: boolean;
  /** Prefijo para aria-labels e identidad del query de services. */
  ariaPrefix: string;
  /** Cuáles filtros específicos por stage muestra el popover. */
  showFix?: boolean;
  showTriage?: boolean;
  showFeature?: boolean;
  /** Oculta el SelectScope del popover — útil cuando la página ya
   *  hardcodea el scope por otro lado. */
  showScope?: boolean;
}

/** Barra de filtros server-side compartida por las vistas del pipeline
 *  (triage / design / feature / fix). Service + status + trigger de
 *  Avanzado + recargar/limpiar. El filtrado es 100% server-side (regla 23);
 *  los valores viajan como query params vía `filtersToServerParams`. */
export function JobFiltersBar({
  filters, statusOptions,
  onPatch, onReset, onReload, isFetching, ariaPrefix,
  showFix = false, showTriage = false, showFeature = false,
  showScope = true,
}: JobFiltersBarProps) {
  const hasFilters = hasActiveJobFilters(filters);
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
          value={filters.service_slug}
          onChange={(v) => onPatch({ service_slug: v ?? "" })}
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
            selectedKeys={filters.status ? new Set([filters.status]) : new Set()}
            onSelectionChange={(keys) => {
              const k = Array.from(keys)[0] as string | undefined;
              onPatch({ status: k ?? "" });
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
        <JobFiltersAdvancedPopover
          filters={filters}
          onPatch={onPatch}
          onReset={onReset}
          showFix={showFix}
          showTriage={showTriage}
          showFeature={showFeature}
          showScope={showScope}
        />
        {hasFilters && (
          <Button
            size="sm"
            variant="light"
            color="default"
            startContent={<X size={14} />}
            onPress={onReset}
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
