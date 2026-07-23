import { Chip } from "@heroui/chip";
import { AppTooltip } from "../../../components/ChartTooltipCard";

export type BeDriftState =
  | "sync"
  | "drift-same-ref"
  | "drift-diff-ref"
  | "no-prod"
  | "no-sbx";

interface Props {
  state: BeDriftState;
  sbxRef?: string | null;
  prodRef?: string | null;
  sbxShort?: string | null;
  prodShort?: string | null;
}

/** Chip compacto que resume el drift Sbx↔Prod para un backend. Vive
 *  arriba a la derecha del `BeCurrentSnapshotStrip`. 5 estados:
 *
 *  - `sync`             → Sbx y Prod corren el mismo SHA (mismo ref).
 *  - `drift-same-ref`   → misma rama, distinto SHA (Sbx puede estar N
 *                         commits ahead o atrás, no computable client-side).
 *  - `drift-diff-ref`   → ramas distintas.
 *  - `no-prod`          → Sbx corre algo pero no hay deploy prod.
 *  - `no-sbx`           → Prod tiene deploy pero Sbx sin worktree
 *                         aplicado (raro; sandbox no inicializado). */
export function BeDriftChip({
  state,
  sbxRef,
  prodRef,
  sbxShort,
  prodShort,
}: Props) {
  const tooltip = buildTooltip(state, {
    sbxRef,
    prodRef,
    sbxShort,
    prodShort,
  });
  const cfg = CONFIG[state];
  return (
    <AppTooltip variant="action" title={tooltip} placement="bottom">
      <Chip
        size="sm"
        color={cfg.color}
        variant="flat"
        className="cursor-help"
      >
        {cfg.label}
      </Chip>
    </AppTooltip>
  );
}

const CONFIG: Record<
  BeDriftState,
  { color: "success" | "warning" | "default"; label: string }
> = {
  sync: { color: "success", label: "en sync" },
  "drift-same-ref": { color: "warning", label: "sbx ≠ prod" },
  "drift-diff-ref": { color: "warning", label: "ramas ≠" },
  "no-prod": { color: "default", label: "sin prod" },
  "no-sbx": { color: "default", label: "sin sbx" },
};

function buildTooltip(
  state: BeDriftState,
  refs: {
    sbxRef?: string | null;
    prodRef?: string | null;
    sbxShort?: string | null;
    prodShort?: string | null;
  },
): string {
  const { sbxRef, prodRef, sbxShort, prodShort } = refs;
  if (state === "sync") {
    return `Sbx y Prod comparten ${sbxRef ?? "?"} @ ${sbxShort ?? "?"}`;
  }
  if (state === "drift-same-ref") {
    return `Misma rama (${sbxRef ?? "?"}) pero SHAs distintos: sbx=${sbxShort ?? "?"} · prod=${prodShort ?? "?"}`;
  }
  if (state === "drift-diff-ref") {
    return `sbx corre ${sbxRef ?? "?"} @ ${sbxShort ?? "?"} · prod corre ${prodRef ?? "?"} @ ${prodShort ?? "?"}`;
  }
  if (state === "no-prod") {
    return `Sbx corre ${sbxRef ?? "?"} @ ${sbxShort ?? "?"} — sin deploy prod`;
  }
  return `Prod corre ${prodRef ?? "?"} @ ${prodShort ?? "?"} — sin worktree aplicado en sbx`;
}

/** Helper de derivación: dado el par (sbxSha, prodSha, sbxRef, prodRef)
 *  computa el estado. Live en el mismo archivo para mantener el chip
 *  autoconsciente de las reglas. */
export function computeBeDriftState(input: {
  sbxSha: string | null;
  prodSha: string | null;
  sbxRef: string | null;
  prodRef: string | null;
}): BeDriftState {
  const { sbxSha, prodSha, sbxRef, prodRef } = input;
  if (!sbxSha && !prodSha) return "no-sbx";
  if (!prodSha) return "no-prod";
  if (!sbxSha) return "no-sbx";
  // Prefijo en ambos sentidos: sbx suele traer el SHA completo (40) y prod el
  // corto (7) del build — un `===` estricto marcaría drift sobre el mismo commit.
  if (sbxSha.startsWith(prodSha) || prodSha.startsWith(sbxSha)) return "sync";
  if (sbxRef && prodRef && sbxRef !== prodRef) return "drift-diff-ref";
  return "drift-same-ref";
}
