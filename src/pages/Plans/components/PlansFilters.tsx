import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Input } from "@heroui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@heroui/popover";
import { Select, SelectItem } from "@heroui/select";
import { Switch } from "@heroui/switch";
import { Tooltip } from "@heroui/tooltip";
import { useQuery } from "@tanstack/react-query";
import { Filter, Search, X } from "lucide-react";
import { LocalDevAutocomplete } from "../../../components/LocalDevAutocomplete";
import { mcp } from "../../../api/managementClient";
import {
  PLAN_KIND_LABELS,
  PLAN_PRIORITY_LABELS,
  PLAN_STATUS_LABELS,
} from "../../../api/labels";
import {
  PLAN_KIND_VALUES,
  PLAN_PRIORITY_VALUES,
  PLAN_STATUS_VALUES,
  type PlanKind,
  type PlanPriority,
  type PlanStatus,
  type Team,
} from "../../../api/types";
import { hasActiveFilters, type PlansFilters } from "../types/filters";
import { ScopeFilter } from "./ScopeFilter";

export interface PlansFiltersProps {
  filters: PlansFilters;
  onPatch: (patch: Partial<PlansFilters>) => void;
  onReset: () => void;
}

/** Cantidad de filtros "avanzados" activos — para badge del botón. */
function countAdvancedActive(f: PlansFilters): number {
  let n = 0;
  if (f.status) n++;
  if (f.kinds.length > 0) n++;
  if (f.priority) n++;
  if (f.team_role_slug) n++;
  if (f.scope_type) n++;
  if (f.assignee_email) n++;
  return n;
}

/** Barra de filtros: basic (input + switches) siempre visible; advanced
 *  (status / kind / scope / assignee) en popover. Grid 4/8/12 (regla 22). */
