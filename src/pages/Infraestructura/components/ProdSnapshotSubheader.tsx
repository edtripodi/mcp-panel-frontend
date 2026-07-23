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
  /** Slug del service — espeja al banner Sandbox y al FE (identidad dentro
   *  del banner, sin `<header>` aparte). */
  slug: string;
}

/** Banner Producción del BE Tab. Header único del lado Producción (espeja al
 *  FE): row 1 = label + drift chip, row 2 = slug + git info. `min-h-8` en la
 *  primera garantiza paridad de altura con `SbxSnapshotSubheader` y —
 *  cross-tab — con los banners FE. */
export function ProdSnapshotSubheader({ prod, sbxForDrift, slug }: Props) {
  const driftState = computeBeDriftState({
    sbxSha: sbxForDrift.fullSha,
    prodSha: prod.fullSha,
    sbxRef: sbxForDrift.ref,
    prodRef: prod.ref,
  });

  return (
    <div className="h-full p-3 bg-success-50/30 flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2 min-h-8">
        <span className="inline-flex items-center gap-1 font-semibold text-success-700 text-xs">
          <Rocket size={12} className="text-success" />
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
      <div className="min-w-0 flex items-center gap-2 flex-wrap">
        <h2 className="text-sm font-semibold text-foreground truncate">
          {slug}
        </h2>
        <ProdGitInfo prod={prod} />
      </div>
    </div>
  );
}

function ProdGitInfo({ prod }: { prod: ProdSnapshot }) {
  if (!prod.fullSha) {
    return (
      <span className="text-[11px] text-default-400 italic">
        Sin deploy de producción registrado.
      </span>
    );
  }
  return (
    <span className="min-w-0 inline-flex items-center gap-1.5 text-xs flex-wrap">
      <GitBranch size={11} className="text-default-400 shrink-0" />
      <code className="text-default-700 font-mono">{prod.ref ?? "—"}</code>
      {prod.shortSha && (
        <AppTooltip variant="action" title={prod.fullSha} placement="top">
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
    </span>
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
