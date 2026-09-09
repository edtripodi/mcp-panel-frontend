import { Button } from "@heroui/button";
import { Spinner } from "@heroui/spinner";
import { useState } from "react";
import { ApiErrorMessage } from "../../../../../components/ApiErrorMessage";
import {
  getStoredVisibility,
  setStoredVisibility,
  type TableColumnVisibility,
} from "../../../../../lib/tableColumns";
import type {
  PipelineRunOrderBy,
} from "../../../../../api/types";
import { InfraHeaderFiltersSlot } from "../../../components/InfraFiltersSlot";
import {
  DEFAULT_PIPELINE_RUNS_PAGE_SIZE,
  usePipelineRunsList,
} from "../hooks/usePipelineRunsList";
import {
  hasActivePipelineRunFilters,
  type PipelineRunFilters,
} from "../types/pipelineCostFilters";
import { PipelineRunFiltersBar } from "./PipelineRunFiltersBar";
import { PipelineRunsTable } from "./PipelineRunsTable";
import {
  PIPELINE_RUNS_COLUMNS,
  PIPELINE_RUNS_TABLE_ID,
  type PipelineRunColumnKey,
} from "./pipelineRunsTableColumns";

const NUM_FMT = new Intl.NumberFormat("es-AR");

interface Props {
  filters: PipelineRunFilters;
  orderBy: PipelineRunOrderBy;
  page: number;
  onPatchFilters: (patch: Partial<PipelineRunFilters>) => void;
  onClearFilters: () => void;
  onOrderByChange: (o: PipelineRunOrderBy) => void;
  onPageChange: (p: number) => void;
  onOpenRun: (planId: number) => void;
}

/** Tab "Runs": bandeja paginada de tickets ejecutados por el pipeline.
 *
 *  Portea sus filtros al `InfraFiltersSlot` del header de la página **sólo
 *  cuando esta tab está montada** — el componente entero se desmonta al pasar
 *  a "Resumen", así que el porteo se apaga solo. El dashboard tiene su propio
 *  control de bucket dentro del chart y no necesita el slot. */
export function PipelineRunsTab({
  filters, orderBy, page, onPatchFilters, onClearFilters,
  onOrderByChange, onPageChange, onOpenRun,
}: Props) {
  const [visibility, setVisibility] = useState<
    TableColumnVisibility<PipelineRunColumnKey>
  >(() => getStoredVisibility(PIPELINE_RUNS_TABLE_ID, PIPELINE_RUNS_COLUMNS));

  const handleVisibility = (v: TableColumnVisibility<PipelineRunColumnKey>) => {
    setVisibility(v);
    setStoredVisibility(PIPELINE_RUNS_TABLE_ID, v);
  };

  const { data, isLoading, isPlaceholder, error } = usePipelineRunsList(
    filters,
    orderBy,
    page,
  );

  const total = data?.total ?? 0;
  const totalPages = data?.total_pages ?? 1;
  const items = data?.items ?? [];
  const from = total === 0 ? 0 : (page - 1) * DEFAULT_PIPELINE_RUNS_PAGE_SIZE + 1;
  const to = Math.min(page * DEFAULT_PIPELINE_RUNS_PAGE_SIZE, total);

  return (
    <div className="flex flex-col gap-3 min-h-0">
      <InfraHeaderFiltersSlot>
        <PipelineRunFiltersBar
          filters={filters}
          onPatch={onPatchFilters}
          onClear={onClearFilters}
          visibility={visibility}
          onVisibilityChange={handleVisibility}
        />
      </InfraHeaderFiltersSlot>

      {error != null && <ApiErrorMessage error={error} />}

      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Spinner size="sm" label="Cargando runs…" />
        </div>
      ) : (
        <>
          {items.length === 0 && error == null ? (
            <EmptyState hasFilters={hasActivePipelineRunFilters(filters)} onClear={onClearFilters} />
          ) : (
            <PipelineRunsTable
              items={items}
              visibility={visibility}
              orderBy={orderBy}
              onOrderByChange={onOrderByChange}
              onOpenRun={onOpenRun}
              isPlaceholder={isPlaceholder}
            />
          )}

          {total > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <p className="text-xs text-default-500 tabular-nums">
                Mostrando {NUM_FMT.format(from)}–{NUM_FMT.format(to)} de{" "}
                {NUM_FMT.format(total)}
                <span className="text-default-400">
                  {" "}
                  · los totales de arriba son del filtro completo, no de esta
                  página
                </span>
              </p>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="flat"
                  isDisabled={page <= 1}
                  onPress={() => onPageChange(page - 1)}
                >
                  Anterior
                </Button>
                <span className="text-xs text-default-500 tabular-nums">
                  {page} / {totalPages}
                </span>
                <Button
                  size="sm"
                  variant="flat"
                  isDisabled={page >= totalPages}
                  onPress={() => onPageChange(page + 1)}
                >
                  Siguiente
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** ⚠ `200 items: []` es **ambiguo** en este contrato: puede ser "sin
 *  resultados" o "las tablas PG-only del pipeline no están provisionadas en
 *  este entorno". El listado no distingue (el detalle sí, con su 503).
 *
 *  Heurística temporal: sin filtros activos + vacío → aviso suave; con filtros
 *  → empty-state plano. Es adivinanza, documentada como workaround hasta que
 *  llegue el FR de `pipeline_available` pedido al backend. */
function EmptyState({
  hasFilters, onClear,
}: {
  hasFilters: boolean;
  onClear: () => void;
}) {
  if (hasFilters) {
    return (
      <div className="py-12 text-center space-y-2">
        <p className="text-sm text-default-600">
          Ningún ticket coincide con estos filtros.
        </p>
        <Button size="sm" variant="flat" onPress={onClear}>
          Limpiar filtros
        </Button>
      </div>
    );
  }
  return (
    <div className="py-12 text-center space-y-1">
      <p className="text-sm text-default-600">
        No hay corridas del pipeline registradas.
      </p>
      <p className="text-xs text-default-400">
        Si esperabas ver datos, puede que las tablas del pipeline no estén
        provisionadas en este entorno.
      </p>
    </div>
  );
}
