import { GitBranch, Server } from "lucide-react";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import { formatRelative } from "../../Sandbox/utils/formatRelative";

export interface SbxSnapshot {
  ref: string | null;
  fullSha: string | null;
  shortSha: string | null;
  authorName: string | null;
  committedAt: string | null;
  /** "canonical" o el worktree label que está aplicado. Null cuando el
   *  sandbox no está inicializado. */
  label: string | null;
}

interface Props {
  sbx: SbxSnapshot;
}

/** Banner Sandbox del BE Tab. Estructura fija de 2 rows (label + git info)
 *  con `h-8` explícito en la primera para garantizar paridad de altura
 *  con `ProdSnapshotSubheader` y — cross-tab — con los banners FE
 *  (`SbxFeSnapshotSubheader` / `ProdFeSnapshotSubheader`). */
export function SbxSnapshotSubheader({ sbx }: Props) {
  return (
    <div className="p-3 bg-secondary-50/30 flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2 h-8">
        <span className="inline-flex items-center gap-1 font-semibold text-secondary-700 text-xs">
          <Server size={12} className="text-secondary" />
          Sandbox
        </span>
      </div>
      <div className="min-w-0 flex items-center gap-2 text-xs flex-wrap">
        {sbx.fullSha ? (
          <>
            <GitBranch size={11} className="text-default-400 shrink-0" />
            <code className="text-default-700 font-mono">
              {sbx.ref ?? "—"}
            </code>
            {sbx.shortSha && (
              <AppTooltip
                variant="action"
                title={sbx.fullSha}
                placement="top"
              >
                <code className="text-[11px] text-default-500 cursor-help font-mono">
                  {sbx.shortSha}
                </code>
              </AppTooltip>
            )}
            {buildContextParts(sbx).length > 0 && (
              <span className="text-[11px] text-default-500 truncate">
                {buildContextParts(sbx).join(" · ")}
              </span>
            )}
          </>
        ) : (
          <span className="text-[11px] text-default-400 italic">
            Sandbox sin worktree aplicado.
          </span>
        )}
      </div>
    </div>
  );
}

function buildContextParts(sbx: SbxSnapshot): string[] {
  const parts: string[] = [];
  if (sbx.authorName) parts.push(`por ${sbx.authorName}`);
  if (sbx.committedAt) parts.push(`hace ${formatRelative(sbx.committedAt)}`);
  if (sbx.label) parts.push(sbx.label);
  return parts;
}
