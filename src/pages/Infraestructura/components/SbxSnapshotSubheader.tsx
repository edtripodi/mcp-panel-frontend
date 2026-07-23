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
  /** Slug del service — identidad del panel, prominente en la row 2. Vive
   *  dentro del banner (espeja al FE) en vez de en un `<header>` aparte que
   *  duplicaba altura. */
  slug: string;
  /** Chip opcional al lado del slug (ej. link al feature job asociado). */
  badge?: React.ReactNode;
  /** Acciones del panel (Logs + strip de sandbox), alineadas a la derecha de
   *  la row del label. Reemplazan al `<header>` standalone previo. */
  actions?: React.ReactNode;
}

/** Banner Sandbox del BE Tab. Header único del lado Sandbox (espeja al FE):
 *  row 1 = label + acciones, row 2 = slug + git info. `min-h-8` en la primera
 *  garantiza paridad de altura con `ProdSnapshotSubheader` y — cross-tab —
 *  con los banners FE (`SbxFeSnapshotSubheader` / `ProdFeSnapshotSubheader`),
 *  y deja crecer la row si el strip de acciones muestra un error inline. */
export function SbxSnapshotSubheader({ sbx, slug, badge, actions }: Props) {
  return (
    <div className="h-full p-3 bg-secondary-50/30 flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2 min-h-8">
        <span className="inline-flex items-center gap-1 font-semibold text-secondary-700 text-xs">
          <Server size={12} className="text-secondary" />
          Sandbox
        </span>
        {actions && (
          <div className="flex items-center gap-1.5 flex-shrink-0">
            {actions}
          </div>
        )}
      </div>
      <div className="min-w-0 flex items-center gap-2 flex-wrap">
        <h2 className="text-sm font-semibold text-foreground truncate">
          {slug}
        </h2>
        {badge}
        <SbxGitInfo sbx={sbx} />
      </div>
    </div>
  );
}

function SbxGitInfo({ sbx }: { sbx: SbxSnapshot }) {
  if (!sbx.fullSha) {
    return (
      <span className="text-[11px] text-default-400 italic">
        Sandbox sin worktree aplicado.
      </span>
    );
  }
  return (
    <span className="min-w-0 inline-flex items-center gap-1.5 text-xs flex-wrap">
      <GitBranch size={11} className="text-default-400 shrink-0" />
      <code className="text-default-700 font-mono">{sbx.ref ?? "—"}</code>
      {sbx.shortSha && (
        <AppTooltip variant="action" title={sbx.fullSha} placement="top">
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
    </span>
  );
}

function buildContextParts(sbx: SbxSnapshot): string[] {
  const parts: string[] = [];
  if (sbx.authorName) parts.push(`por ${sbx.authorName}`);
  if (sbx.committedAt) parts.push(`hace ${formatRelative(sbx.committedAt)}`);
  if (sbx.label) parts.push(sbx.label);
  return parts;
}
