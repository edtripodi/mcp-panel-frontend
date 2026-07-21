import { useMemo } from "react";
import type { MountWorktreeItem } from "../../../../../api/types";

interface Props {
  worktrees: MountWorktreeItem[];
  /** Label del worktree aplicado ahora — se pinta con dot success. */
  appliedLabel: string | null;
  /** Máximo de filas visibles (por recency del head commit). Default 5. */
  maxRows?: number;
}

/** Strip vertical hand-rolled (peculiaridad #7) con los N worktrees más
 *  activos ordenados por `head_at` desc. Cada fila = label + track
 *  horizontal + dot posicionado según recency relativa (0% = más viejo,
 *  100% = más nuevo del set). Applied → success. Canonical → primary.
 *  Resto → default. Sin librerías. */
export function BeWorktreeTimelineStrip({
  worktrees,
  appliedLabel,
  maxRows = 5,
}: Props) {
  const rows = useMemo(() => {
    const withAt = worktrees
      .map((wt) => {
        const at = wt.git?.head_at ?? wt.last_mounted_at ?? null;
        return { wt, atMs: at ? new Date(at).getTime() : null };
      })
      .filter((r) => r.atMs != null) as Array<{
      wt: MountWorktreeItem;
      atMs: number;
    }>;
    withAt.sort((a, b) => b.atMs - a.atMs);
    return withAt.slice(0, maxRows);
  }, [worktrees, maxRows]);

  if (rows.length < 2) return null;

  const maxAt = rows[0]?.atMs ?? 0;
  const minAt = rows[rows.length - 1]?.atMs ?? 0;
  const range = Math.max(maxAt - minAt, 1);

  return (
    <div className="border border-default-200 rounded-md p-3 bg-content1">
      <h4 className="text-[10px] uppercase tracking-wide text-default-500 font-semibold mb-2">
        Recency por worktree (últimos {rows.length})
      </h4>
      <ul
        className="flex flex-col gap-1.5"
        aria-label="Timeline de worktrees por recency"
      >
        {rows.map(({ wt, atMs }) => {
          const isApplied = wt.label === appliedLabel;
          const isCanonical =
            wt.label === "canonical" || wt.kind === "canonical";
          const pct = ((atMs - minAt) / range) * 100;
          const dotColor = isApplied
            ? "hsl(var(--heroui-success-500))"
            : isCanonical
              ? "hsl(var(--heroui-primary-500))"
              : "hsl(var(--heroui-default-400))";
          return (
            <li
              key={wt.label}
              className="grid grid-cols-[minmax(0,110px)_1fr] items-center gap-2 text-[11px]"
            >
              <code className="truncate text-default-700" title={wt.label}>
                {wt.label}
              </code>
              <div className="relative h-3">
                <div className="absolute inset-y-1/2 left-0 right-0 h-px bg-default-200" />
                <span
                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2 h-2 rounded-full"
                  style={{
                    left: `${pct}%`,
                    backgroundColor: dotColor,
                    boxShadow: "0 0 0 1.5px hsl(var(--heroui-content1))",
                  }}
                  aria-label={`${wt.label} recency ${Math.round(pct)}%`}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
