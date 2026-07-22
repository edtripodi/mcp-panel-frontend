import { GitBranch, Rocket } from "lucide-react";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import { formatRelative } from "../../Sandbox/utils/formatRelative";
import { BeDriftChip, computeBeDriftState } from "./BeDriftChip";
import type { SbxSnapshot } from "./SbxSnapshotSubheader";

export interface ProdSnapshot {
  ref: string | null;
  fullSha: string | null;
  shortSha: string | null;
  version: string | null;
  deployedByName: string | null;
  deployedAt: string | null;
}

interface Props {
  prod: ProdSnapshot;
  /** El chip drift se calcula relativo a Sandbox — necesita el snapshot
   *  Sbx correspondiente. Vive acá (no en el `SbxSnapshotSubheader`)
   *  porque conceptualmente pertenece al "así está prod": Sbx es la
   *  referencia, Prod es el estado observado. */
  sbxForDrift: SbxSnapshot;
}

/** Sub-header del snapshot de Producción — "qué corre AHORA" en prod +
 *  chip drift Sbx↔Prod. Vive dentro de la col Producción (col-span-1)
 *  del layout 3+1 del `BeUnifiedDetailPanel`. */
export function ProdSnapshotSubheader({ prod, sbxForDrift }: Props) {
  const driftState = computeBeDriftState({
    sbxSha: sbxForDrift.fullSha,
    prodSha: prod.fullSha,
    sbxRef: sbxForDrift.ref,
    prodRef: prod.ref,
  });

  return (
    <div className="rounded-md border border-warning-200 bg-warning-50/30 p-2.5 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 font-semibold text-warning-700 text-xs">
          <Rocket size={12} className="text-warning" />
          Producción
        </span>
        <BeDriftChip
          state={driftState}
          sbxRef={sbxForDrift.ref}
          prodRef={prod.ref}
          sbxShort={sbxForDrift.shortSha}
          prodShort={prod.shortSha}
        />
      </div>
      {prod.fullSha ? (
        <div className="flex items-center gap-2 text-xs flex-wrap">
          <GitBranch size={11} className="text-default-400 shrink-0" />
          <code className="text-default-700 font-mono">
            {prod.ref ?? "—"}
          </code>
          {prod.shortSha && (
            <AppTooltip
              variant="action"
              title={prod.fullSha}
              placement="top"
            >
              <code className="text-[11px] text-default-500 cursor-help font-mono">
                {prod.shortSha}
              </code>
            </AppTooltip>
          )}
          {buildContextParts(prod).length > 0 && (
            <span className="text-[11px] text-default-500 truncate">
              {buildContextParts(prod).join(" · ")}
            </span>
          )}
        </div>
      ) : (
        <span className="text-[11px] text-default-400 italic">
          Sin deploy de producción registrado.
        </span>
      )}
    </div>
  );
}

function buildContextParts(prod: ProdSnapshot): string[] {
  const parts: string[] = [];
  if (prod.version) parts.push(prod.version);
  if (prod.deployedByName) parts.push(`por ${prod.deployedByName}`);
  if (prod.deployedAt) {
    parts.push(`hace ${formatRelative(prod.deployedAt)}`);
  }
  return parts;
}
