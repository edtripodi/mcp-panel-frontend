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

/** Sub-header del snapshot de Sandbox — "qué corre AHORA" en el sbx.
 *  Diseñado para vivir dentro de la col Sandbox del layout 3+1 del
 *  `BeUnifiedDetailPanel`. Vertical-friendly: cabe en 1 línea si hay
 *  contexto corto, wrappea si no. */
export function SbxSnapshotSubheader({ sbx }: Props) {
  return (
    <div className="rounded-md border border-success-200 bg-success-50/30 p-2.5">
      <div className="flex items-center gap-2 text-xs flex-wrap">
        <span className="inline-flex items-center gap-1 font-semibold text-success-700 min-w-[70px]">
          <Server size={12} className="text-success" />
          Sandbox
        </span>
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
