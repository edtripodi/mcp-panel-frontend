import type {
  ProdStatusItem,
  RegistryImage,
  RegistryReposItem,
} from "../../../../api/types";
import { FeDriftChip } from "../../components/FeDriftChip";
import { ProdFeDetailPanel } from "../prod/ProdFeDetailPanel";
import { SbxFeDetailPanel } from "../sbx/SbxFeDetailPanel";

interface Props {
  fpSlug: string;
  /** Datos de registry (fuente Sbx). Presente siempre — la lista de FPs
   *  se construye desde `getRegistryRepos`. */
  registryItem: RegistryReposItem;
  /** Tag inferido como montado en sandbox (el más reciente por
   *  `pushed_at` entre todos los repos del FP). Calculado en el padre. */
  sbxCurrentTag: string | null;
  /** Map `image_repo → tag corriendo en prod` para este FP. */
  prodTagByRepo: Map<string, string>;
  /** Datos de prod (fuente `getProdStatus`). Puede ser null si el FP no
   *  está deployado en prod todavía. */
  prodItem: ProdStatusItem | null;
  /** Imágenes del registry filtradas al `image_repo` que corre en prod
   *  (para la tabla de "Imágenes disponibles" en la col derecha). */
  prodImages: RegistryImage[];
  /** Estado del remote de prod (`getProdStatus.remote_reachable`). Cuando
   *  es false, la col derecha muestra el aviso y deshabilita acciones. */
  remoteReachable: boolean;
  onMountVersion: (input: { repo: string; tag: string }) => void;
  onPromoteFromSbx: (input: { repo: string; tag: string }) => void;
  onPromoteFromProd: (input: {
    fpSlug: string;
    imageRepo: string;
    currentTag: string | null;
    targetTag: string;
  }) => void;
  /** Abrir drawer. Los keys se prefijan `sbx:` o `prod:` según origen
   *  para dispatch en el drawer del padre. */
  onOpenDrawer: (drawerKey: string) => void;
}

/** Detail panel unificado del FE (opción FE-A). Header top-level con
 *  slug + chip drift. Debajo, 2 columnas `xl:grid-cols-2` que embeben
 *  los paneles existentes Sbx (izq) y Prod (der) intactos.
 *
 *  Los slugs se duplican en las sub-headers (Sbx panel + Prod panel
 *  cada uno muestra el slug) — aceptado para MVP porque cada sub-header
 *  carga acciones/estado propios (Cómo pushear, StatusChip). */
export function FeUnifiedDetailPanel({
  fpSlug,
  registryItem,
  sbxCurrentTag,
  prodTagByRepo,
  prodItem,
  prodImages,
  remoteReachable,
  onMountVersion,
  onPromoteFromSbx,
  onPromoteFromProd,
  onOpenDrawer,
}: Props) {
  const prodCurrentTag = prodItem?.remote?.current_tag ?? null;

  return (
    <div className="flex flex-col h-full min-h-0">
      <header className="flex items-center justify-between gap-3 p-3 border-b border-divider flex-shrink-0">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-foreground truncate">
            {fpSlug}
          </h2>
          {registryItem.name !== fpSlug && (
            <p className="text-xs text-default-500 truncate mt-0.5">
              {registryItem.name}
            </p>
          )}
        </div>
        <FeDriftChip sbxTag={sbxCurrentTag} prodTag={prodCurrentTag} />
      </header>

      <div className="flex-1 grid grid-cols-1 xl:grid-cols-8 gap-0 min-h-0 overflow-hidden">
        <div className="xl:col-span-5 min-h-0 overflow-hidden border-b xl:border-b-0 xl:border-r border-divider">
          <SbxFeDetailPanel
            item={registryItem}
            currentTag={sbxCurrentTag}
            prodTagByRepo={prodTagByRepo}
            onMountVersion={onMountVersion}
            onPromoteToProd={onPromoteFromSbx}
            onOpenDrawer={(k) => onOpenDrawer(`sbx:${k}`)}
          />
        </div>
        <div className="xl:col-span-3 min-h-0 overflow-hidden">
          {prodItem ? (
            <ProdFeDetailPanel
              item={prodItem}
              images={prodImages}
              remoteReachable={remoteReachable}
              onPromote={onPromoteFromProd}
              onOpenDrawer={(k) => onOpenDrawer(`prod:${k}`)}
            />
          ) : (
            <div className="flex-1 h-full flex items-center justify-center p-6">
              <p className="text-sm text-default-500 text-center max-w-xs">
                Este FP aún no tiene un mount en producción. Promové una
                versión desde la sandbox para arrancar el ciclo.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
