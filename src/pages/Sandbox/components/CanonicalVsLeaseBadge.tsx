import { Chip } from "@heroui/chip";
import { ArrowRight } from "lucide-react";
import { CANONICAL_WORKTREE_LABEL } from "../../../api/types";
import { AppTooltip } from "../../../components/ChartTooltipCard";

export interface CanonicalDiff {
  ahead: number;
  behind: number;
}

export interface CanonicalVsLeaseBadgeProps {
  appliedLabel: string | null;
  /** Diff canonical vs applied. `null` = todavía no disponible (FR #1768
   *  pendiente en el BE). Fase 5 lo activa. */
  diff?: CanonicalDiff | null;
}

/** Indicador visual del estado canonical/lease:
 *  - Sin lease (applied == canonical) → chip verde único "canonical (live)".
 *  - Con lease → dos chips separados por flecha (canonical → applied) + chip
 *    `+N/-M` cuando el BE devuelve el diff.
 *
 *  El chip de diff usa tokens semánticos (bg-success/warning), nunca hex.
 *  Regla 12. */
export function CanonicalVsLeaseBadge(
  { appliedLabel, diff }: CanonicalVsLeaseBadgeProps,
) {
  const applied = appliedLabel ?? CANONICAL_WORKTREE_LABEL;
  const isCanonical = applied === CANONICAL_WORKTREE_LABEL;

  if (isCanonical) {
    return (
      <div className="flex items-center gap-1.5">
        <Chip size="sm" variant="flat" color="success">
          canonical (live)
        </Chip>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      <Chip size="sm" variant="flat" color="default">
        canonical
      </Chip>
      <ArrowRight size={14} className="text-default-400 shrink-0" aria-hidden />
      <Chip size="sm" variant="flat" color="warning">
        <code className="text-xs">{applied}</code>
      </Chip>
      {diff && (diff.ahead > 0 || diff.behind > 0) && (
        <AppTooltip
          variant="dense"
          title="Applied vs canonical"
          subtitle="Diff en commits"
          rows={[
            { label: "adelante", value: String(diff.ahead) },
            { label: "atrás", value: String(diff.behind) },
          ]}
        >
          <Chip size="sm" variant="flat" color="primary">
            +{diff.ahead} / -{diff.behind}
          </Chip>
        </AppTooltip>
      )}
    </div>
  );
}
