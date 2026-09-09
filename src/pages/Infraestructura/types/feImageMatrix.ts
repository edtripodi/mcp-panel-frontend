import type {
  FeMountRequestRow,
  Promotion,
  RegistryImage,
} from "../../../api/types";

/** Modelo image-céntrico del panel FE — espeja estructuralmente a
 *  `BeCommitMatrix` pero con imágenes en lugar de commits. Un grupo por
 *  repo del FP; una fila por tag. */
export interface FeImageMatrix {
  fpSlug: string;
  groups: readonly FeImageGroup[];
  imageRowCount: number;
}

export interface FeImageGroup {
  repo: string;
  rows: readonly FeImageRow[];
}

/** Una fila = un tag de un repo. `key` sirve como clave estable para React
 *  y para el deep-link `?c=<key>` de la fila expandida. Formato canónico:
 *  `${repo}::${tag}` — con `::` para tolerar tags con `:` (poco común pero
 *  posible en OCI). */
export interface FeImageRow {
  key: string;
  repo: string;
  tag: string;
  image: RegistryImage;
  sbx: {
    /** `current_mounted.tag === row.tag && current_mounted.repo === row.repo`. */
    isMounted: boolean;
    /** Pedido en vuelo (`pending`/`running`) que apunta a este tag; sirve
     *  para chip live en la col Sandbox. `null` si nada pendiente. */
    activeRequest: FeMountRequestRow | null;
  };
  prod: {
    /** `remote.image_repo === row.repo && remote.current_tag === row.tag`. */
    isCurrent: boolean;
    /** Última promoción registrada de este tag (para `ConfirmationChip`). */
    lastPromotion: Promotion | null;
  };
}

export function feMatrixGroupKey(g: FeImageGroup): string {
  return `repo:${g.repo}`;
}

export function feMatrixRowKey(repo: string, tag: string): string {
  return `${repo}::${tag}`;
}
