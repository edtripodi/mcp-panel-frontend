import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { getBuscarLogs } from "../../../api/logsClient";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import type { LogsFiltersState, LogsRangePreset } from "../types/filters";
import { LEVEL_META, levelMeta, normalizeLogLevel } from "../utils/levelMeta";
import {
  filtersToCatalogParams,
  resolveLogsRange,
  selectionToQueryPlan,
} from "../utils/serializeFilters";

export interface LogsLevelSummaryProps {
  filters: LogsFiltersState;
  preset: LogsRangePreset;
  /** Mismo ancla que usa el catálogo de loggers de `LogsFilters`: con el
   *  ancla compartida las dos query keys coinciden y TanStack sirve **una
   *  sola** request para los dos consumidores. */
  catalogAnchorMs: number;
}

/** Muestra por target. El mismo techo que el catálogo de loggers, porque es
 *  literalmente la misma respuesta. */
const SAMPLE_LIMIT = 500;

const BAR_ORDER = ["CRITICAL", "ERROR", "WARNING", "INFO", "DEBUG"] as const;

/** Volumen por nivel al pie del árbol de fuentes.
 *
 *  Ocupa los ~180px que quedaban muertos abajo del árbol y contesta la
 *  pregunta con la que uno abre esta pantalla: *¿hay algo roto?*. El chart es
 *  SVG-libre — una barra proporcional de `div`s con tokens — porque el panel
 *  no tiene librería de charts y no se agrega una por una barra apilada.
 *
 *  **Es una muestra, no un agregado**: son las últimas 500 líneas por fuente,
 *  que es lo que el endpoint devuelve. El rótulo lo dice; inventar un total
 *  sería mentir sobre un dato que el server no da. */
export function LogsLevelSummary({
  filters, preset, catalogAnchorMs,
}: LogsLevelSummaryProps) {
  const queryPlan = useMemo(
    () => selectionToQueryPlan(filters.sources),
    [filters.sources],
  );
  const range = useMemo(
    () =>
      resolveLogsRange(filters, { preset }, catalogAnchorMs),
    [filters, preset, catalogAnchorMs],
  );

  // Misma key que el catálogo de loggers de `LogsFilters` ⇒ una sola request.
  const sampleQuery = useQuery({
    queryKey: [
      "getBuscarLogs",
      "loggers",
      {
        env: filters.env,
        targets: queryPlan.targets,
        since: range.since ?? "",
        until: range.until ?? "",
      },
    ],
    queryFn: () =>
      Promise.all(
        queryPlan.targets.map((t) =>
          getBuscarLogs(
            filtersToCatalogParams(filters, t, range, SAMPLE_LIMIT),
          ),
        ),
      ),
    staleTime: 60_000,
  });

  const { counts, total } = useMemo(() => {
    const acc = new Map<string, number>();
    let n = 0;
    for (const page of sampleQuery.data ?? []) {
      for (const line of page?.logs ?? []) {
        const level = normalizeLogLevel(line?.level) ?? "OTRO";
        acc.set(level, (acc.get(level) ?? 0) + 1);
        n += 1;
      }
    }
    return { counts: acc, total: n };
  }, [sampleQuery.data]);

  if (sampleQuery.isLoading) {
    return (
      <p className="text-[10px] text-default-400">Midiendo el volumen…</p>
    );
  }

  if (total === 0) {
    return (
      <p className="text-[10px] text-default-400">
        Sin líneas en la ventana para medir el volumen por nivel.
      </p>
    );
  }

  const segments = BAR_ORDER.map((level) => ({
    level,
    count: counts.get(level) ?? 0,
  })).filter((s) => s.count > 0);

  return (
    <div className="space-y-1.5">
      <p className="text-[10px] uppercase tracking-wide text-default-400">
        Volumen por nivel · muestra de {total}
      </p>

      {/* Barra proporcional. Cada tramo lleva su propio tooltip: sin él, un
          tramo de 2px de CRITICAL no se puede señalar ni leer. */}
      <div
        className="flex h-2 w-full rounded-full overflow-hidden bg-default-100"
        role="img"
        aria-label={segments
          .map((s) => `${s.count} ${LEVEL_META[s.level].label}`)
          .join(", ")}
      >
        {segments.map((s) => (
          <AppTooltip
            key={s.level}
            variant="dense"
            title={`${LEVEL_META[s.level].label} · ${s.count}`}
            subtitle={`${Math.round((s.count / total) * 100)}% de la muestra`}
          >
            <span
              style={{ width: `${(s.count / total) * 100}%` }}
              className={`h-full ${LEVEL_BAR[s.level]}`}
            />
          </AppTooltip>
        ))}
      </div>

      <ul className="flex flex-wrap gap-x-2 gap-y-0.5">
        {segments.map((s) => (
          <li
            key={s.level}
            className={`font-mono text-[10px] ${levelMeta(s.level).text}`}
          >
            {LEVEL_META[s.level].letter}
            <span className="text-default-400"> {s.count}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Superficie de cada tramo. Es la misma paleta de `levelMeta`, en su
 *  variante de fondo sólido: la barra necesita relleno, no texto. */
const LEVEL_BAR: Record<(typeof BAR_ORDER)[number], string> = {
  CRITICAL: "bg-danger",
  ERROR: "bg-danger-400",
  WARNING: "bg-warning",
  INFO: "bg-default-400",
  DEBUG: "bg-default-300",
};
