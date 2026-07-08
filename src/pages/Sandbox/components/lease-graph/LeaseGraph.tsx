import { KeyRound } from "lucide-react";
import { useMemo, useState } from "react";
import { LeaseGraphDetailPanel } from "./LeaseGraphDetailPanel";
import { LeaseGraphSandboxList } from "./LeaseGraphSandboxList";
import { LeaseGraphWorktreeList } from "./LeaseGraphWorktreeList";
import { HOVERED_EMPTY, type HoveredEntity, type LeaseGraphProps } from "./types";

/** Orquestador de la vista jerárquica "Sandbox → Worktrees → Detalle".
 *  Reemplaza al `<ul>` plano de `LeaseRow` en `SandboxEmptyState`.
 *
 *  Layout responsive:
 *  - xl: grid 3 columnas (col-span-4 c/u sobre 12).
 *  - md: grid 2 columnas (col-span-4 c/u sobre 8) — col 3 se resuelve a
 *    drawer on-click (Fase 4).
 *  - mobile: accordion por sandbox (Fase 4).
 *
 *  Estado local unificado (regla 6). Vacío con hint contextual (regla 14).
 */
export function LeaseGraph(
  { rows, devsById, onSelectSlug }: LeaseGraphProps,
) {
  const [hovered, setHovered] = useState<HoveredEntity>(HOVERED_EMPTY);

  const hoveredSandbox = useMemo(
    () => (
      hovered.sandboxSlug == null
        ? null
        : rows.find((r) => r.service.slug === hovered.sandboxSlug) ?? null
    ),
    [rows, hovered.sandboxSlug],
  );

  if (rows.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed border-divider bg-content1 py-8 px-4 text-center">
        <KeyRound size={20} className="text-default-400" />
        <p className="text-sm font-medium text-foreground">
          Todos los sandboxes están libres.
        </p>
        <p className="text-xs text-default-500 max-w-md">
          No hay leases activos en este momento — tomá el que necesites
          desde el sidebar o el strip de arriba.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4 md:h-full md:items-start">
      <div className="col-span-4 md:col-span-4 xl:col-span-4">
        <LeaseGraphSandboxList
          sandboxes={rows}
          devsById={devsById}
          hovered={hovered}
          onHover={(slug) =>
            setHovered({ sandboxSlug: slug, worktreeLabel: null })}
          onSelect={onSelectSlug}
        />
      </div>
      <div className="hidden md:block md:col-span-4 xl:col-span-4 md:h-full md:min-h-0">
        <LeaseGraphWorktreeList
          sandbox={hoveredSandbox}
          hovered={hovered}
          onHover={(label) =>
            setHovered((prev) => ({ ...prev, worktreeLabel: label }))}
        />
      </div>
      <div className="hidden md:block md:col-span-8 xl:col-span-4 md:h-full md:min-h-0">
        <LeaseGraphDetailPanel
          sandbox={hoveredSandbox}
          hovered={hovered}
          devsById={devsById}
        />
      </div>
      <p className="col-span-4 md:hidden text-[11px] text-default-500 italic text-center px-2 pt-1">
        Tocá un sandbox para abrir el detalle con worktrees, historial y acciones.
      </p>
    </div>
  );
}
