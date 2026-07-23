import { useState } from "react";
import type {
  ProdStatusItem,
  RegistryImage,
  RegistryReposItem,
} from "../../../../api/types";
import { FeDriftDividerIcon } from "../../components/FeDriftDividerIcon";
import { ProdFeSnapshotSubheader } from "../../components/ProdFeSnapshotSubheader";
import { SbxFeSnapshotSubheader } from "../../components/SbxFeSnapshotSubheader";
import { ProdFeDetailPanel } from "../prod/ProdFeDetailPanel";
import { SbxFeDetailPanel } from "../sbx/SbxFeDetailPanel";
import { FeRegistryPushGuide } from "../sbx/push-guide/FeRegistryPushGuide";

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

/** Detail panel unificado del FE (opción FE-A). Layout 2-col con banners
 *  Sandbox/Producción arriba (paridad de altura garantizada por estructura
 *  espejada en `SbxFeSnapshotSubheader` y `ProdFeSnapshotSubheader`) y un
 *  `FeDriftDividerIcon` flotando sobre el divisor vertical para señalizar
 *  el estado sbx↔prod at-a-glance. El slug del FP vive dentro de cada
 *  banner (sección "row 2") — no hay una línea outer separada.
 *
 *  El modal `FeRegistryPushGuide` y su estado `pushGuideOpen` viven acá
 *  (hoisted desde `SbxFeDetailPanel`) porque el botón "Cómo pushear"
 *  ahora está en el banner Sbx, que es hijo directo de este panel. */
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
  const displayName =
    registryItem.name !== fpSlug ? registryItem.name : null;
  const [pushGuideOpen, setPushGuideOpen] = useState(false);

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="relative border-b border-divider flex-shrink-0">
        <div className="grid grid-cols-1 xl:grid-cols-2">
          <SbxFeSnapshotSubheader
            fpSlug={fpSlug}
            displayName={displayName}
            currentTag={sbxCurrentTag}
            onOpenPushGuide={() => setPushGuideOpen(true)}
            onOpenLogs={() => onOpenDrawer(`logs:${fpSlug}`)}
          />
          <div className="border-t xl:border-t-0 xl:border-l border-divider">
            <ProdFeSnapshotSubheader
              fpSlug={fpSlug}
              displayName={displayName}
              remote={prodItem?.remote ?? null}
            />
          </div>
        </div>
        <FeDriftDividerIcon
          sbxTag={sbxCurrentTag}
          prodTag={prodCurrentTag}
          className="hidden xl:inline-flex absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10"
        />
      </div>

      <div className="flex-1 grid grid-cols-1 xl:grid-cols-2 gap-0 min-h-0 overflow-hidden">
        <div className="min-h-0 overflow-hidden border-b xl:border-b-0 xl:border-r border-divider">
          <SbxFeDetailPanel
            item={registryItem}
            currentTag={sbxCurrentTag}
            prodTagByRepo={prodTagByRepo}
            onMountVersion={onMountVersion}
            onPromoteToProd={onPromoteFromSbx}
            onOpenDrawer={(k) => onOpenDrawer(`sbx:${k}`)}
          />
        </div>
        <div className="min-h-0 overflow-hidden">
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

      <FeRegistryPushGuide
        fpSlug={fpSlug}
        isOpen={pushGuideOpen}
        onClose={() => setPushGuideOpen(false)}
      />
    </div>
  );
}
