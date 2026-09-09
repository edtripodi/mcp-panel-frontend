import { Chip } from "@heroui/chip";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { Tooltip } from "@heroui/tooltip";
import { ArrowDown, ArrowUp } from "lucide-react";
import type {
  PipelineRunListItem,
  PipelineRunOrderBy,
} from "../../../../../api/types";
import {
  formatDurationSeconds,
  formatUsd,
} from "../../../../../lib/formatDuration";
import type { TableColumnVisibility } from "../../../../../lib/tableColumns";
import { formatDateTime } from "../../../../Plans/utils/formatDateTime";
import { KIND_COLOR, statusChipProps } from "../../../../Plans/utils/planChipColors";
import { OUTCOME_CHIP_PROPS } from "../utils/pipelineCostPalette";
import { PlanRefLink } from "./PlanRefLink";
import {
  COLUMN_TO_ORDER_BY,
  PIPELINE_RUNS_COLUMNS,
  PIPELINE_RUNS_MOBILE_COLUMNS,
  PIPELINE_RUNS_NUMERIC_COLUMNS,
  type PipelineRunColumnKey,
} from "./pipelineRunsTableColumns";
import { PIPELINE_RUNS_TABLE_CLASS_NAMES } from "./pipelineRunsTableClassNames";

const NUM_FMT = new Intl.NumberFormat("es-AR");

interface Props {
  items: PipelineRunListItem[];
  visibility: TableColumnVisibility<PipelineRunColumnKey>;
  orderBy: PipelineRunOrderBy;
  onOrderByChange: (o: PipelineRunOrderBy) => void;
  /** Burbujea hasta `PipelineCostView`. Ninguna celda monta overlays. */
  onOpenRun: (planId: number) => void;
  isPlaceholder: boolean;
}

/** `null` y `0` significan cosas distintas en este contrato: `null` es "el
 *  histórico no lo registra" (campos pre-migración 0076), `0` es un valor
 *  medido. No se colapsan. */
function nullableNum(v: number | null | undefined): string {
  if (v == null) return "—";
  return NUM_FMT.format(v);
}

/** Tabla de runs del pipeline.
 *
 *  - `th sticky top-0 z-10` **sin offset**: el chrome de arriba (KPIs +
 *    segmented control) vive fuera de este scroller, así que no hay dos
 *    sticky compitiendo. Ver el comentario de `pipelineRunsTableClassNames`.
 *  - Debajo de `xl` caen a 4 columnas + `overflow-x-auto` con `min-w`. **No**
 *    hay conversión a cards: duplicaría el árbol de render y requiere
 *    aprobación explícita.
 *  - El orden se pide server-side y **nunca** con string libre: los headers
 *    mapean por `COLUMN_TO_ORDER_BY`. */
