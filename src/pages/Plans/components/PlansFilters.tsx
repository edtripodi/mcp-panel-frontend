import { Autocomplete, AutocompleteItem, AutocompleteSection } from "@heroui/autocomplete";
import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Input } from "@heroui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@heroui/popover";
import { Select, SelectItem } from "@heroui/select";
import { Spinner } from "@heroui/spinner";
import { Switch } from "@heroui/switch";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import { useMutation, useQuery } from "@tanstack/react-query";
import { getLocalTimeZone, parseDate } from "@internationalized/date";
import { useEffect, useMemo, useState } from "react";
import { Download, Filter, X } from "lucide-react";
import { SearchModeSelector, type SearchMode } from "../../../components/SearchModeSelector";
import { SelectAssignee } from "../../../components/SelectAssignee";
import { SelectPrioridad } from "../../../components/SelectPrioridad";
import { SelectScope } from "../../../components/SelectScope";
import { SelectSprint } from "./SelectSprint";
import { SelectState } from "../../../components/SelectState";
import { SelectTipoPlan } from "../../../components/SelectTipoPlan";
import SelectorRangoFechas from "../../../components/SelectorRangoFechas/SelectorRangoFechas";
import { mcp } from "../../../api/managementClient";
import {
  PLAN_PENDING_KIND_COLOR, PLAN_PENDING_KIND_LABELS,
} from "../../../api/labels";
import type {
  FrontendProjectLite, PlanKind, PlanPendingKind,
  PlanScopeSummaryResponse, ServiceLite, Team,
} from "../../../api/types";
import { PLAN_PENDING_KIND_VALUES } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { useWorkspace } from "../../../contexts/WorkspaceContext";
import { hasActiveFilters, type PlansFilters } from "../types/filters";
import {
  filtersToServerParams, filtersToSummaryParams,
} from "../utils/serializeFilters";

const SEARCH_MODES: readonly SearchMode[] = ["id", "q", "slug"];
const SEARCH_MODE_LABELS: Partial<Record<SearchMode, string>> = {
  id: "ID", q: "Título", slug: "Slug",
};

// Date helpers: ISO-8601 UTC (con timestamp) ⇄ YYYY-MM-DD. El BE persiste
// full timestamps, pero SelectorRangoFechas trabaja en date-only. `since` se
// ancla al inicio del día local; `until` al final del día (inclusivo).
function isoToYmd(iso: string): string {
  if (!iso) return "";
  return iso.slice(0, 10);
}
function ymdToIsoSince(ymd: string): string {
  if (!ymd) return "";
  try {
    return parseDate(ymd).toDate(getLocalTimeZone()).toISOString();
  } catch { return ""; }
}
function ymdToIsoUntil(ymd: string): string {
  if (!ymd) return "";
  try {
    const d = parseDate(ymd).toDate(getLocalTimeZone());
    d.setHours(23, 59, 59, 999);
    return d.toISOString();
  } catch { return ""; }
}

interface ProgressLogsReportResponse {
  /** URL presigned al XLSX en S3 (TTL corto). */
  url: string;
  /** Cantidad de progress_entry exportados. */
  rows?: number;
  /** Expira en segundos. */
  expires_in?: number;
}

export interface PlansFiltersProps {
  filters: PlansFilters;
  onPatch: (patch: Partial<PlansFilters>) => void;
  onReset: () => void;
  /** Oculta el filtro "Tipo" del popover avanzado. Lo usa /bugs (donde el
   *  kind queda lockeado a 'bug'). Default true. */
  showKindFilter?: boolean;
  /** Muestra el botón "Exportar XLSX" en la barra. Default true. Se apaga en
   *  secciones que no necesitan export dedicado (ej. /feature-requests, donde
   *  el resumen por scope reemplaza al dump XLSX como resumen operativo). */
  showXlsxExport?: boolean;
  /** Habilita la tira de chips-toggle "Pendientes" (server-side por
   *  `awaiting_human` / `pending_action`). Sólo tiene sentido en secciones
   *  cuyo kind trae pipeline: `bug` y `feature_request`. Cuando `undefined`,
   *  ni la tira ni la categoría en el popover se muestran.
   *  - `kinds`: kinds a acotar en el summary del hook (matchea el
   *    `kindsOverride` de la tabla).
   *  - `cacheNamespace`: string que la página también le pasa a
   *    `PlansSummaryTable` (bugs / feature_requests / …). Sirve para
   *    aislar caches de TanStack Query por sección. */
  awaitingConfig?: { kinds: PlanKind[]; cacheNamespace: string };
  /** Layout inline (para meterlo en la misma fila que los tabs de la página).
   *  Colapsa el grid a una fila: Input + reset + export + awaiting chips. Los
   *  switches, rangos de fecha y demás filtros se anexan al popover avanzado. */
  compact?: boolean;
}

