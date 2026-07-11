import { useMemo } from "react";
import type { FeatureJob, FeatureVerdictEntry } from "../../../../../api/types";
import {
  featureVerdictColor, featureVerdictKeyLabel, featureVerdictLabel,
} from "../../../../../api/labels";
import { distinctRounds, distinctValidators, findVerdict } from "../../../utils/verdictCounts";
import { VerdictHistoryHeatmap } from "./VerdictHistoryHeatmap";

export interface RoundsTabProps {
  job: FeatureJob;
  onOpenVerdict: (round: number, validatorKey: string) => void;
}

/** Evolución multi-ronda: heatmap arriba + panel de diferencias abajo. El
 *  diff es puramente derivado del array de verdicts — no hay useEffect. */
export function RoundsTab({ job, onOpenVerdict }: RoundsTabProps) {
  const verdicts = job.verdicts ?? [];
  const rounds = useMemo(() => distinctRounds(verdicts), [verdicts]);
  const validators = useMemo(() => distinctValidators(verdicts), [verdicts]);
  const diffs = useMemo(
    () => computeDiffs(verdicts, rounds, validators),
    [verdicts, rounds, validators],
  );

  if (rounds.length <= 1) {
    return (
      <div className="p-6 text-sm text-default-500 italic">
        Ronda única — nada que comparar todavía.
      </div>
    );
  }

  return (
    <div className="h-full min-h-0 overflow-y-auto p-4 md:p-6 space-y-6">
      <section className="space-y-2">
        <p className="text-xs font-semibold text-default-500 uppercase">
          Rondas × validators
        </p>
        <VerdictHistoryHeatmap
          verdicts={verdicts}
          onOpenVerdict={onOpenVerdict}
        />
      </section>

      {diffs.length > 0 && (
        <section className="space-y-2">
          <p className="text-xs font-semibold text-default-500 uppercase">
            Cambios entre rondas
          </p>
          <ul className="space-y-1.5 text-xs">
            {diffs.map((d, i) => (
              <li
                key={i}
                className="rounded-md border border-divider p-2 flex flex-wrap items-center gap-x-2 gap-y-1"
              >
                <span className="font-mono text-default-500">
                  r{d.fromRound} → r{d.toRound}
                </span>
                <span className="text-default-700">
                  {featureVerdictKeyLabel(d.validatorKey)}
                </span>
                <span className="text-default-400">
                  {featureVerdictLabel(d.fromState)}
                </span>
                <span className="text-default-400">→</span>
                <span
                  className={
                    "font-medium " + textClassFor(featureVerdictColor(d.toState))
                  }
                >
                  {featureVerdictLabel(d.toState)}
                </span>
                <button
                  type="button"
                  onClick={() => onOpenVerdict(d.toRound, d.validatorKey)}
                  className="ml-auto text-primary text-[11px] hover:underline"
                >
                  ver detalle
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

interface RoundDiff {
  validatorKey: string;
  fromRound: number;
  toRound: number;
  fromState: FeatureVerdictEntry["state"];
  toState: FeatureVerdictEntry["state"];
}

/** Compara pares de rondas consecutivas para cada validator; devuelve solo
 *  los pares donde el state cambió. */
function computeDiffs(
  verdicts: FeatureVerdictEntry[],
  rounds: number[],
  validators: string[],
): RoundDiff[] {
  const out: RoundDiff[] = [];
  for (let i = 1; i < rounds.length; i++) {
    const fromR = rounds[i - 1];
    const toR = rounds[i];
    for (const key of validators) {
      const fromV = findVerdict(verdicts, fromR, key);
      const toV = findVerdict(verdicts, toR, key);
      if (!fromV || !toV) continue;
      if (fromV.state !== toV.state) {
        out.push({
          validatorKey: key,
          fromRound: fromR,
          toRound: toR,
          fromState: fromV.state,
          toState: toV.state,
        });
      }
    }
  }
  return out;
}

function textClassFor(color: string): string {
  switch (color) {
    case "success": return "text-success-700";
    case "warning": return "text-warning-700";
    case "danger": return "text-danger-700";
    default: return "text-default-700";
  }
}
