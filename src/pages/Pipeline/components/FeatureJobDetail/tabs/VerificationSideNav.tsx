import {
  featureVerdictColor, featureVerdictKeyLabel, featureVerdictLabel,
} from "../../../../../api/labels";
import type { FeatureVerdictEntry } from "../../../../../api/types";
import { verdictCounts } from "../../../utils/verdictCounts";

export interface VerificationSideNavProps {
  verdicts: FeatureVerdictEntry[];
  selectedKey: string | null;
  onSelect: (key: string) => void;
}

/** Nav lateral de validators (una entrada por validator, tomando el veredicto
 *  de la ronda más reciente). Selección visible como estado activo, hover
 *  suave. Estado se maneja arriba (shell) — este componente es tonto. */
export function VerificationSideNav({
  verdicts, selectedKey, onSelect,
}: VerificationSideNavProps) {
  if (verdicts.length === 0) {
    return (
      <p className="p-3 text-xs text-default-400 italic">
        Sin veredictos.
      </p>
    );
  }
  return (
    <ul className="flex flex-col p-1 gap-0.5 min-w-[180px]">
      {verdicts.map((v) => {
        const active = v.validator_key === selectedKey;
        const label = featureVerdictKeyLabel(v.validator_key);
        const stateLabel = featureVerdictLabel(v.state);
        const counts = verdictCounts(v);
        const badge = counts.callsFailed > 0
          ? `${counts.callsFailed}/${counts.calls}`
          : counts.calls > 0
          ? String(counts.calls)
          : counts.conventionsFailed > 0
          ? `${counts.conventionsFailed}/${counts.tests || counts.calls || "?"}`
          : counts.hallazgos > 0
          ? String(counts.hallazgos)
          : null;
        return (
          <li key={v.validator_key}>
            <button
              type="button"
              onClick={() => onSelect(v.validator_key)}
              className={
                "w-full text-left px-2 py-1.5 rounded-md text-xs transition "
                + "flex items-center justify-between gap-2 "
                + (active
                  ? "bg-primary-50 text-primary-700 font-medium"
                  : "text-default-700 hover:bg-default-100")
              }
              aria-current={active ? "true" : undefined}
            >
              <span className="min-w-0 truncate">{label}</span>
              <span className="flex items-center gap-1 flex-shrink-0">
                <span
                  className={
                    "inline-block h-1.5 w-1.5 rounded-full "
                    + dotClassFor(featureVerdictColor(v.state))
                  }
                  title={stateLabel}
                  aria-hidden
                />
                {badge && (
                  <span className="font-mono text-[10px] text-default-500">
                    {badge}
                  </span>
                )}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function dotClassFor(color: string): string {
  switch (color) {
    case "success": return "bg-success";
    case "warning": return "bg-warning";
    case "danger": return "bg-danger";
    default: return "bg-default-300";
  }
}
