import { Chip } from "@heroui/chip";
import type { PipelineRunListItem } from "../../../../../api/types";
import {
  formatDurationSeconds,
  formatUsd,
} from "../../../../../lib/formatDuration";
import { KIND_COLOR } from "../../../../Plans/utils/planChipColors";
import { OUTCOME_CHIP_PROPS } from "../utils/pipelineCostPalette";
import { PlanRefLink } from "./PlanRefLink";

interface Props {
  runs: PipelineRunListItem[];
  /** Burbujea hasta `PipelineCostView`, el único que hostea el drawer.
   *  Esta lista no monta overlays. */
  onOpenRun: (planId: number) => void;
}

/** Los tickets más caros del conjunto filtrado. Es la puerta de entrada al
 *  detalle desde el dashboard: "salió US$ 287 — ¿por qué?".
 *
 *  Las barras son proporcionales al más caro de la lista, no al costo total:
 *  con 5 ítems sobre un total de cientos, todas serían invisibles. */
export function PipelineCostTopRunsList({ runs, onOpenRun }: Props) {
  if (runs.length === 0) {
    return <p className="text-xs text-default-400">Sin corridas todavía.</p>;
  }

  const max = runs.reduce((a, r) => Math.max(a, r.cost_usd ?? 0), 0);

  return (
    <ul className="space-y-1.5">
      {runs.map((r) => {
        const pct = max > 0 ? ((r.cost_usd ?? 0) / max) * 100 : 0;
        const outcome = OUTCOME_CHIP_PROPS[r.outcome] ?? {
          color: "default" as const,
          variant: "flat" as const,
        };
        return (
          <li key={r.plan_id}>
            {/* `div role="button"` y no `<button>`: adentro va el link del
                `#id`, y un `<button>` anidado en otro es HTML inválido. El
                teclado se cablea a mano para no perder el Enter/Espacio. */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => onOpenRun(r.plan_id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onOpenRun(r.plan_id);
                }
              }}
              className="w-full text-left rounded-md px-2 py-1.5 hover:bg-default-100 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              aria-label={`Ver detalle del ticket ${r.plan_id}: ${r.title}`}
            >
              <div className="flex items-baseline gap-2 min-w-0">
                <PlanRefLink
                  planId={r.plan_id}
                  className="text-[11px] font-mono flex-shrink-0"
                />
                <span className="text-xs text-foreground truncate flex-1 min-w-0">
                  {r.title}
                </span>
                <span className="text-xs font-medium text-foreground tabular-nums flex-shrink-0">
                  {formatUsd(r.cost_usd)}
                </span>
              </div>
              <div className="mt-1 h-1 w-full rounded-sm bg-default-100 overflow-hidden">
                <div
                  className="h-full bg-primary rounded-sm"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <Chip size="sm" variant="flat" color={KIND_COLOR[r.kind]} className="h-4 text-[10px]">
                  {r.kind === "bug" ? "bug" : "feature"}
                </Chip>
                <Chip size="sm" variant={outcome.variant} color={outcome.color} className="h-4 text-[10px]">
                  {r.outcome}
                </Chip>
                {r.service_slug && (
                  <span className="text-[10px] text-default-500">{r.service_slug}</span>
                )}
                <span className="text-[10px] text-default-400 tabular-nums">
                  {formatDurationSeconds(r.agent_time_s)} de cómputo
                </span>
                {r.work_discarded === true && (
                  <Chip size="sm" variant="bordered" color="warning" className="h-4 text-[10px]">
                    trabajo descartado
                  </Chip>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
