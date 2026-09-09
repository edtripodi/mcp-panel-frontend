import { Chip } from "@heroui/chip";
import { Tooltip } from "@heroui/tooltip";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useState } from "react";
import {
  formatDurationSeconds,
  formatUsd,
} from "../../../../../lib/formatDuration";
import type {
  PipelineRunDetailModel,
  PipelineRunStageGroup,
  PipelineWaterfallRow,
} from "../types/pipelineRunModel";
import { STAGE_LABEL, stagePalette } from "../utils/pipelineCostPalette";

const NUM_FMT = new Intl.NumberFormat("es-AR");

export type PipelineWaterfallMode = "stage" | "timeline";

interface Props {
  model: PipelineRunDetailModel;
  mode: PipelineWaterfallMode;
}

/** Waterfall de las fases de un ticket. **Un solo componente con prop `mode`**,
 *  no dos archivos: los dos modos comparten el modelo, el vocabulario visual
 *  (colores de etapa, badges de duplicado, marca de solapamiento) y el
 *  contrato con el padre. Mismo criterio que la unión discriminada de
 *  `SbxCellProps`.
 *
 *  **El gate de `exact_ratio` vive acá adentro**, no en el orquestador: el
 *  padre no tiene por qué saber qué hace confiable a un eje temporal. Si el
 *  dato no soporta el Modo B, el componente lo dice y no lo dibuja. */
export function PipelineRunWaterfall({ model, mode }: Props) {
  if (mode === "timeline" && !model.canShowTimeline) {
    // Defensa en profundidad: el tab ya se oculta cuando `canShowTimeline` es
    // false, así que llegar acá significa una URL vieja o un bug del padre.
    return (
      <p className="text-xs text-default-500 py-6 text-center">
        La cronología real no está disponible para este ticket: no hay
        suficientes inicios exactos registrados.
      </p>
    );
  }

  return mode === "timeline" ? (
    <TimelineMode model={model} />
  ) : (
    <StageMode model={model} />
  );
}

// ─── Modo A — por etapa ────────────────────────────────────────────────

/** Posiciona por **orden de secuencia, no por coordenada de tiempo**.
 *
 *  Es lo único honesto con hasta 124 fases de inicio derivado, y es lo que ya
 *  hace `FixJobDiffChart` (barras proporcionales en lista, sin eje). Cubre el
 *  100% de los tickets, incluidos los que tienen `exact_ratio: 0.0`. */
function StageMode({ model }: { model: PipelineRunDetailModel }) {
  // Default colapsado: 15 grupos abiertos serían 91 filas de golpe.
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const toggle = (key: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  if (model.stageGroups.length === 0) {
    return (
      <p className="text-xs text-default-400 py-6 text-center">
        Este ticket no tiene fases registradas.
      </p>
    );
  }

  const maxGroupCost = model.stageGroups.reduce(
    (a, g) => Math.max(a, g.costUsd),
    0,
  );

  return (
    <ul className="space-y-1">
      {model.stageGroups.map((g) => (
        <li key={g.key} className="border border-divider rounded-md">
          <GroupHeader
            group={g}
            maxCost={maxGroupCost}
            isOpen={expanded.has(g.key)}
            onToggle={() => toggle(g.key)}
          />
          {expanded.has(g.key) && <GroupRows group={g} />}
        </li>
      ))}
    </ul>
  );
}

function GroupHeader({
  group, maxCost, isOpen, onToggle,
}: {
  group: PipelineRunStageGroup;
  maxCost: number;
  isOpen: boolean;
  onToggle: () => void;
}) {
  const pct = maxCost > 0 ? (group.costUsd / maxCost) * 100 : 0;
  const entry = stagePalette(group.stage ?? "", 0);

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={isOpen}
      className="w-full text-left px-2.5 py-2 hover:bg-default-50 transition-colors rounded-md"
    >
      <div className="flex items-center gap-2 min-w-0">
        {isOpen ? (
          <ChevronDown size={14} className="text-default-400 flex-shrink-0" />
        ) : (
          <ChevronRight size={14} className="text-default-400 flex-shrink-0" />
        )}
        <Chip size="sm" variant="flat" className={`${entry.bg} text-white h-5`}>
          {STAGE_LABEL[group.stage ?? ""] ?? group.stage ?? "sin etapa"}
        </Chip>
        {group.round != null && (
          <span className="text-[11px] text-default-500">
            ronda {group.round}
          </span>
        )}
        <span className="text-[11px] text-default-400">
          {group.rowCount} {group.rowCount === 1 ? "fase" : "fases"}
        </span>
        {group.duplicateCount > 0 && (
          <Chip size="sm" variant="bordered" color="default" className="h-4 text-[10px]">
            {group.duplicateCount} dup.
          </Chip>
        )}
        <div className="flex-1" />
        <span className="text-[11px] text-default-500 tabular-nums">
          {formatDurationSeconds(group.durationS)}
        </span>
        <span className="text-xs font-medium text-foreground tabular-nums w-20 text-right">
          {formatUsd(group.costUsd)}
        </span>
      </div>

      <div className="mt-1.5 ml-6 h-1 rounded-sm bg-default-100 overflow-hidden">
        <div className={`h-full rounded-sm ${entry.bg}`} style={{ width: `${pct}%` }} />
      </div>

      {group.models.length > 0 && (
        <div className="mt-1 ml-6 flex flex-wrap gap-1">
          {group.models.map((m) => (
            <span key={m} className="text-[10px] text-default-400">
              {m}
            </span>
          ))}
        </div>
      )}
    </button>
  );
}

