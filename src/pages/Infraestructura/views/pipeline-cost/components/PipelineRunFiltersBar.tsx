import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { X } from "lucide-react";
import { TableColumnsMenu } from "../../../../../components/TableColumnsMenu";
import type { TableColumnVisibility } from "../../../../../lib/tableColumns";
import {
  hasActivePipelineRunFilters,
  type PipelineRunFilters,
} from "../types/pipelineCostFilters";
import { PipelineRunAdvancedFiltersPopover } from "./PipelineRunAdvancedFiltersPopover";
import {
  PIPELINE_RUNS_COLUMNS,
  type PipelineRunColumnKey,
} from "./pipelineRunsTableColumns";

const KINDS = [
  { value: "bug", label: "Bugs" },
  { value: "feature_request", label: "Features" },
];

const OUTCOMES = [
  "merged", "ready_review", "no_fix_needed", "needs_human",
  "running", "blocked", "cancelled",
];

interface Props {
  filters: PipelineRunFilters;
  onPatch: (patch: Partial<PipelineRunFilters>) => void;
  onClear: () => void;
  visibility: TableColumnVisibility<PipelineRunColumnKey>;
  onVisibilityChange: (v: TableColumnVisibility<PipelineRunColumnKey>) => void;
}

/** Filtros de la tabla de runs.
 *
 *  Sin export XLSX (`showXlsxExport` off, por así decirlo): no fue pedido y
 *  esto es dato de costo, no de plan.
 *
 *  Los chips son toggles multi-selección que escriben CSV al param — la misma
 *  forma que consume el backend, así el querystring de la UI y el del request
 *  son legibles uno contra el otro. */
export function PipelineRunFiltersBar({
  filters, onPatch, onClear, visibility, onVisibilityChange,
}: Props) {
  const toggleIn = (list: string[], value: string): string[] =>
    list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

  const isActive = hasActivePipelineRunFilters(filters);

  return (
    <div className="flex flex-wrap items-center gap-2 min-w-0">
      <div className="flex gap-1">
        {KINDS.map((k) => (
          <FilterChip
            key={k.value}
            label={k.label}
            active={filters.kind.includes(k.value)}
            onClick={() => onPatch({ kind: toggleIn(filters.kind, k.value) })}
          />
        ))}
      </div>

      <div className="flex flex-wrap gap-1">
        {OUTCOMES.map((o) => (
          <FilterChip
            key={o}
            label={o}
            active={filters.outcome.includes(o)}
            onClick={() => onPatch({ outcome: toggleIn(filters.outcome, o) })}
          />
        ))}
      </div>

      <PipelineRunAdvancedFiltersPopover filters={filters} onPatch={onPatch} />

      <TableColumnsMenu
        columns={PIPELINE_RUNS_COLUMNS}
        value={visibility}
        onChange={onVisibilityChange}
      />

      {isActive && (
        <Button
          size="sm"
          variant="light"
          startContent={<X size={14} />}
          onPress={onClear}
        >
          Limpiar
        </Button>
      )}
    </div>
  );
}

function FilterChip({
  label, active, onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}>
      <Chip
        size="sm"
        variant={active ? "solid" : "bordered"}
        color={active ? "primary" : "default"}
        className="cursor-pointer"
      >
        {label}
      </Chip>
    </button>
  );
}
