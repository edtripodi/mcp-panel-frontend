import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Input } from "@heroui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@heroui/popover";
import { Select, SelectItem } from "@heroui/select";
import { Filter, X } from "lucide-react";
import { useMemo, useState } from "react";
import {
  FEATURE_JOB_STATUS_LABELS,
  FIX_JOB_LAST_ERROR_META,
  TRIAGE_CLASSIFICATION_LABELS,
} from "../../../api/labels";
import type { FixJobOutcome, ScopeType } from "../../../api/types";
import { SelectAssignee } from "../../../components/SelectAssignee";
import { SelectScope } from "../../../components/SelectScope";
import { SelectTeam } from "../../../components/SelectTeam";
import SelectorRangoFechas from "../../../components/SelectorRangoFechas/SelectorRangoFechas";
import { SelectSprint } from "../../Plans/components/SelectSprint";
import {
  countAdvancedActive, type PipelineJobFilters,
} from "../types/filters";

const FIX_OUTCOME_OPTIONS: { value: FixJobOutcome; label: string }[] = [
  { value: "fixed", label: "Fixed" },
  { value: "no_fix_needed", label: "No fix needed" },
  { value: "needs_human", label: "Needs human" },
  { value: "merged", label: "Merged" },
];

// Del FEATURE_JOB_STATUS_LABELS extraemos sólo los `awaiting_*` no listados
// hoy — el enum server-side canónico es `executor` (permisivo). Ofrecemos
// input libre en un select con la opción canónica; si el BE agrega más,
// se listan acá.
const AWAITING_KIND_OPTIONS: { value: string; label: string }[] = [
  { value: "executor", label: "Executor" },
];

export interface JobFiltersAdvancedPopoverProps {
  filters: PipelineJobFilters;
  onPatch: (patch: Partial<PipelineJobFilters>) => void;
  onReset: () => void;
  /** Cuáles filtros específicos por stage se muestran. Cuando el modo es
   *  "all" o multi-stage, `showFix|Triage|Feature = true` deja los 3
   *  visibles; en modo stage única, sólo el que aplica. */
  showFix?: boolean;
  showTriage?: boolean;
  showFeature?: boolean;
  /** Cuando ya hay una restricción de scope fija de la página
   *  (ej. `/bugs > Pipeline` hardcodea `frontend_project:xxx` por otro
   *  lado), se puede ocultar el SelectScope para no confundir. Default
   *  visible. */
  showScope?: boolean;
}

/** Popover con los filtros "Avanzados" del pipeline (FR MCP #1963).
 *  Complementa `JobFiltersBar` (service + status) con:
 *  - Rangos temporales (requested_at + finished_at).
 *  - Author / assignee dev + team + sprint.
 *  - Scope (type+id) — cuando aplica.
 *  - Comma-list de plan IDs (bulk).
 *  - Comma-list de last_error (chips OR).
 *  - Específicos por stage: outcome (fix), classification (triage),
 *    awaiting_kind (feature). */