/** Cantidad de filtros "avanzados" activos — para badge del popover. Los
 *  rangos de fecha y el slug (searchMode) viven fuera del popover, así que
 *  no entran en este conteo. */
function countAdvancedActive(f: PlansFilters, includeKind: boolean): number {
  let n = 0;
  if (f.status) n++;
  if (includeKind && f.kinds.length > 0) n++;
  if (f.priority) n++;
  if (f.team_role_slug) n++;
  if (f.scope_type) n++;
  if (f.assignee_email) n++;
  if (f.sprint_id) n++;
  if (f.parent_plan_id) n++;
  if (f.pending_action) n++;
  return n;
}

// ---- Awaiting counts ------------------------------------------------
//
// Trae `awaiting_human` (total) + `awaiting_by_kind` (breakdown) desde
// `/plans/summary_by_scope`, agregado sobre todos los scopes visibles.
// Los counts se calculan sobre el pool "sin filtro de awaiting" — así
// togglear un chip no altera los otros conteos (matchea la UX de
// BugsAutoFixTab: el chip que clickeás filtra al server, los conteos
// siguen mostrando el pool total).
//
// Se ejecuta como un useQuery aparte del PlansSummaryTable (queryKey
// distinta por el filtro neutralizado). Es una request extra, pero
// staleTime 60s la mantiene barata.

interface AwaitingCounts {
  total: number;
  byKind: Record<PlanPendingKind, number>;
}

function useAwaitingCounts(
  filters: PlansFilters,
  kinds: PlanKind[],
  cacheNamespace: string,
  enabled: boolean,
): { data: AwaitingCounts | undefined; isLoading: boolean } {
  // Neutralizamos los 2 campos que estos chips controlan — así los counts
  // reflejan el pool completo y no varían al togglear una categoría.
  const baseFilters: PlansFilters = {
    ...filters,
    awaiting_human: false,
    pending_action: "",
  };
  const kindsKey = kinds.join(",");
  const query = useQuery({
    queryKey: [
      "getPlansAwaitingCounts",
      cacheNamespace,
      kindsKey,
      JSON.stringify({
        status: baseFilters.status,
        priority: baseFilters.priority,
        scope_type: baseFilters.scope_type,
        scope_id: baseFilters.scope_id,
        team_role_slug: baseFilters.team_role_slug,
        assignee_email: baseFilters.assignee_email,
        mine_only: baseFilters.mine_only,
        only_top_level: baseFilters.only_top_level,
        sprint_id: baseFilters.sprint_id,
        parent_plan_id: baseFilters.parent_plan_id,
        include_subplans: baseFilters.include_subplans,
        created_since: baseFilters.created_since,
        created_until: baseFilters.created_until,
        deadline_since: baseFilters.deadline_since,
        deadline_until: baseFilters.deadline_until,
      }),
    ],
    queryFn: async () => {
      const params = filtersToSummaryParams(baseFilters, {
        kindsOverride: kinds,
      });
      const { data } = await mcp.get<PlanScopeSummaryResponse>(
        "/api/management/plans/summary_by_scope",
        { params },
      );
      return data;
    },
    staleTime: 60_000,
    enabled,
  });

  const data = query.data;
  const counts = useMemo<AwaitingCounts | undefined>(() => {
    if (!data) return undefined;
    let total = 0;
    const byKind: Record<PlanPendingKind, number> = {
      question: 0, approval: 0, attention: 0,
    };
    for (const row of data.results) {
      total += row.awaiting_human ?? 0;
      const bk = row.awaiting_by_kind;
      if (bk) {
        byKind.question += bk.question ?? 0;
        byKind.approval += bk.approval ?? 0;
        byKind.attention += bk.attention ?? 0;
      }
    }
    return { total, byKind };
  }, [data]);

  return { data: counts, isLoading: query.isLoading };
}

const LOCK_TOOLTIP = "Filtrando por ID exacto — los demás filtros no aplican";

/** Barra de filtros: ID (#1409), búsqueda por título, switches básicos +
 *  popover de avanzados. Cuando hay `id` activo, todo lo demás queda
 *  bloqueado visualmente con Tooltip explicativo. Grid 4/8/12 (regla 22).
 *  En `compact=true` colapsa a una fila inline — pensado para meterlo en la
 *  misma fila que los view-tabs de la página; los filtros que en el grid
 *  viven fuera del popover (fechas + switches) se mudan al popover. */
