import type { FeatureVerdictEntry } from "../../../api/types";

// Conteos derivados del `report` de un verdict. Todo tolerante a fields
// ausentes — la shape del report es permisiva por contrato.

export interface VerdictCounts {
  calls: number;
  callsFailed: number;
  hallazgos: number;
  blastAffected: number;
  conventionsFailed: number;
  tests: number;
  hasStats: boolean;
}

export function verdictCounts(v: FeatureVerdictEntry | null | undefined): VerdictCounts {
  const r = v?.report;
  const calls = r?.calls ?? [];
  const blast = r?.blast_radius ?? [];
  const conv = r?.conventions ?? [];
  return {
    calls: calls.length,
    callsFailed: calls.filter((c) => !c.ok).length,
    hallazgos: (r?.hallazgos ?? []).length,
    blastAffected: blast.filter((b) => b.afectado).length,
    conventionsFailed: conv.filter((c) => !c.cumple).length,
    tests: (r?.tests ?? []).length,
    hasStats: !!v?.stats && (v.stats.samples?.length ?? 0) > 0,
  };
}

/** Rondas distintas presentes en el array. Ordenadas ascendente. */
export function distinctRounds(
  verdicts: FeatureVerdictEntry[] | null | undefined,
): number[] {
  if (!verdicts?.length) return [];
  const s = new Set<number>();
  for (const v of verdicts) s.add(v.round);
  return [...s].sort((a, b) => a - b);
}

/** Validator keys distintos presentes en el array, en orden estable
 *  (primera aparición). */
export function distinctValidators(
  verdicts: FeatureVerdictEntry[] | null | undefined,
): string[] {
  if (!verdicts?.length) return [];
  const seen = new Set<string>();
  const list: string[] = [];
  for (const v of verdicts) {
    if (!seen.has(v.validator_key)) {
      seen.add(v.validator_key);
      list.push(v.validator_key);
    }
  }
  return list.sort((a, b) => a.localeCompare(b));
}

/** Busca UN veredicto exacto por (round, validator_key). null si no existe. */
export function findVerdict(
  verdicts: FeatureVerdictEntry[] | null | undefined,
  round: number,
  validatorKey: string,
): FeatureVerdictEntry | null {
  if (!verdicts?.length) return null;
  return verdicts.find(
    (v) => v.round === round && v.validator_key === validatorKey,
  ) ?? null;
}
