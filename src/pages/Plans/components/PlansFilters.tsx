import { Autocomplete, AutocompleteItem, AutocompleteSection } from "@heroui/autocomplete";
import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Input } from "@heroui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@heroui/popover";
import { Select, SelectItem } from "@heroui/select";
import { Spinner } from "@heroui/spinner";
import { Switch } from "@heroui/switch";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import { CriteriaSearchBar, type CriteriaToggle } from "../../../components/CriteriaSearchBar";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Download, Filter } from "lucide-react";
import { type SearchMode } from "../../../components/SearchModeSelector";
import { SelectAssignee } from "../../../components/SelectAssignee";
import { SelectPrioridad } from "../../../components/SelectPrioridad";
import { SelectSprint } from "./SelectSprint";
import { SelectState } from "../../../components/SelectState";
import { SelectTipoPlan } from "../../../components/SelectTipoPlan";
import { mcp } from "../../../api/managementClient";
import {
  PLAN_PENDING_KIND_COLOR, PLAN_PENDING_KIND_LABELS,
} from "../../../api/labels";
import type {
  FrontendProjectLite, PlanKind, PlanPendingKind,
  PlanScopeSummaryResponse, ScopeType, ServiceLite, Team,
} from "../../../api/types";
import { PLAN_PENDING_KIND_VALUES } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { useWorkspace } from "../../../contexts/WorkspaceContext";
import { hasActiveFilters, type PlansFilters } from "../types/filters";
import {
  filtersToServerParams, filtersToSummaryParams,
} from "../utils/serializeFilters";

const SEARCH_MODES: readonly SearchMode[] = [
  "id", "q", "slug", "created", "deadline",
];
const SEARCH_MODE_LABELS: Partial<Record<SearchMode, string>> = {
  id: "ID", q: "Título", slug: "Slug",
  created: "Creado", deadline: "Deadline",
};
const SEARCH_MODE_PLACEHOLDERS: Partial<Record<SearchMode, string>> = {
  id: "ID exacto (ej. 1409) — Enter para buscar",
  q: "Buscar planes por título — Enter para aplicar",
};
const SEARCH_MODE_ARIA_LABELS: Partial<Record<SearchMode, string>> = {
  id: "Salto directo por ID de plan",
  q: "Buscar planes por título",
};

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
   *  secciones que no necesitan export dedicado. */
  showXlsxExport?: boolean;
  /** Kinds efectivos de la sección (ej. `['bug']` en /bugs). El export lo usa
   *  para acotar el dump al mismo pool que la tabla muestra — matchea el
   *  `kindsOverride` de `PlansTable`. Cuando `undefined`, el export cae a
   *  `filters.kinds` (secciones sin lock de kind, ej. /pipeline). */
  kindsOverride?: PlanKind[];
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
  if (f.created_by_email) n++;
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
        created_by_email: baseFilters.created_by_email,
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

/** Barra de filtros: multi-criterio (ID / Título / Slug / Creado / Deadline)
 *  con toggles binarios (Mine only / Top-level only) como Checkbox hermanos
 *  y popover de filtros avanzados. Cuando hay `id` activo, todo lo demás
 *  queda bloqueado visualmente con Tooltip explicativo.
 *  En `compact=true` colapsa la fila hermana para calzar al lado de los
 *  view-tabs sin comer altura extra. */