export function PlansFilters({
  filters, onPatch, onReset, showKindFilter = true,
  showXlsxExport = true,
  awaitingConfig,
  compact = false,
}: PlansFiltersProps) {
  const { has } = useWorkspace();
  const advancedCount = countAdvancedActive(filters, showKindFilter);
  const showReset = hasActiveFilters(filters);
  const idLocked = filters.id !== "";
  // El endpoint de export gatea por is_admin O manage_devs global (403 si no).
  // `has` devuelve true para admin (sentinel), así que cubre ambos casos.
  const canExport = has("manage_devs");
  const awaitingEnabled = Boolean(awaitingConfig) && !idLocked;
  const awaiting = useAwaitingCounts(
    filters,
    awaitingConfig?.kinds ?? [],
    awaitingConfig?.cacheNamespace ?? "",
    awaitingEnabled,
  );

  // Modo del input combinado: ID (salto directo, numérico), Título (búsqueda
  // por texto) o Slug (selección exacta de una lista del catálogo — services
  // + frontend_projects). Default 'id'. Se reconcilia con la URL: si entra
  // un `q`/`scope_id` desde fuera (link copiado, browser back) sin `id`,
  // forzamos el modo consistente.
  const initialMode: SearchMode = filters.id
    ? "id"
    : filters.q
      ? "q"
      : (filters.scope_id && !filters.scope_type)
        ? "slug"
        : "id";
  const [searchMode, setSearchMode] = useState<SearchMode>(initialMode);
  useEffect(() => {
    if (filters.id && searchMode !== "id") setSearchMode("id");
    else if (filters.q && !filters.id && searchMode !== "q") setSearchMode("q");
    else if (filters.scope_id && !filters.scope_type && !filters.q && !filters.id
      && searchMode !== "slug") setSearchMode("slug");
  }, [filters.id, filters.q, filters.scope_id, filters.scope_type, searchMode]);

  // Valor "committed" del input (source of truth de la URL) para modos id/q.
  // El modo slug usa SlugSearchAutocomplete que gestiona su propio typeahead.
  const committedValue = searchMode === "id" ? filters.id : filters.q;

  // Estado local del input: se actualiza en cada keystroke sin arrastrar el
  // pipeline URL→useSearchParams→re-render (que bajo tipeo rápido reconcilía
  // el DOM controlado a un value prop stale y come caracteres). Se commitea
  // a la URL con Enter o al blur. Sincronizamos cuando la URL cambia por
  // afuera (browser back, deep link, reset, cambio de modo).
  const [inputText, setInputText] = useState<string>(committedValue);
  useEffect(() => {
    setInputText(committedValue);
  }, [committedValue]);

  const commitSearch = (v: string) => {
    if (searchMode === "id") onPatch({ id: v.replace(/\D/g, ""), q: "" });
    else onPatch({ q: v, id: "" });
  };

  const handleChangeMode = (mode: SearchMode) => {
    if (mode === searchMode) return;
    setSearchMode(mode);
    setInputText("");
    // Switching mode limpia los campos del modo saliente: el valor previo no
    // aplica al nuevo criterio (un ID numérico no tiene sentido como búsqueda
    // de título, ni un slug del catálogo como texto libre). `scope_id` solo
    // se limpia si viene del modo slug (no queremos pisar un scope_id fijado
    // por el SelectScope en el popover avanzado).
    const patch: Partial<PlansFilters> = { id: "", q: "" };
    if (searchMode === "slug" && !filters.scope_type) patch.scope_id = "";
    onPatch(patch);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commitSearch(inputText);
    }
  };
  const handleBlur = () => {
    if (inputText !== committedValue) commitSearch(inputText);
  };

  const hasSearchValue = searchMode === "slug"
    ? Boolean(filters.scope_id)
    : inputText !== "";
  const isDirty = searchMode !== "slug" && inputText !== committedValue;

  const handleClearSearch = () => {
    if (searchMode === "slug") {
      onPatch({ scope_id: "" });
    } else {
      setInputText("");
      onPatch({ id: "", q: "" });
    }
  };
  const handleSelectSlug = (slug: string) => {
    // El modo slug siempre limpia id/q y setea scope_id sin fijar scope_type
    // (el BE resuelve por slug puro).
    onPatch({ scope_id: slug, id: "", q: "" });
  };

  // Input compartido entre el grid y la fila compact. El endContent siempre
  // trae la X para limpiar (si corresponde) y el trigger del popover avanzado —
  // en compact ese popover suma fechas + switches (que en el grid viven fuera).
  const searchEndContent = (
    <div className="flex items-center gap-1">
      {hasSearchValue && (
        <button
          type="button"
          aria-label={searchMode === "slug" ? "Limpiar slug" : "Limpiar búsqueda"}
          onClick={handleClearSearch}
          className="text-default-400 hover:text-foreground"
        >
          <X size={14} />
        </button>
      )}
      <AdvancedFiltersIconButton
        filters={filters}
        onPatch={onPatch}
        showKindFilter={showKindFilter}
        advancedCount={advancedCount}
        idLocked={idLocked}
        includeQuickFilters={compact}
      />
    </div>
  );
  const searchStartContent = (
    <SearchModeSelector
      value={searchMode}
      onChange={handleChangeMode}
      labels={SEARCH_MODE_LABELS}
      modes={SEARCH_MODES}
    />
  );

  const searchField = searchMode === "slug" ? (
    <SlugSearchAutocomplete
      value={filters.scope_id}
      onChange={handleSelectSlug}
      startContent={searchStartContent}
      endContent={searchEndContent}
      isDisabled={idLocked}
    />
  ) : (
    <Input
      size="sm"
      variant="bordered"
      label=""
      startContent={searchStartContent}
      endContent={searchEndContent}
      value={inputText}
      onValueChange={(v) => setInputText(
        searchMode === "id" ? v.replace(/\D/g, "") : v,
      )}
      onKeyDown={handleKeyDown}
      onBlur={handleBlur}
      placeholder={searchMode === "id"
        ? "ID exacto (ej. 1409) — Enter para buscar"
        : "Buscar planes por título — Enter para aplicar"}
      inputMode={searchMode === "id" ? "numeric" : "text"}
      aria-label={searchMode === "id"
        ? "Salto directo por ID de plan"
        : "Buscar planes por título"}
      description={compact ? undefined : (isDirty
        ? "Enter o click afuera para aplicar la búsqueda"
        : undefined)}
      color={idLocked ? "primary" : isDirty ? "warning" : "default"}
    />
  );

  if (compact) {
    // Layout inline pensado para meterse pegado al borde derecho de una fila
    // que tiene los view-tabs a la izquierda. Los chips "Pendientes" y las
    // acciones (export / limpiar) vienen primero; la barra de búsqueda queda
    // al final para que caiga en el extremo derecho. En viewports estrechos
    // el `flex-wrap` deja que la fila se parta sin romper el layout.
    return (
      <div className="flex flex-wrap items-center justify-end gap-2 min-w-0">
        {awaitingConfig && (
          <AwaitingChipsRow
            filters={filters}
            onPatch={onPatch}
            counts={awaiting.data}
            isLoading={awaiting.isLoading}
            idLocked={idLocked}
            inline
          />
        )}
        {showXlsxExport && canExport && <ExportXlsxButton filters={filters} />}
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
        <div className="min-w-[220px] max-w-xs">
          {searchField}
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4 md:gap-5 xl:gap-6 items-end">
      {/* Búsqueda combinada — selector de criterio (ID / Título) en startContent,
          y en endContent: X para limpiar (cuando hay valor) + IconButton de
          filtros avanzados (Popover). Cuando el modo es ID, el campo se
          comporta como salto directo (#1409) y bloquea el resto de los
          filtros via idLocked. */}
      <div className="col-span-4 md:col-span-4 xl:col-span-4">
        {searchField}
      </div>

      {/* Switches — basic. El "Mine only" se oculta en mis-urgentes/mis-vencidos
          porque esas views ya implican mine semantics (toggle visible confundía:
          ON/OFF no cambiaba el resultado). */}
      <div className="col-span-4 md:col-span-4 xl:col-span-2 flex flex-wrap items-center gap-4">
        {filters.view !== "mine_urgent" && filters.view !== "mine_overdue" && (
          <AppTooltip
            variant="action"
            title={idLocked ? LOCK_TOOLTIP
              : "Sólo plans donde soy author o assignee"}
          >
            <div>
              <Switch
                size="sm"
                isSelected={filters.mine_only}
                onValueChange={(v) => onPatch({ mine_only: v })}
                isDisabled={idLocked}
              >
                <span className="text-xs">Mine only</span>
              </Switch>
            </div>
          </AppTooltip>
        )}
        <AppTooltip
          variant="action"
          title={idLocked ? LOCK_TOOLTIP
            : "Excluye sub-plans (parent_plan_id != null)"}
        >
          <div>
            <Switch
              size="sm"
              isSelected={filters.only_top_level}
              onValueChange={(v) => onPatch({ only_top_level: v })}
              isDisabled={idLocked}
            >
              <span className="text-xs">Top-level only</span>
            </Switch>
          </div>
        </AppTooltip>
      </div>

      {/* Rangos de fecha — antes vivían en el popover avanzado; ahora quedan
          en la barra principal porque son de uso frecuente y su altura
          desbordaba el viewport dentro del popover. */}
      <div className="col-span-2 md:col-span-4 xl:col-span-2">
        <SelectorRangoFechas
          label="Creado"
          desde={isoToYmd(filters.created_since)}
          hasta={isoToYmd(filters.created_until)}
          onChange={(desde, hasta) =>
            onPatch({
              created_since: ymdToIsoSince(desde),
              created_until: ymdToIsoUntil(hasta),
            })}
          onReset={() =>
            onPatch({ created_since: "", created_until: "" })}
        />
      </div>
      <div className="col-span-2 md:col-span-4 xl:col-span-2">
        <SelectorRangoFechas
          label="Deadline"
          desde={isoToYmd(filters.deadline_since)}
          hasta={isoToYmd(filters.deadline_until)}
          onChange={(desde, hasta) =>
            onPatch({
              deadline_since: ymdToIsoSince(desde),
              deadline_until: ymdToIsoUntil(hasta),
            })}
          onReset={() =>
            onPatch({ deadline_since: "", deadline_until: "" })}
        />
      </div>

      {/* Acciones — export (opcional) + limpiar */}
      <div className="col-span-4 md:col-span-8 xl:col-span-2 flex flex-wrap items-center justify-end gap-2">
        {showXlsxExport && canExport && <ExportXlsxButton filters={filters} />}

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

      {/* Chips server-side "Pendientes" — sólo en secciones con pipeline
          (bug / feature_request). Comparten conteos con PlansSummaryTable
          via /plans/summary_by_scope (query aparte con filtros neutralizados
          en awaiting_* para que los counts no muten al togglear). */}
      {awaitingConfig && (
        <AwaitingChipsRow
          filters={filters}
          onPatch={onPatch}
          counts={awaiting.data}
          isLoading={awaiting.isLoading}
          idLocked={idLocked}
        />
      )}
    </div>
  );
}

