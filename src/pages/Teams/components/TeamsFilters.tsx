import { Button } from "@heroui/button";
import { Select, SelectItem } from "@heroui/select";
import { RotateCcw } from "lucide-react";
import { useTeamKinds } from "../../../api/teamKinds";
import {
  hasActiveTeamsFilters, type TeamsFiltersState,
} from "../types/filters";

export interface TeamsFiltersProps {
  filters: TeamsFiltersState;
  onPatch: (patch: Partial<TeamsFiltersState>) => void;
  onReset: () => void;
}

export function TeamsFilters({
  filters, onPatch, onReset,
}: TeamsFiltersProps) {
  const { data: kinds } = useTeamKinds();
  const active = hasActiveTeamsFilters(filters);

  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <Select
        size="sm"
        variant="bordered"
        label="Filtrar por tipo"
        className="max-w-xs"
        selectedKeys={new Set([filters.kind])}
        onSelectionChange={(keys) => {
          const k = Array.from(keys)[0] as string | undefined;
          onPatch({ kind: k ?? "" });
        }}
        aria-label="Filtro de tipo del team"
      >
        <>
          <SelectItem key="">Todos los tipos</SelectItem>
          {(kinds ?? []).filter(Boolean).map((k) => (
            <SelectItem key={k.slug}>{k.name}</SelectItem>
          ))}
        </>
      </Select>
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
  );
}
