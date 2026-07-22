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

/** Banner Producción del BE Tab. Estructura fija de 2 rows (label+drift +
 *  git info) con `h-8` explícito en la primera para garantizar paridad
 *  de altura con `SbxSnapshotSubheader` y — cross-tab — con los banners
 *  FE (`SbxFeSnapshotSubheader` / `ProdFeSnapshotSubheader`). */
export function ProdSnapshotSubheader({ prod, sbxForDrift }: Props) {
  const driftState = computeBeDriftState({
    sbxSha: sbxForDrift.fullSha,
    prodSha: prod.fullSha,
    sbxRef: sbxForDrift.ref,
    prodRef: prod.ref,
  });

  return (
    <div className="p-3 bg-warning-50/30 flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2 h-8">
        <span className="inline-flex items-center gap-1 font-semibold text-warning-700 text-xs">
          <Rocket size={12} className="text-warning" />
          Producción
        </span>
        <div className="flex-shrink-0">
          <BeDriftChip
            state={driftState}
            sbxRef={sbxForDrift.ref}
            prodRef={prod.ref}
            sbxShort={sbxForDrift.shortSha}
            prodShort={prod.shortSha}
          />
        </div>
      </div>
      <div className="min-w-0 flex items-center gap-2 text-xs flex-wrap">
        {prod.fullSha ? (
          <>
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
          </>
        ) : (
          <span className="text-[11px] text-default-400 italic">
            Sin deploy de producción registrado.
          </span>
        )}
      </div>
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