export function PlansFilters({
  filters, onPatch, onReset, showKindFilter = true,
  showXlsxExport = true,
  kindsOverride,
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

  // Modo del selector combinado: ID (salto directo, numérico) / Título /
  // Slug (catálogo) / Creado / Deadline. Default 'id'. Se reconcilia con la
  // URL: si viene un valor asociado a un modo distinto (link copiado, browser
  // back), forzamos el modo consistente. Prioridad de detección:
  //   id → q → slug → created (rango) → deadline (rango) → id.
  const detectMode = (f: PlansFilters): SearchMode => {
    if (f.id) return "id";
    if (f.q) return "q";
    if (f.scope_id && !f.scope_type) return "slug";
    if (f.created_since || f.created_until) return "created";
    if (f.deadline_since || f.deadline_until) return "deadline";
    return "id";
  };
  const [searchMode, setSearchMode] = useState<SearchMode>(
    () => detectMode(filters),
  );
  useEffect(() => {
    // Solo reconciliamos si el modo actual no matchea con datos externos —
    // así el user puede quedarse en "created" con rango vacío mientras
    // configura, sin ser rebotado al modo con datos.
    const filled: SearchMode | null =
      filters.id ? "id"
      : filters.q ? "q"
      : (filters.scope_id && !filters.scope_type) ? "slug"
      : (filters.created_since || filters.created_until) ? "created"
      : (filters.deadline_since || filters.deadline_until) ? "deadline"
      : null;
    if (filled && filled !== searchMode) {
      // Solo forzamos si el modo actual está "vacío" (no tiene valor propio).
      const currentEmpty =
        (searchMode === "id" && !filters.id)
        || (searchMode === "q" && !filters.q)
        || (searchMode === "slug" && !(filters.scope_id && !filters.scope_type))
        || (searchMode === "created" && !filters.created_since && !filters.created_until)
        || (searchMode === "deadline" && !filters.deadline_since && !filters.deadline_until)
        || (searchMode === "general");
      if (currentEmpty) setSearchMode(filled);
    }
  }, [
    filters.id, filters.q, filters.scope_id, filters.scope_type,
    filters.created_since, filters.created_until,
    filters.deadline_since, filters.deadline_until,
    searchMode,
  ]);

  // Valor "committed" para modos texto (id / q). Slug y date modes manejan
  // su propio widget/estado.
  const committedTextValue = searchMode === "id"
    ? filters.id
    : searchMode === "q" ? filters.q : "";

  const handleTextCommit = (mode: SearchMode, v: string) => {
    if (mode === "id") onPatch({ id: v.replace(/\D/g, ""), q: "" });
    else if (mode === "q") onPatch({ q: v, id: "" });
  };

  const handleChangeMode = (mode: SearchMode) => {
    if (mode === searchMode) return;
    // Modo saliente: limpiamos su valor específico solo si es texto o slug.
    // Los rangos de fecha son additivos — persisten aunque cambies de modo.
    const patch: Partial<PlansFilters> = {};
    if (searchMode === "id" || searchMode === "q") {
      patch.id = ""; patch.q = "";
    } else if (searchMode === "slug" && !filters.scope_type) {
      patch.scope_id = "";
    }
    setSearchMode(mode);
    if (Object.keys(patch).length > 0) onPatch(patch);
  };

  const handleSelectSlug = (slug: string) => {
    // El modo slug siempre limpia id/q y setea scope_id sin fijar scope_type
    // (el BE resuelve por slug puro).
    onPatch({ scope_id: slug, id: "", q: "" });
  };

  // Toggles hermanos del input principal: Mine only + Top-level only. En las
  // vistas mine_urgent / mine_overdue ocultamos Mine only (implicit).
  const toggles: CriteriaToggle[] = [
    {
      key: "mine_only",
      label: "Mine only",
      checked: filters.mine_only,
      onChange: (v) => onPatch({ mine_only: v }),
      tooltip: "Sólo plans donde soy author o assignee",
      hidden:
        filters.view === "mine_urgent" || filters.view === "mine_overdue",
      isDisabled: idLocked,
    },
    {
      key: "only_top_level",
      label: "Top-level only",
      checked: filters.only_top_level,
      onChange: (v) => onPatch({ only_top_level: v }),
      tooltip: "Excluye sub-plans (parent_plan_id != null)",
      isDisabled: idLocked,
    },
  ];

  const advancedTrigger = (
    <AdvancedFiltersIconButton
      filters={filters}
      onPatch={onPatch}
      showKindFilter={showKindFilter}
      advancedCount={advancedCount}
      idLocked={idLocked}
    />
  );

  const extraActions =
    showXlsxExport && canExport
      ? <ExportXlsxButton filters={filters} kindsOverride={kindsOverride} />
      : null;

  // En compact la fila hermana muestra sólo los toggles (Mine only /
  // Top-level only) debajo del input — export/reset y chips awaiting viven
  // en el flex-wrap del contenedor externo, no dentro del CriteriaSearchBar.
  // En no-compact toda la telemetría de acciones va agrupada en la sibling
  // row (toggles + export + reset).
  const searchBar = (
    <CriteriaSearchBar
      modes={SEARCH_MODES}
      modeLabels={SEARCH_MODE_LABELS}
      mode={searchMode}
      onModeChange={handleChangeMode}
      textValue={committedTextValue}
      onTextCommit={handleTextCommit}
      textPlaceholders={SEARCH_MODE_PLACEHOLDERS}
      textAriaLabels={SEARCH_MODE_ARIA_LABELS}
      slugRenderer={({ startContent, endContent, isDisabled }) => (
        <SlugSearchAutocomplete
          value={filters.scope_id}
          onChange={handleSelectSlug}
          startContent={startContent}
          endContent={endContent}
          isDisabled={isDisabled}
        />
      )}
      hasSlugValue={Boolean(filters.scope_id)}
      onSlugClear={() => onPatch({ scope_id: "" })}
      createdRange={{
        since: filters.created_since,
        until: filters.created_until,
        onChange: (since, until) =>
          onPatch({ created_since: since, created_until: until }),
        onReset: () =>
          onPatch({ created_since: "", created_until: "" }),
      }}
      deadlineRange={{
        since: filters.deadline_since,
        until: filters.deadline_until,
        onChange: (since, until) =>
          onPatch({ deadline_since: since, deadline_until: until }),
        onReset: () =>
          onPatch({ deadline_since: "", deadline_until: "" }),
      }}
      isLocked={idLocked}
      lockedTooltip={LOCK_TOOLTIP}
      toggles={toggles}
      advancedTrigger={advancedTrigger}
      extraActions={compact ? null : extraActions}
      showReset={compact ? false : showReset}
      onReset={onReset}
    />
  );

  if (compact) {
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
        {extraActions}
        {showReset && (
          <Button
            size="sm"
            variant="light"
            color="default"
            onPress={onReset}
          >
            Limpiar
          </Button>
        )}
        <div className="flex-1 min-w-[320px] max-w-2xl">{searchBar}</div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {searchBar}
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
}: {
  filters: PlansFilters;
  onPatch: (patch: Partial<PlansFilters>) => void;
  showKindFilter: boolean;
  advancedCount: number;
  idLocked: boolean;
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
      <PopoverContent className="p-0 w-[min(90vw,32rem)] max-h-[75vh] overflow-hidden">
        <div className="p-4 overflow-y-auto w-full h-full">
          <AdvancedFiltersPanel
            filters={filters}
            onPatch={onPatch}
            showKindFilter={showKindFilter}
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}

// ---- Export XLSX (progress-logs) ------------------------------------

function ExportXlsxButton({
  filters, kindsOverride,
}: {
  filters: PlansFilters;
  kindsOverride?: PlanKind[];
}) {
  // Popover CONTROLADO: `PopoverTrigger` de HeroUI clona su hijo e inyecta su
  // propio `onPress` para abrir/cerrar, sobrescribiendo cualquier `onPress`
  // custom del Button. Por eso disparamos la mutación desde `onOpenChange`
  // (evento del propio Popover) en vez de `onPress` del Button.
  // NO abrimos la pestaña con window.open en onSuccess — al vivir en un
  // callback async (fuera del gesto de click) los navegadores lo bloquean como
  // popup. En su lugar renderizamos un ancla real que el usuario cliquea: ese
  // sí es gesto directo, nunca se bloquea, y de paso el enlace presigned queda
  // visible/reintentable.
  const [isOpen, setIsOpen] = useState(false);
  const exportReport = useMutation({
    mutationFn: async () => {
      // El body acepta los mismos filtros que /plans para acotar el export.
      // `kindsOverride` matchea el lock de kind de la sección (bug / directive
      // / feature_request), así el XLSX no sale de ese pool.
      // Saco page/page_size porque el export no pagina (es un dump).
      const { page: _page, page_size: _page_size, ...body } =
        filtersToServerParams(filters, {
          page: 1, page_size: 1, kindsOverride,
        });
      return (
        await mcp.post<ProgressLogsReportResponse>(
          "/api/management/reports/progress-logs", body,
        )
      ).data;
    },
  });

  const handleOpenChange = (next: boolean) => {
    setIsOpen(next);
    // Cada apertura re-lanza el reporte con los filtros actuales — así el user
    // puede reabrir después de cambiar filtros y obtener un XLSX fresco. No
    // disparamos si ya hay una request en vuelo.
    if (next && !exportReport.isPending) exportReport.mutate();
  };

  const res = exportReport.data;
  const expiresLabel = typeof res?.expires_in === "number"
    ? `El enlace expira en ~${Math.max(1, Math.round(res.expires_in / 60))} min.`
    : "El enlace expira en unos minutos.";

  return (
    <Popover
      placement="bottom-end"
      isOpen={isOpen}
      onOpenChange={handleOpenChange}
    >
      <PopoverTrigger>
        <Button
          size="sm"
          variant="flat"
          color="default"
          startContent={<Download size={14} />}
          isLoading={exportReport.isPending}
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
}: {
  filters: PlansFilters;
  onPatch: (patch: Partial<PlansFilters>) => void;
  showKindFilter: boolean;
}) {
  return (
    <div className="space-y-3 w-full">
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

      <SelectScopeFilter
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

      <SelectAssignee
        value={filters.created_by_email}
        onChange={(email) => onPatch({ created_by_email: email })}
        label="Creado por"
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

// ---- Filtro unificado por scope (catálogo real, no tipos) ------------
//
// Reemplaza al `SelectScope` de forms en el popover avanzado. Muestra un
// Autocomplete con secciones: Global · Servicios (backend) · Frontend
// projects. Seleccionar un item setea `scope_type` + `scope_id` en un
// solo paso (contra el 2-step del SelectScope de forms, que primero pide
// tipo y después catálogo). Cross-stack va en un Input aparte porque
// `scope_id` es texto libre y no vive en catálogo.

function SelectScopeFilter({
  scopeType, scopeId, onChange,
}: {
  scopeType: ScopeType | "";
  scopeId: string;
  onChange: (next: { scope_type: ScopeType | ""; scope_id: string }) => void;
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

  const services = useMemo(
    () => (servicesQ.data ?? [])
      .filter(Boolean)
      .slice()
      .sort((a, b) => a.slug.localeCompare(b.slug)),
    [servicesQ.data],
  );
  const projects = useMemo(
    () => (projectsQ.data ?? [])
      .filter(Boolean)
      .slice()
      .sort((a, b) => a.slug.localeCompare(b.slug)),
    [projectsQ.data],
  );

  const isLoading = servicesQ.isLoading || projectsQ.isLoading;
  const error = servicesQ.error ?? projectsQ.error;

  // Serialización del selectedKey: <type>:<slug>. `cross` NO se representa
  // acá (va en el Input hermano).
  const autocompleteKey =
    scopeType === "global" ? "global:*"
    : scopeType === "service" ? `service:${scopeId}`
    : scopeType === "frontend_project" ? `frontend_project:${scopeId}`
    : null;

  const handleAutocompleteChange = (raw: string | null) => {
    if (!raw) {
      onChange({ scope_type: "", scope_id: "" });
      return;
    }
    const idx = raw.indexOf(":");
    const type = raw.slice(0, idx);
    const id = raw.slice(idx + 1);
    if (type === "global") onChange({ scope_type: "global", scope_id: "*" });
    else if (type === "service") onChange({ scope_type: "service", scope_id: id });
    else if (type === "frontend_project") {
      onChange({ scope_type: "frontend_project", scope_id: id });
    }
  };

  return (
    <div className="space-y-2 w-full">
      <Autocomplete
        size="sm"
        variant="bordered"
        label="Scope"
        aria-label="Filtrar por scope del catálogo"
        placeholder="Elegir scope…"
        isLoading={isLoading}
        isVirtualized={false}
        selectedKey={autocompleteKey}
        onSelectionChange={(k) =>
          handleAutocompleteChange(k ? String(k) : null)}
      >
        <AutocompleteSection title="Ámbito general">
          <AutocompleteItem
            key="global:*"
            textValue="Global — aplica a cualquier scope"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-col min-w-0">
                <span className="text-sm truncate">Global</span>
                <span className="text-xs text-default-500 truncate">
                  Plans que aplican a cualquier scope
                </span>
              </div>
              <Chip size="sm" variant="flat" color="warning">Global</Chip>
            </div>
          </AutocompleteItem>
        </AutocompleteSection>
        <AutocompleteSection title="Servicios (backend)">
          {services.map((s) => (
            <AutocompleteItem
              key={`service:${s.slug}`}
              textValue={`${s.name} (${s.slug})`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-col min-w-0">
                  <span className="text-sm truncate">{s.name}</span>
                  <span className="text-xs text-default-500 truncate">
                    {s.slug}
                  </span>
                </div>
                <Chip size="sm" variant="flat" color="primary">Service</Chip>
              </div>
            </AutocompleteItem>
          ))}
        </AutocompleteSection>
        <AutocompleteSection title="Frontend projects">
          {projects.map((p) => (
            <AutocompleteItem
              key={`frontend_project:${p.slug}`}
              textValue={`${p.name} (${p.slug})`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-col min-w-0">
                  <span className="text-sm truncate">{p.name}</span>
                  <span className="text-xs text-default-500 truncate">
                    {p.slug}
                  </span>
                </div>
                <Chip size="sm" variant="flat" color="secondary">FE</Chip>
              </div>
            </AutocompleteItem>
          ))}
        </AutocompleteSection>
      </Autocomplete>
      {error && <ApiErrorMessage error={error} variant="inline" />}

      <Input
        size="sm"
        variant="bordered"
        label="Scope cross-stack"
        placeholder="ej. rendiciones-payments"
        value={scopeType === "cross" ? scopeId : ""}
        onValueChange={(v) => {
          if (v) onChange({ scope_type: "cross", scope_id: v });
          else if (scopeType === "cross") {
            onChange({ scope_type: "", scope_id: "" });
          }
        }}
        description="Etiqueta libre para plans cross-stack. Ignorá si no aplica."
        aria-label="Filtrar por scope cross-stack"
      />
    </div>
  );
}
