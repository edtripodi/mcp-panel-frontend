import { useMemo, useState } from "react";
import type {
  FeatureJob, FeatureVerdictEntry,
} from "../../../../../api/types";
import {
  containersOf, normalizeSample, parseContainerRound,
} from "../../../utils/parseStats";
import { ContainerHoverStrip } from "./ContainerHoverStrip";
import { ContainerResourcesLineChart } from "./ContainerResourcesLineChart";
import { ResourceStatCards } from "./ResourceStatCards";
import type { ResourceMetric } from "./resourceMetric";
import { METRIC_LABEL, METRIC_ORDER } from "./resourceMetric";

export interface ResourcesTabProps {
  job: FeatureJob;
}

/** Telemetría docker stats: line chart + strip interactivo + stat cards. El
 *  backend guarda todas las muestras del job en el `stats.samples` del
 *  verdict, y taggea cada container con `"{validator} · r{round}"`. El
 *  selector de arriba filtra por ronda: parseamos la ronda del nombre del
 *  container y renderizamos sólo los que corresponden. Los chips inferiores
 *  hacen doble tarea — muestran el subset de validators de la ronda y
 *  destacan su línea en el chart on hover. */
export function ResourcesTab({ job }: ResourcesTabProps) {
  const verdictsWithStats = useMemo(
    () => (job.verdicts ?? []).filter(
      (v): v is FeatureVerdictEntry & { stats: NonNullable<FeatureVerdictEntry["stats"]> } =>
        !!v.stats && (v.stats.samples?.length ?? 0) > 0,
    ),
    [job.verdicts],
  );

  const [metric, setMetric] = useState<ResourceMetric>("mem");
  const [hovered, setHovered] = useState<string | null>(null);
  const [round, setRound] = useState<number | null>(null);

  // Tomamos el primer verdict con stats — el backend duplica el mismo array
  // de samples en cada verdict del job, así que la elección no cambia el chart.
  const active = verdictsWithStats[0] ?? null;
  const allSamples = active?.stats.samples ?? [];

  const rounds = useMemo(() => {
    const set = new Set<number>();
    for (const s of allSamples) {
      const r = parseContainerRound(s.container);
      if (r != null) set.add(r);
    }
    // Fallback: si ningún container encoded round, usamos las rondas de los verdicts.
    if (set.size === 0) {
      for (const v of verdictsWithStats) set.add(v.round);
    }
    return [...set].sort((a, b) => a - b);
  }, [allSamples, verdictsWithStats]);

  const activeRound = round ?? rounds[0] ?? null;

  const filteredSamples = useMemo(() => {
    if (activeRound == null) return allSamples;
    return allSamples.filter((s) => {
      const r = parseContainerRound(s.container);
      // Samples sin ronda encoded pasan siempre (backwards compat).
      return r == null || r === activeRound;
    });
  }, [allSamples, activeRound]);

  const normalized = useMemo(
    () => filteredSamples.map(normalizeSample),
    [filteredSamples],
  );
  const containers = useMemo(
    () => containersOf(filteredSamples),
    [filteredSamples],
  );

  if (verdictsWithStats.length === 0) {
    return (
      <div className="p-6 text-sm text-default-500 italic">
        Ningún validator dejó telemetría de contenedores para este job.
      </div>
    );
  }

  return (
    <div className="h-full min-h-0 overflow-y-auto p-4 md:p-6 space-y-3">
      <div className="flex flex-wrap items-center gap-3 justify-between">
        {rounds.length > 1 ? (
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-default-500">Ronda:</span>
            <div className="flex flex-wrap gap-1">
              {rounds.map((r) => {
                const isActive = r === activeRound;
                const cls = isActive
                  ? "bg-primary-50 text-primary-700 border-primary-200"
                  : "bg-content1 text-default-700 border-divider hover:bg-default-50";
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRound(r)}
                    className={`px-2 py-0.5 rounded-full text-[11px] border transition font-mono ${cls}`}
                  >
                    r{r}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="text-xs text-default-500">
            {rounds.length === 1
              ? <>Ronda: <span className="font-mono text-default-700">r{rounds[0]}</span></>
              : "Sin telemetría por ronda"}
          </div>
        )}
        <MetricToggle metric={metric} onChange={setMetric} />
      </div>

      <ContainerHoverStrip
        containers={containers}
        hovered={hovered}
        onHover={setHovered}
      />

      <div className="rounded-md border border-divider p-2 bg-content1">
        <ContainerResourcesLineChart
          samples={normalized}
          containers={containers}
          metric={metric}
          hoveredContainer={hovered}
        />
      </div>

      <ResourceStatCards
        samples={normalized}
        containers={containers}
        metric={metric}
      />

      {active?.stats.interval_sec && (
        <p className="text-[10px] text-default-400">
          Muestreo cada {active.stats.interval_sec}s · {normalized.length} muestras{" "}
          {activeRound != null ? `en r${activeRound}` : "totales"}.
        </p>
      )}
    </div>
  );
}

function MetricToggle({
  metric, onChange,
}: {
  metric: ResourceMetric;
  onChange: (m: ResourceMetric) => void;
}) {
  return (
    <div className="flex gap-0.5 rounded-full border border-divider p-0.5 bg-content1">
      {METRIC_ORDER.map((m) => (
        <button
          key={m}
          type="button"
          onClick={() => onChange(m)}
          className={
            "px-2 py-0.5 rounded-full text-[11px] transition "
            + (m === metric
              ? "bg-primary text-primary-foreground"
              : "text-default-600 hover:bg-default-100")
          }
        >
          {METRIC_LABEL[m]}
        </button>
      ))}
    </div>
  );
}
