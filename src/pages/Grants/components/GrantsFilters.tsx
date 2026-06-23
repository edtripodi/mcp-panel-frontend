import { Button } from "@heroui/button";
import { Switch } from "@heroui/switch";
import { RotateCcw } from "lucide-react";
import { SelectAssignee } from "../../../components/SelectAssignee";
import { SelectCapability } from "../../../components/SelectCapability";
import { SelectScope } from "../../../components/SelectScope";
import {
  hasActiveGrantsFilters, type GrantsFiltersState,
} from "../types/filters";

export interface GrantsFiltersProps {
  filters: GrantsFiltersState;
  onPatch: (patch: Partial<GrantsFiltersState>) => void;
  onReset: () => void;
}

export function GrantsFilters({
  filters, onPatch, onReset,
}: GrantsFiltersProps) {
  const active = hasActiveGrantsFilters(filters);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4">
        <div className="col-span-4 md:col-span-4 xl:col-span-4">
          <SelectAssignee
            value={filters.devEmail}
            onChange={(email) => onPatch({ devEmail: email })}
            label="Dev"
            description="Filtrar grants de un dev (requiere manage_grants)."
          />
        </div>
        <div className="col-span-4 md:col-span-4 xl:col-span-4">
          <SelectScope
            scopeType={filters.scopeType}
            scopeId={filters.scopeId}
            onChange={({ scope_type, scope_id }) =>
              onPatch({ scopeType: scope_type, scopeId: scope_id })}
            includeNone
            label="Scope"
          />
        </div>
        <div className="col-span-4 md:col-span-4 xl:col-span-4">
          <SelectCapability
            value={filters.capability}
            onChange={(v) => onPatch({ capability: v })}
            includeNone
            noneLabel="Todas"
          />
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Switch
          size="sm"
          isSelected={filters.includeExpired}
          onValueChange={(v) => onPatch({ includeExpired: v })}
        >
          <span className="text-xs">Incluir expirados</span>
        </Switch>
        <Button
          size="sm"
          variant="light"
          startContent={<RotateCcw size={14} />}
          isDisabled={!active}
          onPress={onReset}
        >
          Limpiar filtros
        </Button>
      </div>
    </div>
  );
}