export function PlansFilters({ filters, onPatch, onReset }: PlansFiltersProps) {
  const advancedCount = countAdvancedActive(filters);
  const showReset = hasActiveFilters(filters);

  return (
    <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4 md:gap-5 xl:gap-6 items-end">
      {/* Búsqueda — basic */}
      <div className="col-span-4 md:col-span-4 xl:col-span-5">
        <Input
          size="sm"
          variant="bordered"
          label=""
          startContent={<Search size={14} className="text-default-400" />}
          value={filters.q}
          onValueChange={(v) => onPatch({ q: v })}
          placeholder="Buscar planes por título"
          aria-label="Buscar planes por título"
        />
      </div>

      {/* Switches — basic */}
      <div className="col-span-4 md:col-span-4 xl:col-span-4 flex flex-wrap items-center gap-4">
        <Tooltip content="Sólo plans donde soy author o assignee">
          <div>
            <Switch
              size="sm"
              isSelected={filters.mine_only}
              onValueChange={(v) => onPatch({ mine_only: v })}
            >
              <span className="text-xs">Mine only</span>
            </Switch>
          </div>
        </Tooltip>
        <Tooltip content="Excluye sub-plans (parent_plan_id != null)">
          <div>
            <Switch
              size="sm"
              isSelected={filters.only_top_level}
              onValueChange={(v) => onPatch({ only_top_level: v })}
            >
              <span className="text-xs">Top-level only</span>
            </Switch>
          </div>
        </Tooltip>
      </div>

      {/* Botón avanzado + limpiar */}
      <div className="col-span-4 md:col-span-8 xl:col-span-3 flex flex-wrap items-center justify-end gap-2">
        <Popover placement="bottom-end" backdrop="opaque">
          <PopoverTrigger>
            <Button
              size="sm"
              variant="flat"
              color={advancedCount > 0 ? "primary" : "default"}
              startContent={<Filter size={14} />}
              endContent={
                advancedCount > 0 ? (
                  <Chip size="sm" variant="flat" color="primary">
                    {advancedCount}
                  </Chip>
                ) : undefined
              }
            >
              Filtros avanzados
            </Button>
          </PopoverTrigger>
          <PopoverContent className="p-4 w-[min(90vw,28rem)]">
            <AdvancedFiltersPanel filters={filters} onPatch={onPatch} />
          </PopoverContent>
        </Popover>

        {showReset && (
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
      </div>
    </div>
  );
}

// ---- Panel interno del popover de filtros avanzados ----------------

function AdvancedFiltersPanel({
  filters,
  onPatch,
}: {
  filters: PlansFilters;
  onPatch: (patch: Partial<PlansFilters>) => void;
}) {
  return (
    <div className="space-y-3 w-full">
      <p className="text-xs font-semibold text-default-500 uppercase">
        Filtros avanzados
      </p>

      <Select
        size="sm"
        variant="bordered"
        label="Estado"
        selectedKeys={filters.status ? new Set([filters.status]) : new Set()}
        onSelectionChange={(keys) => {
          const k = Array.from(keys)[0] as PlanStatus | undefined;
          onPatch({ status: k ?? "" });
        }}
        aria-label="Filtrar por estado"
      >
        <>
          <SelectItem key="">Todos</SelectItem>
          {PLAN_STATUS_VALUES.map((s) => (
            <SelectItem key={s} textValue={PLAN_STATUS_LABELS[s]}>
              {PLAN_STATUS_LABELS[s]}
            </SelectItem>
          ))}
        </>
      </Select>

      <Select
        size="sm"
        variant="bordered"
        label="Tipo"
        selectionMode="multiple"
        selectedKeys={new Set(filters.kinds)}
        onSelectionChange={(keys) => {
          const next = Array.from(keys as Iterable<string>) as PlanKind[];
          onPatch({ kinds: next });
        }}
        renderValue={(items) => (
          <div className="flex flex-wrap gap-1">
            {items.map((it) => (
              <Chip key={String(it.key)} size="sm" variant="flat">
                {PLAN_KIND_LABELS[it.key as PlanKind] ?? String(it.key)}
              </Chip>
            ))}
          </div>
        )}
        aria-label="Filtrar por tipo"
      >
        {PLAN_KIND_VALUES.map((k) => (
          <SelectItem key={k} textValue={PLAN_KIND_LABELS[k]}>
            {PLAN_KIND_LABELS[k]}
          </SelectItem>
        ))}
      </Select>

      <Select
        size="sm"
        variant="bordered"
        label="Prioridad"
        selectedKeys={
          filters.priority ? new Set([filters.priority]) : new Set()
        }
        onSelectionChange={(keys) => {
          const p = Array.from(keys)[0] as PlanPriority | undefined;
          onPatch({ priority: p ?? "" });
        }}
        aria-label="Filtrar por prioridad"
      >
        <>
          <SelectItem key="">Todas</SelectItem>
          {PLAN_PRIORITY_VALUES.map((p) => (
            <SelectItem key={p} textValue={PLAN_PRIORITY_LABELS[p]}>
              {PLAN_PRIORITY_LABELS[p]}
            </SelectItem>
          ))}
        </>
      </Select>

      <TeamRoleFilter
        value={filters.team_role_slug}
        onChange={(slug) => onPatch({ team_role_slug: slug })}
      />

      <ScopeFilter
        scopeType={filters.scope_type}
        scopeId={filters.scope_id}
        onChange={(next) => onPatch(next)}
      />

      <LocalDevAutocomplete
        value={filters.assignee_email}
        onChange={(email) => onPatch({ assignee_email: email })}
        label="Assignee"
        placeholder="Buscar dev…"
      />
    </div>
  );
}

// ---- Selector single de team_role (filtra por slug del team asignado) ----

function TeamRoleFilter({
  value,
  onChange,
}: {
  value: string;
  onChange: (slug: string) => void;
}) {
  const { data, isLoading } = useQuery({
    queryKey: ["getListarTeamsPicker"],
    queryFn: async () => (await mcp.get<Team[]>("/api/management/teams")).data,
    staleTime: 60_000,
  });
  const teams = (data ?? []).filter(Boolean);

  return (
    <Select
      size="sm"
      variant="bordered"
      label="Team asignado"
      isLoading={isLoading}
      selectedKeys={value ? new Set([value]) : new Set()}
      onSelectionChange={(keys) => {
        const k = Array.from(keys)[0] as string | undefined;
        onChange(k ?? "");
      }}
      aria-label="Filtrar por team role"
    >
      <>
        <SelectItem key="">Todos</SelectItem>
        {teams.map((t) => (
          <SelectItem key={t.slug} textValue={`${t.name} (${t.slug})`}>
            <div className="flex flex-col">
              <span className="text-sm">{t.name}</span>
              <span className="text-xs text-default-500">{t.slug}</span>
            </div>
          </SelectItem>
        ))}
      </>
    </Select>
  );
}
