import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { Tooltip } from "@heroui/tooltip";
import { useQuery } from "@tanstack/react-query";
import { GitBranch, Layers } from "lucide-react";
import { useMemo } from "react";
import { mcp } from "../../../../api/managementClient";
import type { MountState, MountWorktreeDetail } from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import type { ServiceRow } from "../ServiceRow";
import type { HoveredEntity } from "./types";

/** Igual que en `ServiceDetailTabs`: cache de mount por 5 min. La bulk
 *  query se refresca aparte y no invalidamos acá para no cascadear
 *  fetches durante el hover. */
const MOUNT_STALE_MS = 5 * 60 * 1000;

export interface LeaseGraphWorktreeListProps {
  sandbox: ServiceRow | null;
  hovered: HoveredEntity;
  onHover: (label: string | null) => void;
}

export function LeaseGraphWorktreeList(
  { sandbox, hovered, onHover }: LeaseGraphWorktreeListProps,
) {
  const slug = sandbox?.service.slug ?? null;

  const mountQuery = useQuery({
    queryKey: ["getMountState", slug],
    queryFn: async () => (
      await mcp.get<MountState>(`/api/management/services/${slug}/mount`)
    ).data,
    enabled: slug != null,
    staleTime: MOUNT_STALE_MS,
    refetchOnMount: false,
  });

  const worktrees = useMemo(
    () => buildWorktrees(mountQuery.data ?? null),
    [mountQuery.data],
  );

  if (sandbox === null) {
    return (
      <PanelShell dashed>
        <div className="flex-1 flex items-center justify-center text-xs text-default-400 italic text-center px-4">
          Pasá el mouse sobre un sandbox para ver sus worktrees.
        </div>
      </PanelShell>
    );
  }

  const appliedLabel = mountQuery.data?.applied_label ?? null;

  return (
    <PanelShell>
      <div className="flex items-center justify-between px-1 pb-1 border-b border-divider flex-shrink-0">
        <span className="text-[11px] uppercase tracking-wide font-semibold text-default-500 inline-flex items-center gap-1.5">
          <Layers size={12} />
          Worktrees
        </span>
        <code className="text-xs font-semibold text-foreground truncate max-w-[60%]">
          {sandbox.service.slug}
        </code>
      </div>

      {mountQuery.isPending && (
        <div className="flex-1 flex items-center justify-center py-6">
          <Spinner size="sm" />
        </div>
      )}

      {mountQuery.isError && (
        <div className="p-2">
          <ApiErrorMessage error={mountQuery.error} />
        </div>
      )}

      {mountQuery.isSuccess && worktrees.length === 0 && (
        <div className="flex-1 flex items-center justify-center text-xs text-default-400 italic text-center px-4">
          Este sandbox no tiene worktrees creados todavía.
        </div>
      )}

      {mountQuery.isSuccess && worktrees.length > 0 && (
        <ul className="flex flex-col gap-1.5 flex-1 min-h-0 overflow-y-auto">
          {worktrees.map((wt) => {
            const isApplied = wt.label === appliedLabel;
            const isHovered = hovered.worktreeLabel === wt.label;
            return (
              <li key={wt.label}>
                <button
                  type="button"
                  role="button"
                  aria-pressed={isHovered}
                  aria-label={
                    `Worktree ${wt.label}` +
                    (isApplied ? " — aplicado" : "")
                  }
                  onMouseEnter={() => onHover(wt.label)}
                  onMouseLeave={() => onHover(null)}
                  onFocus={() => onHover(wt.label)}
                  onBlur={() => onHover(null)}
                  className={
                    "w-full text-left rounded-md border p-2 flex flex-col gap-1 " +
                    "transition-all duration-200 outline-none " +
                    "focus-visible:ring-2 focus-visible:ring-primary " +
                    (isApplied
                      ? "border-warning-400 bg-warning-50 ring-1 ring-warning-300"
                      : isHovered
                        ? "border-primary-300 bg-primary-50"
                        : "border-divider bg-content1 opacity-80 hover:opacity-100 hover:border-primary-200")
                  }
                >
                  <div className="flex items-center justify-between gap-2">
                    <code className="text-xs font-semibold text-foreground truncate min-w-0">
                      {wt.label}
                    </code>
                    {isApplied && (
                      <Chip size="sm" variant="solid" color="warning">
                        LIVE
                      </Chip>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-default-500">
                    <span className="inline-flex items-center gap-1 min-w-0 truncate">
                      <GitBranch size={10} className="flex-shrink-0" />
                      <span className="truncate">
                        {wt.ref ?? "Ref no disponible aún"}
                      </span>
                    </span>
                    <Tooltip
                      content={<WorktreeShaTooltip wt={wt} isApplied={isApplied} />}
                      placement="top"
                      delay={200}
                      closeDelay={100}
                    >
                      <code className={
                        "flex-shrink-0 rounded px-1 py-0.5 cursor-help " +
                        (wt.head_sha != null
                          ? "bg-default-100 text-default-700"
                          : "text-default-400 italic")
                      }>
                        {wt.head_sha != null
                          ? wt.head_sha.slice(0, 7)
                          : "SHA no disponible"}
                      </code>
                    </Tooltip>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </PanelShell>
  );
}

interface WorktreeShaTooltipProps {
  wt: MountWorktreeDetail;
  isApplied: boolean;
}

/** Tooltip enriquecido para el SHA del worktree (regla 28c). Muestra la
 *  info completa cuando el BE emite `worktrees_detail[]` (FR #1766); de
 *  lo contrario explica por qué no está el dato y qué esperar. */
function WorktreeShaTooltip({ wt, isApplied }: WorktreeShaTooltipProps) {
  return (
    <div className="flex flex-col gap-1 p-1 min-w-[220px]">
      <div className="flex items-center justify-between gap-2 pb-1 border-b border-divider">
        <code className="text-sm font-semibold text-foreground">
          {wt.label}
        </code>
        {isApplied && (
          <span className="text-[10px] uppercase font-semibold text-warning-700">
            LIVE
          </span>
        )}
      </div>
      <div className="flex flex-col gap-0.5 text-[11px]">
        <div className="flex items-center gap-1.5 text-default-600">
          <span className="text-default-500">Ref:</span>
          <span className={wt.ref == null ? "italic text-default-400" : ""}>
            {wt.ref ?? "Ref no disponible aún"}
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-default-600">
          <span className="text-default-500">HEAD:</span>
          <code className={wt.head_sha == null ? "italic text-default-400" : "text-default-700"}>
            {wt.head_sha ?? "SHA no disponible aún"}
          </code>
        </div>
      </div>
      {wt.head_sha == null && (
        <p className="text-[10px] text-default-500 italic border-t border-divider pt-1 mt-0.5">
          El backend expondrá ref + SHA cuando mergee el FR #1766.
        </p>
      )}
    </div>
  );
}

function PanelShell(
  { children, dashed = false }: {
    children: React.ReactNode;
    dashed?: boolean;
  },
) {
  return (
    <div
      className={
        "flex flex-col gap-2 rounded-md border bg-content1 p-2 " +
        "min-h-[320px] md:min-h-0 md:h-full " +
        (dashed ? "border-dashed border-divider" : "border-divider")
      }
    >
      {children}
    </div>
  );
}

/** Combina `worktrees: string[]` (siempre) con `worktrees_detail[]`
 *  (opcional hasta que #1766 mergee). Ordena `applied_label` primero,
 *  el resto alfabético. */
function buildWorktrees(mount: MountState | null): MountWorktreeDetail[] {
  if (mount == null) return [];
  const detail = mount.worktrees_detail;
  const applied = mount.applied_label;

  const merged: MountWorktreeDetail[] = detail && detail.length > 0
    ? detail
    : (mount.worktrees ?? []).map((label) => ({ label }));

  return [...merged].sort((a, b) => {
    if (a.label === applied) return -1;
    if (b.label === applied) return 1;
    return a.label.localeCompare(b.label);
  });
}
