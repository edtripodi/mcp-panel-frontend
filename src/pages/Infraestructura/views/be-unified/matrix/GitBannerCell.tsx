import { GitBranch } from "lucide-react";

export interface GitBannerCellProps {
  slug: string;
  /** Ramas de la matriz — sólo para contarlas. El catálogo completo vive en
   *  los headers de rama, que ya están todos en pantalla. */
  branchCount: number;
  /** Filas de commit visibles (post-dedupe). */
  commitCount: number;
  /** Chip opcional al lado del slug (ej. link al feature job asociado). */
  badge?: React.ReactNode;
  /** Acciones del banner. Hoy sólo el historial del mount. */
  actions?: React.ReactNode;
}

/** Celda 1 de la barra de banners de la matriz BE — **identidad del backend y
 *  nada más**.
 *
 *  Adelgazada a pedido del user ("el banner no debe mostrar más que la
 *  información básica, sin redundancia con el resto del panel"). Lo que se
 *  fue, y a dónde:
 *
 *  | se fue de acá            | ya estaba en                                |
 *  |--------------------------|---------------------------------------------|
 *  | `MatrixSectionStrip`     | los headers de rama — que son la lista de ramas, siempre visibles con el accordion exclusivo. El strip repetía cada nombre (el `canonical` del chip + el del header + el chip `canonical` del header eran las tres copias que reportó el user). |
 *  | resumen del lease        | la pastilla de lease del header de la rama apuntada, que además tiene ahí las acciones (release/steal). |
 *
 *  Queda el conteo, que es lo único agregado que ningún header responde
 *  solo. */
export function GitBannerCell({
  slug,
  branchCount,
  commitCount,
  badge,
  actions,
}: GitBannerCellProps) {
  return (
    <div className="min-w-0 h-full px-2 py-2 flex flex-col gap-1 justify-center">
      <div className="flex items-center gap-2 min-w-0">
        <GitBranch
          size={12}
          className="text-primary flex-shrink-0"
          aria-hidden="true"
        />
        <h2 className="text-sm font-semibold text-foreground truncate">
          {slug}
        </h2>
        {badge}
        {actions && (
          <div className="ml-auto flex items-center gap-1.5 flex-shrink-0">
            {actions}
          </div>
        )}
      </div>
      <div className="flex items-center gap-1.5 text-[11px] text-default-500">
        <span>
          {branchCount} {branchCount === 1 ? "rama" : "ramas"}
        </span>
        <span className="text-default-400">·</span>
        <span>
          {commitCount} {commitCount === 1 ? "commit" : "commits"}
        </span>
      </div>
    </div>
  );
}
