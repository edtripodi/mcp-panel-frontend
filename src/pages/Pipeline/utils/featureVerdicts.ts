import type { FeatureVerdictEntry } from "../../../api/types";

/** Colapsa el array crudo de veredictos del feature_job dejando UNA entrada
 *  por `validator_key`: la de la ronda más reciente. El array del BE puede
 *  incluir varias entradas para un mismo validator (una por ronda de
 *  ping-pong con el executor) — para la card queremos el estado actual. */
export function latestVerdicts(
  verdicts: FeatureVerdictEntry[] | null | undefined,
): FeatureVerdictEntry[] {
  if (!verdicts || verdicts.length === 0) return [];
  const byKey = new Map<string, FeatureVerdictEntry>();
  for (const v of verdicts) {
    if (!v?.validator_key) continue;
    const prev = byKey.get(v.validator_key);
    if (!prev || (v.round ?? 0) >= (prev.round ?? 0)) {
      byKey.set(v.validator_key, v);
    }
  }
  return Array.from(byKey.values()).sort((a, b) =>
    a.validator_key.localeCompare(b.validator_key));
}