// ---- Chips-toggle server-side "Pendientes" --------------------------

function AwaitingChipsRow({
  filters, onPatch, counts, isLoading, idLocked, inline = false,
}: {
  filters: PlansFilters;
  onPatch: (patch: Partial<PlansFilters>) => void;
  counts: AwaitingCounts | undefined;
  isLoading: boolean;
  idLocked: boolean;
  /** `true` cuando la fila viene de la variante `compact` de PlansFilters:
   *  sacamos el `col-span-*` (no vivimos en grid), el border-top y el
   *  padding vertical — la tira queda como un chunk más de la fila inline. */
  inline?: boolean;
}) {
  const total = counts?.total ?? 0;
  const hasFilterActive = filters.awaiting_human || filters.pending_action !== "";
  // Ocultamos la tira cuando no hay nada pendiente Y no hay filtro activo
  // (evita ruido visual en scopes limpios). Si estamos cargando, mostramos
  // el skeleton al menos una vez.
  if (!isLoading && total === 0 && !hasFilterActive) {
    return null;
  }
  const toggleAll = () => {
    if (filters.awaiting_human && !filters.pending_action) {
      onPatch({ awaiting_human: false, pending_action: "" });
    } else {
      onPatch({ awaiting_human: true, pending_action: "" });
    }
  };
  const toggleKind = (kind: PlanPendingKind) => {
    if (filters.pending_action === kind) {
      onPatch({ awaiting_human: false, pending_action: "" });
    } else {
      onPatch({ awaiting_human: true, pending_action: kind });
    }
  };
  const allActive = filters.awaiting_human && !filters.pending_action;
  return (
    <div
      className={
        inline
          ? "flex flex-wrap items-center gap-2"
          : (
            "col-span-4 md:col-span-8 xl:col-span-12 flex flex-wrap items-center "
            + "gap-2 pt-2 mt-1 border-t border-divider"
          )
      }
    >
      {!inline && (
        <span className="text-[10px] uppercase tracking-wide text-default-500 font-semibold">
          Pendientes
        </span>
      )}
      {isLoading && !counts ? (
        <span className="text-xs text-default-400">Contando…</span>
      ) : (
        <>
          <AppTooltip
            variant="action"
            title={idLocked ? LOCK_TOOLTIP
              : allActive ? "Filtro activo. Click para quitarlo."
              : "Todo con acción humana pendiente"}
          >
            <button
              type="button"
              aria-pressed={allActive}
              disabled={idLocked}
              onClick={toggleAll}
            >
              <Chip
                size="sm"
                variant={allActive ? "solid" : "flat"}
                color="primary"
              >
                Todos {total}
              </Chip>
            </button>
          </AppTooltip>
          {PLAN_PENDING_KIND_VALUES.map((kind) => {
            const active = filters.pending_action === kind;
            const count = counts?.byKind[kind] ?? 0;
            return (
              <AppTooltip
                key={kind}
                variant="action"
                title={idLocked ? LOCK_TOOLTIP
                  : active ? "Filtro activo. Click para quitarlo."
                  : `${PLAN_PENDING_KIND_LABELS[kind]}: ${count}`}
              >
                <button
                  type="button"
                  aria-pressed={active}
                  disabled={idLocked}
                  onClick={() => toggleKind(kind)}
                >
                  <Chip
                    size="sm"
                    variant={active ? "solid" : "flat"}
                    color={PLAN_PENDING_KIND_COLOR[kind]}
                  >
                    {PLAN_PENDING_KIND_LABELS[kind]} {count}
                  </Chip>
                </button>
              </AppTooltip>
            );
          })}
        </>
      )}
    </div>
  );
}