/** Las barras se escalan contra el **máximo de ESTE grupo**, nunca contra el
 *  global: si no, una ronda de 2s queda invisible al lado de una de 400s y el
 *  desglose interno deja de decir nada. */
function GroupRows({ group }: { group: PipelineRunStageGroup }) {
  const maxDuration = group.rows.reduce(
    (a, r) => Math.max(a, r.durationS ?? 0),
    0,
  );

  return (
    <ul className="border-t border-divider divide-y divide-divider">
      {group.rows.map((row) => (
        <li key={row.key}>
          <WaterfallRow row={row} maxDuration={maxDuration} />
        </li>
      ))}
    </ul>
  );
}

function WaterfallRow({
  row, maxDuration,
}: {
  row: PipelineWaterfallRow;
  maxDuration: number;
}) {
  const pct = maxDuration > 0 ? ((row.durationS ?? 0) / maxDuration) * 100 : 0;

  return (
    <div
      className={[
        "px-2.5 py-1.5",
        // Duplicada: se ve pero se lee como secundaria. Ocupa su fila para que
        // el user entienda por qué hay más filas que costo.
        row.isDuplicate ? "opacity-35 border-dashed" : "",
        // Solapada: marca lateral, SIN indentación falsa (indentar sugeriría
        // una jerarquía que no existe).
        row.overlapsPrevious ? "border-l-2 border-l-warning" : "",
      ].join(" ")}
    >
      <div className="flex items-center gap-2 min-w-0">
        <span className="text-xs text-default-700 truncate flex-1 min-w-0">
          {row.phase}
        </span>

        {row.isDuplicate && (
          <Tooltip content={`Doble-registro del worker (#2367). No suma al costo del grupo.`}>
            <Chip size="sm" variant="bordered" className="h-4 text-[10px]">
              duplicado de #{row.duplicateOf}
            </Chip>
          </Tooltip>
        )}

        {row.overlapsPrevious && (
          <Tooltip content="Corrió en paralelo con la fase anterior — no sumar los tiempos.">
            <span className="text-[10px] text-warning">∥</span>
          </Tooltip>
        )}

        {row.model && (
          <span className="text-[10px] text-default-400">{row.model}</span>
        )}
        {row.numTurns != null && (
          <span className="text-[10px] text-default-400 tabular-nums">
            {NUM_FMT.format(row.numTurns)}t
          </span>
        )}
        <span className="text-[11px] text-default-500 tabular-nums w-14 text-right">
          {formatDurationSeconds(row.durationS)}
        </span>
        <span className="text-[11px] text-default-600 tabular-nums w-16 text-right">
          {row.costUsd == null ? "—" : formatUsd(row.costUsd)}
        </span>
      </div>

      <div className="mt-1 h-1 rounded-sm bg-default-100 overflow-hidden">
        <div
          className={`h-full rounded-sm ${row.isDuplicate ? "bg-default-300" : "bg-primary"}`}
          style={{ width: `${pct}%` }}
        />
      </div>

      {(row.worker || row.baseSha) && (
        <div className="mt-0.5 flex flex-wrap gap-2">
          {row.worker && (
            <span className="text-[10px] text-default-400 font-mono">
              {row.worker}
            </span>
          )}
          {row.baseSha && (
            <span className="text-[10px] text-default-400 font-mono">
              @{row.baseSha.slice(0, 7)}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Modo B — cronología real ──────────────────────────────────────────

/** Gantt de carriles con `x` = tiempo real. Sólo se llega acá si
 *  `canShowTimeline`, o sea con suficientes `started_at` exactos.
 *
 *  Las fases con `exact_start: false` van punteadas y prefijadas con `≈`:
 *  nunca el mismo trazo sólido que una con timestamp real. */
function TimelineMode({ model }: { model: PipelineRunDetailModel }) {
  const rows = model.rows.filter((r) => !r.isDuplicate && r.startedAt);

  if (rows.length === 0) {
    return (
      <p className="text-xs text-default-400 py-6 text-center">
        Sin fases con inicio registrado.
      </p>
    );
  }

  const starts = rows.map((r) => Date.parse(r.startedAt as string));
  const ends = rows.map((r, i) => {
    const e = r.endedAt ? Date.parse(r.endedAt) : NaN;
    if (Number.isFinite(e)) return e;
    return starts[i] + (r.durationS ?? 0) * 1000;
  });
  const t0 = Math.min(...starts);
  const t1 = Math.max(...ends);
  const span = Math.max(1, t1 - t0);

  // Lane-packing: una fase entra en el primer carril cuyo final ya pasó.
  const laneEnds: number[] = [];
  const placed = rows.map((r, i) => {
    const s = starts[i];
    const e = ends[i];
    let lane = laneEnds.findIndex((end) => end <= s);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(e);
    } else {
      laneEnds[lane] = e;
    }
    return { row: r, lane, left: ((s - t0) / span) * 100, width: Math.max(0.4, ((e - s) / span) * 100) };
  });

  const laneCount = laneEnds.length;

  return (
    <div className="space-y-2">
      <div
        className="relative w-full rounded-md bg-default-50 border border-divider overflow-hidden"
        style={{ height: `${Math.max(1, laneCount) * 22 + 8}px` }}
      >
        {placed.map((p) => {
          const entry = stagePalette(p.row.stage ?? "", 0);
          return (
            <Tooltip
              key={p.row.key}
              content={
                <div className="text-xs">
                  <p className="font-medium">
                    {p.row.exactStart ? "" : "≈ "}
                    {p.row.phase}
                  </p>
                  <p className="text-default-500">
                    {formatDurationSeconds(p.row.durationS)} ·{" "}
                    {p.row.costUsd == null ? "—" : formatUsd(p.row.costUsd)}
                  </p>
                </div>
              }
            >
              <div
                className={`absolute h-4 rounded-sm ${entry.bg} ${
                  p.row.exactStart ? "" : "border border-dashed border-default-500 opacity-70"
                }`}
                style={{
                  left: `${p.left}%`,
                  width: `${p.width}%`,
                  top: `${p.lane * 22 + 4}px`,
                }}
              />
            </Tooltip>
          );
        })}
      </div>
      <p className="text-[11px] text-default-400">
        {laneCount > 1
          ? `${laneCount} carriles — hubo fases corriendo en paralelo.`
          : "Un solo carril: las fases corrieron secuencialmente."}{" "}
        Las barras punteadas con ≈ tienen inicio estimado.
      </p>
    </div>
  );
}