export function JobFiltersAdvancedPopover({
  filters, onPatch, onReset,
  showFix = false, showTriage = false, showFeature = false,
  showScope = true,
}: JobFiltersAdvancedPopoverProps) {
  const [isOpen, setIsOpen] = useState(false);
  const activeCount = countAdvancedActive(filters);
  const showSpecific = showFix || showTriage || showFeature;

  return (
    <Popover
      isOpen={isOpen}
      onOpenChange={setIsOpen}
      placement="bottom-end"
      offset={6}
    >
      <PopoverTrigger>
        <Button
          size="sm"
          variant={activeCount > 0 ? "flat" : "bordered"}
          color={activeCount > 0 ? "primary" : "default"}
          startContent={<Filter size={14} />}
          endContent={
            activeCount > 0 ? (
              <Chip size="sm" variant="solid" color="primary" className="h-5 min-w-5 px-1.5 text-[10px]">
                {activeCount}
              </Chip>
            ) : null
          }
          aria-label="Filtros avanzados del pipeline"
        >
          Avanzado
        </Button>
      </PopoverTrigger>

      <PopoverContent className="p-4 w-[380px] max-w-[95vw] max-h-[70vh] overflow-y-auto">
        <div className="flex flex-col gap-4 w-full">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-foreground">
              Filtros avanzados
            </span>
            {activeCount > 0 && (
              <Button
                size="sm"
                variant="light"
                color="default"
                startContent={<X size={14} />}
                onPress={onReset}
              >
                Reset
              </Button>
            )}
          </div>

          <TemporalRanges filters={filters} onPatch={onPatch} />
          <PeopleAndTeamPickers filters={filters} onPatch={onPatch} />
          <SprintPicker filters={filters} onPatch={onPatch} />
          {showScope && <ScopePicker filters={filters} onPatch={onPatch} />}
          <BulkPlanIds filters={filters} onPatch={onPatch} />
          <LastErrorPicker filters={filters} onPatch={onPatch} />

          {showSpecific && (
            <div className="pt-3 border-t border-divider space-y-3">
              <p className="text-xs font-semibold text-default-500 uppercase">
                Por stage
              </p>
              {showFix && <OutcomePicker filters={filters} onPatch={onPatch} />}
              {showTriage && <ClassificationPicker filters={filters} onPatch={onPatch} />}
              {showFeature && <AwaitingKindPicker filters={filters} onPatch={onPatch} />}
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

// ---- Sub-secciones --------------------------------------------------

interface SubProps {
  filters: PipelineJobFilters;
  onPatch: (patch: Partial<PipelineJobFilters>) => void;
}

function TemporalRanges({ filters, onPatch }: SubProps) {
  return (
    <div className="space-y-3">
      <p className="text-xs font-semibold text-default-500 uppercase">
        Rangos temporales
      </p>
      <SelectorRangoFechas
        label="Encolado (requested_at)"
        desde={filters.requested_at_since ? filters.requested_at_since.slice(0, 10) : ""}
        hasta={filters.requested_at_until ? filters.requested_at_until.slice(0, 10) : ""}
        onChange={(d, h) => onPatch({
          requested_at_since: d ? `${d}T00:00:00Z` : "",
          requested_at_until: h ? `${h}T23:59:59Z` : "",
        })}
        onReset={() => onPatch({
          requested_at_since: "", requested_at_until: "",
        })}
      />
      <SelectorRangoFechas
        label="Finalizado (finished_at)"
        desde={filters.finished_at_since ? filters.finished_at_since.slice(0, 10) : ""}
        hasta={filters.finished_at_until ? filters.finished_at_until.slice(0, 10) : ""}
        onChange={(d, h) => onPatch({
          finished_at_since: d ? `${d}T00:00:00Z` : "",
          finished_at_until: h ? `${h}T23:59:59Z` : "",
        })}
        onReset={() => onPatch({
          finished_at_since: "", finished_at_until: "",
        })}
      />
    </div>
  );
}

function PeopleAndTeamPickers({ filters, onPatch }: SubProps) {
  const unassignedActive = filters.assignee_dev_email === "unassigned";
  return (
    <div className="space-y-3 pt-3 border-t border-divider">
      <p className="text-xs font-semibold text-default-500 uppercase">
        Personas
      </p>
      <SelectAssignee
        value={filters.author_dev_email}
        onChange={(email) => onPatch({ author_dev_email: email })}
        label="Creado por"
        placeholder="Buscar dev…"
      />
      <div className="space-y-1">
        <SelectAssignee
          value={unassignedActive ? "" : filters.assignee_dev_email}
          onChange={(email) => onPatch({ assignee_dev_email: email })}
          label="Asignado a"
          placeholder="Buscar dev…"
        />
        <button
          type="button"
          aria-pressed={unassignedActive}
          onClick={() => onPatch({
            assignee_dev_email: unassignedActive ? "" : "unassigned",
          })}
          className="self-start"
        >
          <Chip
            size="sm"
            variant={unassignedActive ? "solid" : "flat"}
            color={unassignedActive ? "warning" : "default"}
            className="cursor-pointer"
          >
            Sin asignar
          </Chip>
        </button>
      </div>
      <SelectTeam
        value={filters.assigned_team_role_slug}
        onChange={(slug) => onPatch({ assigned_team_role_slug: slug })}
        includeNone
        noneLabel="Todos los teams"
        label="Team asignado"
      />
    </div>
  );
}

function SprintPicker({ filters, onPatch }: SubProps) {
  const noSprintActive = filters.sprint_id === "no_sprint";
  const numericSprint = filters.sprint_id
    && filters.sprint_id !== "no_sprint"
    ? Number(filters.sprint_id) : null;
  return (
    <div className="space-y-2 pt-3 border-t border-divider">
      <p className="text-xs font-semibold text-default-500 uppercase">
        Sprint
      </p>
      <SelectSprint
        value={numericSprint}
        onChange={(id) => onPatch({ sprint_id: id != null ? String(id) : "" })}
      />
      <button
        type="button"
        aria-pressed={noSprintActive}
        onClick={() => onPatch({
          sprint_id: noSprintActive ? "" : "no_sprint",
        })}
        className="self-start"
      >
        <Chip
          size="sm"
          variant={noSprintActive ? "solid" : "flat"}
          color={noSprintActive ? "warning" : "default"}
          className="cursor-pointer"
        >
          Sin sprint
        </Chip>
      </button>
    </div>
  );
}

function ScopePicker({ filters, onPatch }: SubProps) {
  return (
    <div className="space-y-2 pt-3 border-t border-divider">
      <p className="text-xs font-semibold text-default-500 uppercase">
        Scope del plan
      </p>
      <SelectScope
        scopeType={filters.scope_type}
        scopeId={filters.scope_id}
        onChange={(next: { scope_type: ScopeType | ""; scope_id: string }) =>
          onPatch({ scope_type: next.scope_type, scope_id: next.scope_id })}
        includeNone
        noneLabel="Todos"
        label="Tipo"
      />
    </div>
  );
}

function BulkPlanIds({ filters, onPatch }: SubProps) {
  const [raw, setRaw] = useState<string>(filters.plan_ids.join(", "));
  const commit = () => {
    const parsed = raw
      .split(/[,\s]+/)
      .map((x) => Number.parseInt(x.trim(), 10))
      .filter((n) => Number.isFinite(n) && n > 0)
      .slice(0, 50);
    onPatch({ plan_ids: parsed });
  };
  return (
    <div className="space-y-2 pt-3 border-t border-divider">
      <p className="text-xs font-semibold text-default-500 uppercase">
        Lote de planes (cap 50)
      </p>
      <Input
        size="sm"
        variant="bordered"
        label="IDs separados por coma"
        placeholder="ej. 1409, 1410, 1411"
        value={raw}
        onValueChange={setRaw}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
        }}
        description={
          filters.plan_ids.length > 0
            ? `${filters.plan_ids.length} planes activos`
            : undefined
        }
      />
    </div>
  );
}

function LastErrorPicker({ filters, onPatch }: SubProps) {
  const active = new Set(filters.last_error);
  const options = useMemo(
    () => Object.entries(FIX_JOB_LAST_ERROR_META)
      .filter(([, meta]) => meta.exactFilterable)
      .map(([slug, meta]) => ({ slug, label: meta.label, color: meta.color })),
    [],
  );
  const toggle = (slug: string) => {
    const next = new Set(active);
    if (next.has(slug)) next.delete(slug);
    else next.add(slug);
    onPatch({ last_error: [...next] });
  };
  return (
    <div className="space-y-2 pt-3 border-t border-divider">
      <p className="text-xs font-semibold text-default-500 uppercase">
        Error de infra (OR)
      </p>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => {
          const isActive = active.has(o.slug);
          return (
            <button
              key={o.slug}
              type="button"
              aria-pressed={isActive}
              onClick={() => toggle(o.slug)}
            >
              <Chip
                size="sm"
                variant={isActive ? "solid" : "flat"}
                color={o.color}
                className="cursor-pointer"
              >
                {o.label}
              </Chip>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function OutcomePicker({ filters, onPatch }: SubProps) {
  return (
    <Select
      size="sm"
      variant="bordered"
      label="Outcome (fix_jobs)"
      selectedKeys={filters.outcome ? new Set([filters.outcome]) : new Set()}
      onSelectionChange={(keys) => {
        const k = Array.from(keys)[0] as FixJobOutcome | undefined;
        onPatch({ outcome: k ?? "" });
      }}
      aria-label="Filtrar fix_jobs por outcome"
    >
      <>
        <SelectItem key="">Todos</SelectItem>
        {FIX_OUTCOME_OPTIONS.map((o) => (
          <SelectItem key={o.value}>{o.label}</SelectItem>
        ))}
      </>
    </Select>
  );
}

function ClassificationPicker({ filters, onPatch }: SubProps) {
  const active = new Set(filters.classification);
  const toggle = (slug: string) => {
    const next = new Set(active);
    if (next.has(slug)) next.delete(slug);
    else next.add(slug);
    onPatch({ classification: [...next] });
  };
  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-default-500 uppercase">
        Clasificación (triage_jobs, OR)
      </p>
      <div className="flex flex-wrap gap-1.5">
        {Object.entries(TRIAGE_CLASSIFICATION_LABELS).map(([slug, label]) => {
          const isActive = active.has(slug);
          return (
            <button
              key={slug}
              type="button"
              aria-pressed={isActive}
              onClick={() => toggle(slug)}
            >
              <Chip
                size="sm"
                variant={isActive ? "solid" : "flat"}
                color={isActive ? "primary" : "default"}
                className="cursor-pointer"
              >
                {label}
              </Chip>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function AwaitingKindPicker({ filters, onPatch }: SubProps) {
  // Sombra local: el input libre queda como fallback si el enum del BE
  // crece con markers no listados.
  const labelFor = (v: string) =>
    AWAITING_KIND_OPTIONS.find((o) => o.value === v)?.label
    ?? FEATURE_JOB_STATUS_LABELS[v] ?? v;
  return (
    <Select
      size="sm"
      variant="bordered"
      label="Awaiting kind (feature_jobs)"
      selectedKeys={filters.awaiting_kind ? new Set([filters.awaiting_kind]) : new Set()}
      onSelectionChange={(keys) => {
        const k = Array.from(keys)[0] as string | undefined;
        onPatch({ awaiting_kind: k ?? "" });
      }}
      aria-label="Filtrar feature_jobs por awaiting_kind"
    >
      <>
        <SelectItem key="">Todos</SelectItem>
        {AWAITING_KIND_OPTIONS.map((o) => (
          <SelectItem key={o.value} textValue={o.label}>
            {labelFor(o.value)}
          </SelectItem>
        ))}
      </>
    </Select>
  );
}