// ---- Icon Button de filtros avanzados (endContent del Input) ----------

function AdvancedFiltersIconButton({
  filters, onPatch, showKindFilter, advancedCount, idLocked,
  includeQuickFilters = false,
}: {
  filters: PlansFilters;
  onPatch: (patch: Partial<PlansFilters>) => void;
  showKindFilter: boolean;
  advancedCount: number;
  idLocked: boolean;
  /** En modo compact, mete fechas + switches al tope del popover — en el
   *  grid esos filtros viven fuera del popover y esto queda en false. */
  includeQuickFilters?: boolean;
}) {
  const hasActive = advancedCount > 0;
  const tooltipContent = idLocked
    ? LOCK_TOOLTIP
    : hasActive
      ? `Filtros avanzados (${advancedCount} activo${advancedCount === 1 ? "" : "s"})`
      : "Filtros avanzados";

  return (
    <Popover placement="bottom-end" backdrop="opaque">
      <AppTooltip variant="action" title={tooltipContent}>
        <div className="inline-flex">
          <PopoverTrigger>
            <button
              type="button"
              aria-label={tooltipContent}
              disabled={idLocked}
              className={
                "relative inline-flex items-center justify-center min-w-6 h-6 "
                + "rounded-md transition "
                + (idLocked
                  ? "text-default-300 cursor-not-allowed"
                  : hasActive
                    ? "text-primary hover:bg-primary-50"
                    : "text-default-400 hover:text-foreground hover:bg-default-100")
              }
            >
              <Filter size={14} />
              {hasActive && (
                <span
                  className={
                    "absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full "
                    + "bg-primary text-primary-foreground text-[10px] "
                    + "font-semibold flex items-center justify-center"
                  }
                >
                  {advancedCount}
                </span>
              )}
            </button>
          </PopoverTrigger>
        </div>
      </AppTooltip>
      <PopoverContent className="p-0 w-[min(90vw,32rem)]">
        <div className="p-4 max-h-[calc(100vh-8rem)] overflow-y-auto w-full">
          <AdvancedFiltersPanel
            filters={filters}
            onPatch={onPatch}
            showKindFilter={showKindFilter}
            includeQuickFilters={includeQuickFilters}
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}

// ---- Export XLSX (progress-logs) ------------------------------------

function ExportXlsxButton({ filters }: { filters: PlansFilters }) {
  // El Popover (no-controlado) abre al presionar el botón y muestra el
  // progreso y, al terminar, el link de descarga. NO abrimos la pestaña con
  // window.open en onSuccess — al vivir en un callback async (fuera del gesto
  // de click) los navegadores lo bloquean como popup. En su lugar renderizamos
  // un ancla real que el usuario cliquea: ese sí es gesto directo, nunca se
  // bloquea, y de paso el enlace presigned queda visible/reintentable.
  const exportReport = useMutation({
    mutationFn: async () => {
      // El body acepta los mismos filtros que /plans para acotar el export.
      // Si el endpoint los ignora, el server hace dump completo (fine).
      // Saco page/page_size porque el export no pagina (es un dump).
      const { page: _page, page_size: _page_size, ...body } =
        filtersToServerParams(filters, { page: 1, page_size: 1 });
      return (
        await mcp.post<ProgressLogsReportResponse>(
          "/api/management/reports/progress-logs", body,
        )
      ).data;
    },
  });

  const res = exportReport.data;
  const expiresLabel = typeof res?.expires_in === "number"
    ? `El enlace expira en ~${Math.max(1, Math.round(res.expires_in / 60))} min.`
    : "El enlace expira en unos minutos.";

  return (
    <Popover placement="bottom-end">
      <PopoverTrigger>
        <Button
          size="sm"
          variant="flat"
          color="default"
          startContent={<Download size={14} />}
          isLoading={exportReport.isPending}
          onPress={() => exportReport.mutate()}
        >
          Exportar XLSX
        </Button>
      </PopoverTrigger>
      <PopoverContent className="p-3 max-w-sm">
        {exportReport.isPending && (
          <div className="flex items-center gap-2 text-sm text-default-500">
            <Spinner size="sm" />
            Generando XLSX…
          </div>
        )}

        {exportReport.isError && <ApiErrorMessage error={exportReport.error} />}

        {exportReport.isSuccess && res?.url && (
          <div className="flex flex-col items-start gap-2">
            <p className="text-sm text-foreground">
              Reporte listo
              {typeof res.rows === "number" ? ` · ${res.rows} avances` : ""}.
            </p>
            <Button
              as="a"
              href={res.url}
              target="_blank"
              rel="noopener noreferrer"
              size="sm"
              color="primary"
              variant="flat"
              startContent={<Download size={14} />}
            >
              Descargar XLSX
            </Button>
            <p className="text-xs text-default-400">{expiresLabel}</p>
          </div>
        )}

        {exportReport.isSuccess && !res?.url && (
          <p className="text-sm text-default-500">
            El reporte se generó pero no devolvió enlace de descarga.
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}

// ---- Panel interno del popover de filtros avanzados ----------------

function AdvancedFiltersPanel({
  filters,
  onPatch,
  showKindFilter,
  includeQuickFilters = false,
}: {
  filters: PlansFilters;
  onPatch: (patch: Partial<PlansFilters>) => void;
  showKindFilter: boolean;
  /** Cuando la barra corre en `compact`, los filtros que en el grid viven
   *  fuera del popover (rangos de fecha + switches) se mudan acá al tope. */
  includeQuickFilters?: boolean;
}) {
  const idLocked = filters.id !== "";
  return (
    <div className="space-y-3 w-full">
      {includeQuickFilters && (
        <div className="space-y-3 pb-3 border-b border-divider">
          <div className="grid grid-cols-2 gap-2">
            <SelectorRangoFechas
              label="Creado"
              desde={isoToYmd(filters.created_since)}
              hasta={isoToYmd(filters.created_until)}
              onChange={(desde, hasta) =>
                onPatch({
                  created_since: ymdToIsoSince(desde),
                  created_until: ymdToIsoUntil(hasta),
                })}
              onReset={() =>
                onPatch({ created_since: "", created_until: "" })}
            />
            <SelectorRangoFechas
              label="Deadline"
              desde={isoToYmd(filters.deadline_since)}
              hasta={isoToYmd(filters.deadline_until)}
              onChange={(desde, hasta) =>
                onPatch({
                  deadline_since: ymdToIsoSince(desde),
                  deadline_until: ymdToIsoUntil(hasta),
                })}
              onReset={() =>
                onPatch({ deadline_since: "", deadline_until: "" })}
            />
          </div>
          <div className="flex flex-wrap items-center gap-4">
            {filters.view !== "mine_urgent" && filters.view !== "mine_overdue" && (
              <Switch
                size="sm"
                isSelected={filters.mine_only}
                onValueChange={(v) => onPatch({ mine_only: v })}
                isDisabled={idLocked}
              >
                <span className="text-xs">Mine only</span>
              </Switch>
            )}
            <Switch
              size="sm"
              isSelected={filters.only_top_level}
              onValueChange={(v) => onPatch({ only_top_level: v })}
              isDisabled={idLocked}
            >
              <span className="text-xs">Top-level only</span>
            </Switch>
          </div>
        </div>
      )}

      <p className="text-xs font-semibold text-default-500 uppercase">
        Filtros avanzados
      </p>

      <SelectState
        value={filters.status}
        onChange={(s) => onPatch({ status: s })}
        includeNone
        noneLabel="Todos"
        ariaLabel="Filtrar por estado"
      />

      {showKindFilter && (
        <SelectTipoPlan
          multi
          label="Tipo"
          value={filters.kinds}
          onChange={(next) => onPatch({ kinds: next })}
          ariaLabel="Filtrar por tipo"
          hiddenKinds={["bug", "directive", "feature_request"]}
        />
      )}

      <SelectPrioridad
        value={filters.priority}
        onChange={(p) => onPatch({ priority: p })}
        includeNone
        noneLabel="Todas"
        ariaLabel="Filtrar por prioridad"
      />

      <Select
        size="sm"
        variant="bordered"
        label="Categoría pendiente"
        description="Sólo aplica a bug/feature_request. Setear implica awaiting_human=true."
        selectedKeys={filters.pending_action
          ? new Set([filters.pending_action]) : new Set()}
        onSelectionChange={(keys) => {
          const k = Array.from(keys)[0] as PlanPendingKind | undefined;
          if (k) {
            onPatch({ awaiting_human: true, pending_action: k });
          } else {
            onPatch({ pending_action: "" });
          }
        }}
        aria-label="Filtrar por categoría de acción pendiente"
      >
        <>
          <SelectItem key="">Todas</SelectItem>
          <SelectItem key="question">Preguntas</SelectItem>
          <SelectItem key="approval">Aprobaciones</SelectItem>
          <SelectItem key="attention">Atención</SelectItem>
        </>
      </Select>

      <TeamRoleFilter
        value={filters.team_role_slug}
        onChange={(slug) => onPatch({ team_role_slug: slug })}
      />

      <SelectScope
        scopeType={filters.scope_type}
        scopeId={filters.scope_id}
        onChange={(next) => onPatch(next)}
      />

      <SelectAssignee
        value={filters.assignee_email}
        onChange={(email) => onPatch({ assignee_email: email })}
        label="Assignee"
        placeholder="Buscar dev…"
      />

      <div className="pt-3 border-t border-divider space-y-3">
        <p className="text-xs font-semibold text-default-500 uppercase">
          Sprint y jerarquía
        </p>

        <SelectSprint
          value={filters.sprint_id ? Number(filters.sprint_id) : null}
          onChange={(id) => onPatch({ sprint_id: id ? String(id) : "" })}
        />

        <div className="grid grid-cols-2 gap-2 items-end">
          <Input
            size="sm"
            variant="bordered"
            label="Parent plan #"
            type="number"
            inputMode="numeric"
            value={filters.parent_plan_id}
            onValueChange={(v) =>
              onPatch({ parent_plan_id: v.replace(/\D/g, "") })}
            description="ID del plan padre"
            aria-label="Filtrar por parent plan id"
          />
          <AppTooltip
            variant="action"
            title="Incluye descendientes recursivos del parent"
          >
            <div className="pb-2">
              <Switch
                size="sm"
                isSelected={filters.include_subplans}
                isDisabled={!filters.parent_plan_id}
                onValueChange={(v) => onPatch({ include_subplans: v })}
              >
                <span className="text-xs">Subplans recursivos</span>
              </Switch>
            </div>
          </AppTooltip>
        </div>
      </div>

    </div>
  );
}

// ---- Autocomplete del modo "slug": lista combinada del catálogo ------
//
// Muestra services + frontend_projects agrupados en secciones. `key` del item
// es el slug; se envía al backend como `scope_id` sin fijar `scope_type`, lo
// cual el BE resuelve como filtro puro por slug. Regla 24 (CLAUDE.md):
// isVirtualized={false} para evitar bug de superposición con description +
// section.

interface SlugCatalogItem {
  slug: string;
  name: string;
  kind: "service" | "frontend_project";
}

function SlugSearchAutocomplete({
  value, onChange,
  startContent, endContent,
  isDisabled,
}: {
  value: string;
  onChange: (slug: string) => void;
  startContent: React.ReactNode;
  endContent: React.ReactNode;
  isDisabled?: boolean;
}) {
  const servicesQ = useQuery({
    queryKey: ["getListarServicesPicker"],
    queryFn: async () => (
      await mcp.get<ServiceLite[]>("/api/management/services")
    ).data,
    staleTime: 60_000,
  });
  const projectsQ = useQuery({
    queryKey: ["getListarFrontendProjectsPicker"],
    queryFn: async () => (
      await mcp.get<FrontendProjectLite[]>("/api/management/frontend_projects")
    ).data,
    staleTime: 60_000,
  });

  const services = useMemo<SlugCatalogItem[]>(
    () => (servicesQ.data ?? [])
      .filter(Boolean)
      .map((s) => ({ slug: s.slug, name: s.name, kind: "service" as const }))
      .sort((a, b) => a.slug.localeCompare(b.slug)),
    [servicesQ.data],
  );
  const projects = useMemo<SlugCatalogItem[]>(
    () => (projectsQ.data ?? [])
      .filter(Boolean)
      .map((p) => ({
        slug: p.slug, name: p.name, kind: "frontend_project" as const,
      }))
      .sort((a, b) => a.slug.localeCompare(b.slug)),
    [projectsQ.data],
  );

  const isLoading = servicesQ.isLoading || projectsQ.isLoading;
  const error = servicesQ.error ?? projectsQ.error;

  return (
    <>
      <Autocomplete
        size="sm"
        variant="bordered"
        label=""
        aria-label="Filtrar por slug del catálogo"
        placeholder="Elegir slug del catálogo"
        isLoading={isLoading}
        isDisabled={isDisabled}
        isVirtualized={false}
        selectedKey={value || null}
        onSelectionChange={(key) => onChange(key ? String(key) : "")}
        startContent={startContent}
        endContent={endContent}
      >
        <AutocompleteSection title="Servicios (backend)">
          {services.map((it) => (
            <AutocompleteItem
              key={it.slug}
              textValue={`${it.name} (${it.slug})`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-col min-w-0">
                  <span className="text-sm truncate">{it.name}</span>
                  <span className="text-xs text-default-500 truncate">
                    {it.slug}
                  </span>
                </div>
                <Chip size="sm" variant="flat" color="primary">Service</Chip>
              </div>
            </AutocompleteItem>
          ))}
        </AutocompleteSection>
        <AutocompleteSection title="Frontend projects">
          {projects.map((it) => (
            <AutocompleteItem
              key={it.slug}
              textValue={`${it.name} (${it.slug})`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-col min-w-0">
                  <span className="text-sm truncate">{it.name}</span>
                  <span className="text-xs text-default-500 truncate">
                    {it.slug}
                  </span>
                </div>
                <Chip size="sm" variant="flat" color="secondary">FE</Chip>
              </div>
            </AutocompleteItem>
          ))}
        </AutocompleteSection>
      </Autocomplete>
      {error && <ApiErrorMessage error={error} variant="inline" />}
    </>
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
