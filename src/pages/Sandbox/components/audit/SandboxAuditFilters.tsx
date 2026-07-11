import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Input } from "@heroui/input";
import { RefreshCw, Search, X } from "lucide-react";
import {
  hasActiveAuditFilters, type SandboxAuditFilters,
} from "../../types/auditFilters";

export interface SandboxAuditFiltersProps {
  filters: SandboxAuditFilters;
  onPatch: (patch: Partial<SandboxAuditFilters>) => void;
  onReset: () => void;
  onRefresh: () => void;
  isFetching: boolean;
}

/** Barra de filtros del dashboard. Input de búsqueda + 4 chips-toggle. Cada
 *  toggle acota la tabla client-side; combinación es AND. Los chips se
 *  pintan en variant `flat` cuando están activos, `bordered` cuando no
 *  (mismo lenguaje visual que otras barras del panel). */
export function SandboxAuditFilters({
  filters, onPatch, onReset, onRefresh, isFetching,
}: SandboxAuditFiltersProps) {
  const hasFilters = hasActiveAuditFilters(filters);
  return (
    <div
      className="flex items-center gap-2 overflow-x-auto"
      // Una sola línea con scroll horizontal cuando el aside del detalle
      // achica el ancho — la búsqueda y los chip-toggles quedan siempre
      // legibles y "empujados a la izquierda".
    >
      <Input
        size="sm"
        variant="bordered"
        placeholder="Buscar por slug, branch, autor, commit…"
        value={filters.search}
        onValueChange={(v) => onPatch({ search: v })}
        startContent={<Search size={14} className="text-default-400" />}
        isClearable
        onClear={() => onPatch({ search: "" })}
        className="flex-1 min-w-[220px]"
      />

      <ToggleChip
        active={filters.onlyWithLease}
        onToggle={() => onPatch({ onlyWithLease: !filters.onlyWithLease })}
        label="Solo con lease"
      />
      <ToggleChip
        active={filters.onlyAutofix}
        onToggle={() => onPatch({ onlyAutofix: !filters.onlyAutofix })}
        label="Solo autofix"
      />
      <ToggleChip
        active={filters.onlyDirty}
        onToggle={() => onPatch({ onlyDirty: !filters.onlyDirty })}
        label="Solo dirty"
      />
      <ToggleChip
        active={filters.onlyWithPipeline}
        onToggle={() => onPatch({ onlyWithPipeline: !filters.onlyWithPipeline })}
        label="Con pipeline"
      />

      {hasFilters && (
        <Button
          size="sm"
          variant="light"
          startContent={<X size={14} />}
          onPress={onReset}
        >
          Limpiar
        </Button>
      )}

      <Button
        size="sm"
        variant="flat"
        startContent={<RefreshCw size={14} />}
        isLoading={isFetching}
        onPress={onRefresh}
      >
        Refrescar
      </Button>
    </div>
  );
}

function ToggleChip({
  active, onToggle, label,
}: {
  active: boolean;
  onToggle: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onToggle}
      className="focus:outline-none flex-shrink-0"
    >
      <Chip
        size="sm"
        variant={active ? "flat" : "bordered"}
        color={active ? "primary" : "default"}
        className="cursor-pointer whitespace-nowrap"
      >
        {label}
      </Chip>
    </button>
  );
}
