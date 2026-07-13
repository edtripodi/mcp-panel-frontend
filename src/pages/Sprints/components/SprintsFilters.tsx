import { Button } from "@heroui/button";
import { Select, SelectItem } from "@heroui/select";
import { Switch } from "@heroui/switch";
import { RotateCcw } from "lucide-react";
import { SPRINT_STATUS_LABELS } from "../../../api/labels";
import type { SprintStatus } from "../../../api/types";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import { SelectScope } from "../../../components/SelectScope";
import { SelectTeam } from "../../../components/SelectTeam";
import {
  hasActiveSprintsFilters, SPRINTS_VIEW_STATUSES,
  type SprintsFiltersState,
} from "../types/filters";

export interface SprintsFiltersProps {
  filters: SprintsFiltersState;
  onPatch: (patch: Partial<SprintsFiltersState>) => void;
  onReset: () => void;
}

export function SprintsFilters({
  filters, onPatch, onReset,
}: SprintsFiltersProps) {
  const active = hasActiveSprintsFilters(filters);
  const allowedStatuses = SPRINTS_VIEW_STATUSES[filters.view];

  return (
    <div className="flex flex-wrap items-start gap-3">
      <div className="w-full md:w-40 flex-shrink-0">
        <Select
          size="sm"
          variant="bordered"
          label="Estado"
          selectedKeys={filters.status
            ? new Set([filters.status]) : new Set()}
          onSelectionChange={(keys) => {
            const k = Array.from(keys)[0] as SprintStatus | "" | undefined;
            onPatch({ status: (k ?? "") as SprintStatus | "" });
          }}
          aria-label="Estado del sprint"
        >
          <>
            <SelectItem key="">Todos</SelectItem>
            {allowedStatuses.map((s) => (
              <SelectItem key={s} textValue={SPRINT_STATUS_LABELS[s]}>
                {SPRINT_STATUS_LABELS[s]}
              </SelectItem>
            ))}
          </>
        </Select>
      </div>
      <div className="w-full md:w-56 flex-shrink-0">
        <SelectScope
          scopeType={filters.scopeType}
          scopeId={filters.scopeId}
          onChange={({ scope_type, scope_id }) =>
            onPatch({ scopeType: scope_type, scopeId: scope_id })}
          includeNone
          label="Scope"
        />
      </div>
      <div className="w-full md:w-56 flex-shrink-0">
        <SelectTeam
          value={filters.ownerTeamSlug}
          onChange={(slug) => onPatch({ ownerTeamSlug: slug })}
          includeNone
          label="Owner team"
        />
      </div>
      <div className="flex flex-wrap items-center gap-3 md:ml-auto md:pt-2">
        <AppTooltip
          variant="action"
          title="Solo sprints donde sos miembro del owner team y están activos"
          placement="top"
        >
          <div>
            <Switch
              size="sm"
              isSelected={filters.mineOnly}
              onValueChange={(v) => onPatch({ mineOnly: v })}
            >
              <span className="text-xs">Solo míos</span>
            </Switch>
          </div>
        </AppTooltip>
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