export function PipelineRunsTable({
  items, visibility, orderBy, onOrderByChange, onOpenRun, isPlaceholder,
}: Props) {
  const columns = PIPELINE_RUNS_COLUMNS.filter((c) => visibility[c.key]);

  const currentField = orderBy.startsWith("-") ? orderBy.slice(1) : orderBy;
  const currentDesc = orderBy.startsWith("-");

  const toggleOrder = (key: PipelineRunColumnKey) => {
    const field = COLUMN_TO_ORDER_BY[key];
    if (!field) return;
    // Primer click en una columna nueva → desc (lo más caro / más reciente
    // primero, que es lo que se busca el 90% de las veces).
    if (field !== currentField) onOrderByChange(`-${field}`);
    else onOrderByChange(currentDesc ? field : `-${field}`);
  };

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[720px] xl:min-w-full">
        <Table
          aria-label="Runs del pipeline"
          removeWrapper
          classNames={PIPELINE_RUNS_TABLE_CLASS_NAMES}
          className={isPlaceholder ? "opacity-60 transition-opacity" : ""}
        >
          <TableHeader>
            {columns.map((c) => {
              const sortable = COLUMN_TO_ORDER_BY[c.key] != null;
              const isSorted = COLUMN_TO_ORDER_BY[c.key] === currentField;
              const hideBelowXl = !PIPELINE_RUNS_MOBILE_COLUMNS.has(c.key);
              const isNumeric = PIPELINE_RUNS_NUMERIC_COLUMNS.has(c.key);
              return (
                <TableColumn
                  key={c.key}
                  className={[
                    hideBelowXl ? "hidden xl:table-cell" : "",
                    isNumeric ? "text-right" : "",
                  ].join(" ")}
                >
                  {sortable ? (
                    <button
                      type="button"
                      onClick={() => toggleOrder(c.key)}
                      className={`inline-flex items-center gap-1 hover:text-foreground transition-colors ${
                        isSorted ? "text-primary" : ""
                      }`}
                      aria-label={`Ordenar por ${c.label}`}
                    >
                      {c.label}
                      {isSorted &&
                        (currentDesc ? <ArrowDown size={12} /> : <ArrowUp size={12} />)}
                    </button>
                  ) : (
                    c.label
                  )}
                </TableColumn>
              );
            })}
          </TableHeader>
          <TableBody emptyContent="Sin corridas para estos filtros.">
            {items.map((r) => (
              <TableRow
                key={r.plan_id}
                className="cursor-pointer hover:bg-default-50"
                onClick={() => onOpenRun(r.plan_id)}
              >
                {columns.map((c) => {
                  const hideBelowXl = !PIPELINE_RUNS_MOBILE_COLUMNS.has(c.key);
                  const isNumeric = PIPELINE_RUNS_NUMERIC_COLUMNS.has(c.key);
                  return (
                    <TableCell
                      key={c.key}
                      className={[
                        hideBelowXl ? "hidden xl:table-cell" : "",
                        isNumeric ? "text-right tabular-nums" : "",
                      ].join(" ")}
                    >
                      {renderCell(r, c.key)}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

function renderCell(r: PipelineRunListItem, key: PipelineRunColumnKey) {
  switch (key) {
    case "ticket":
      return (
        <div className="min-w-0 max-w-[28rem]">
          {/* La fila abre el desglose de costos; el `#id` abre la ficha del
              plan. `PlanRefLink` frena el burbujeo para que no salgan las dos. */}
          <PlanRefLink planId={r.plan_id} className="text-[11px] font-mono" />
          <p className="text-sm text-foreground truncate">{r.title}</p>
        </div>
      );

    case "kind":
      return (
        <Chip size="sm" variant="flat" color={KIND_COLOR[r.kind]}>
          {r.kind === "bug" ? "bug" : "feature"}
        </Chip>
      );

    case "service":
      return (
        <span className="text-xs text-default-600">{r.service_slug ?? "—"}</span>
      );

    case "outcome": {
      const props = OUTCOME_CHIP_PROPS[r.outcome] ?? {
        color: "default" as const,
        variant: "flat" as const,
      };
      return (
        <Chip size="sm" variant={props.variant} color={props.color}>
          {r.outcome}
        </Chip>
      );
    }

    case "cost":
      return (
        <span className="text-sm font-medium text-foreground">
          {r.cost_usd == null ? "—" : formatUsd(r.cost_usd)}
        </span>
      );

    case "turns":
      return nullableNum(r.turns);

    case "agentTime":
      return r.agent_time_s == null ? "—" : formatDurationSeconds(r.agent_time_s);

    case "started":
      return <TimeCell iso={r.started_at} />;

    case "priority":
      return <span className="text-xs text-default-600">{r.priority ?? "—"}</span>;

    case "scope":
      // `scope` es un string plano (`"service:integraciones"`), no un objeto.
      return <span className="text-xs text-default-500">{r.scope}</span>;

    case "planStatus": {
      if (!r.plan_status) return "—";
      const props = statusChipProps(r.plan_status);
      return (
        <Chip size="sm" variant={props.variant} color={props.color}>
          {r.plan_status}
        </Chip>
      );
    }

    case "wallTime":
      return r.wall_time_s == null ? "—" : formatDurationSeconds(r.wall_time_s);

    case "idleTime":
      return r.idle_time_s == null ? "—" : formatDurationSeconds(r.idle_time_s);

    case "rounds":
      return nullableNum(r.rounds);

    case "execCount":
      return nullableNum(r.exec_count);

    case "models":
      return (
        <div className="flex flex-wrap gap-1">
          {r.models.length === 0 ? (
            <span className="text-xs text-default-400">—</span>
          ) : (
            r.models.map((m) => (
              <span key={m} className="text-[10px] text-default-500">
                {m}
              </span>
            ))
          )}
        </div>
      );

    case "questions":
      return (
        <span className="text-xs">
          {r.questions_total}
          {r.questions_open > 0 && (
            <span className="text-warning"> ({r.questions_open} abiertas)</span>
          )}
        </span>
      );

    case "topPhase":
      return r.top_phase ? (
        <span className="text-xs text-default-600">
          {r.top_phase.phase}{" "}
          <span className="text-default-400 tabular-nums">
            {formatUsd(r.top_phase.cost_usd)}
          </span>
        </span>
      ) : (
        "—"
      );

    // Los tres de la migración 0076: `null` en todo el histórico. Mostrarlos
    // como 0 afirmaría algo que el dato no dice.
    case "generations":
      return nullableNum(r.generations);

    case "workers":
      return r.workers == null ? (
        "—"
      ) : r.workers > 1 ? (
        <Tooltip content="Más de un worker sobre el mismo ticket — bug de concurrencia #2381">
          <span className="text-danger font-medium">{r.workers}</span>
        </Tooltip>
      ) : (
        String(r.workers)
      );

    case "workDiscarded":
      if (r.work_discarded == null) return "—";
      return r.work_discarded ? (
        <Chip size="sm" variant="bordered" color="warning">
          sí
        </Chip>
      ) : (
        <span className="text-xs text-default-400">no</span>
      );

    case "finished":
      return r.finished_at ? (
        <TimeCell iso={r.finished_at} />
      ) : (
        <Chip size="sm" variant="flat" color="primary">
          en curso
        </Chip>
      );

    case "lastActivity":
      return <TimeCell iso={r.last_activity_at} />;

    default:
      return null;
  }
}

/** Relativo con el absoluto en tooltip. El absoluto va en TZ Argentina, que es
 *  la convención del panel para todo lo que ve el user. */
function TimeCell({ iso }: { iso: string | null }) {
  if (!iso) return <span className="text-default-400">—</span>;
  return (
    <Tooltip content={formatDateTime(iso)} placement="top">
      <span className="text-xs text-default-600 whitespace-nowrap">
        {relativeFromNow(iso)}
      </span>
    </Tooltip>
  );
}

function relativeFromNow(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "—";
  const diffS = Math.max(0, (Date.now() - ts) / 1000);
  if (diffS < 60) return "recién";
  return `hace ${formatDurationSeconds(diffS)}`;
}
