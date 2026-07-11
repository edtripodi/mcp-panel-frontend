import { useMemo, useState } from "react";
import {
  featureVerdictKeyLabel,
} from "../../../../../api/labels";
import type {
  FeatureJob, FeatureVerdictEntry,
} from "../../../../../api/types";
import {
  containersOf, normalizeSample,
} from "../../../utils/parseStats";
import { ContainerHoverStrip } from "./ContainerHoverStrip";
import { ContainerResourcesLineChart } from "./ContainerResourcesLineChart";
import { ResourceStatCards } from "./ResourceStatCards";
import type { ResourceMetric } from "./resourceMetric";
import { METRIC_LABEL, METRIC_ORDER } from "./resourceMetric";

export interface ResourcesTabProps {
  job: FeatureJob;
}

/** Telemetría docker stats: line chart + strip interactivo + stat cards. Cada
 *  validator del job puede tener su propio `stats.samples`. El selector de
 *  arriba deja al usuario ver el de un validator puntual — por default se
 *  toma el primero que tenga muestras. */
export function ResourcesTab({ job }: ResourcesTabProps) {
  const verdictsWithStats = useMemo(
    () => (job.verdicts ?? []).filter(
      (v): v is FeatureVerdictEntry & { stats: NonNullable<FeatureVerdictEntry["stats"]> } =>
        !!v.stats && (v.stats.samples?.length ?? 0) > 0,
    ),
    [job.verdicts],
  );

  const [validatorKey, setValidatorKey] = useState<string | null>(null);
  const [metric, setMetric] = useState<ResourceMetric>("mem");
  const [hovered, setHovered] = useState<string | null>(null);

  const active = useMemo(() => {
    if (verdictsWithStats.length === 0) return null;
    if (!validatorKey) return verdictsWithStats[0];
    return verdictsWithStats.find((v) => v.validator_key === validatorKey)
      ?? verdictsWithStats[0];
  }, [verdictsWithStats, validatorKey]);

  const normalized = useMemo(
    () => (active?.stats.samples ?? []).map(normalizeSample),
    [active],
  );
  const containers = useMemo(
    () => containersOf(active?.stats.samples ?? []),
    [active],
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
      {/* Selector de validator (si hay más de uno con stats) + selector de métrica */}
      <div className="flex flex-wrap items-center gap-2 justify-between">
        {verdictsWithStats.length > 1 ? (
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-default-500">Validator:</span>
            <div className="flex flex-wrap gap-1">
              {verdictsWithStats.map((v) => {
                const activeCls = v.validator_key === active?.validator_key
                  ? "bg-primary-50 text-primary-700 border-primary-200"
                  : "bg-content1 text-default-700 border-divider hover:bg-default-50";
                return (
                  <button
                    key={v.validator_key}
                    type="button"
                    onClick={() => setValidatorKey(v.validator_key)}
                    className={`px-2 py-0.5 rounded-full text-[11px] border transition ${activeCls}`}
                  >
                    {featureVerdictKeyLabel(v.validator_key)}
                    <span className="ml-1 font-mono text-[10px] opacity-60">
                      · r{v.round}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="text-xs text-default-500">
            Validator:{" "}
            <span className="text-default-700 font-medium">
              {active ? featureVerdictKeyLabel(active.validator_key) : "—"}
            </span>
            {active && (
              <span className="ml-1 font-mono text-[10px] opacity-60">
                r{active.round}
              </span>
            )}
          </div>
        )}
        <MetricToggle metric={metric} onChange={setMetric} />
      </div>

      {/* Strip de chips con hover-highlight */}
      <ContainerHoverStrip
        containers={containers}
        hovered={hovered}
        onHover={setHovered}
      />

      {/* Chart hand-rolled */}
      <div className="rounded-md border border-divider p-2 bg-content1">
        <ContainerResourcesLineChart
          samples={normalized}
          containers={containers}
          metric={metric}
          hoveredContainer={hovered}
        />
      </div>

      {/* Cards agregados (peak/avg/delta) — anclados al agregado, no reactivos al hover */}
      <ResourceStatCards
        samples={normalized}
        containers={containers}
        metric={metric}
      />

      {active?.stats.interval_sec && (
        <p className="text-[10px] text-default-400">
          Muestreo cada {active.stats.interval_sec}s · {normalized.length} muestras totales.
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
