import type { LocalDev } from "../../../../api/types";
import type { ServiceRow } from "../ServiceRow";

/** Entidad hovereada dentro del `<LeaseGraph>`. Unificado en un solo
 *  useState (regla 6) para evitar múltiples booleanos y desalineación. */
export interface HoveredEntity {
  /** Slug del sandbox hovereado en la columna 1. */
  sandboxSlug: string | null;
  /** Label del worktree hovereado en la columna 2 (drill-down opcional
   *  sobre el sandbox activo). */
  worktreeLabel: string | null;
}

export const HOVERED_EMPTY: HoveredEntity = {
  sandboxSlug: null,
  worktreeLabel: null,
};

export interface LeaseGraphProps {
  /** Rows con lease activo. El consumidor las filtra antes de pasar. */
  rows: ServiceRow[];
  devsById: Map<number, LocalDev>;
  /** Click en un sandbox → abrir su detalle profundo (drawer/tabs). */
  onSelectSlug: (slug: string) => void;
}
