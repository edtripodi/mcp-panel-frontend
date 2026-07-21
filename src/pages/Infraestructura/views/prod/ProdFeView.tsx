import { Spinner } from "@heroui/spinner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { getProdStatus, getRegistryRepos } from "../../../../api/prodRegistry";
import type {
  ProdStatusItem,
  RegistryImage,
} from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { ProdConfirmPromoteModal } from "../../../Deployments/components/ProdConfirmPromoteModal";
import { ProdDeployProgressModal } from "../../../Deployments/components/ProdDeployProgressModal";
import type { DeploymentsModalView } from "../../../Deployments/types/modalView";
import { InfraDetailDrawer } from "../../components/InfraDetailDrawer";
import { useInfraFilters } from "../../hooks/useInfraFilters";
import { ProdFeDetailPanel } from "./ProdFeDetailPanel";
import { ProdFeMinicardList } from "./ProdFeMinicardList";

/** Vista Prod/FE al layout canónico 2col + drawer (Fase 1 de #2114).
 *  Reemplaza el toggle table|cards de la ex-`DeploymentsPage` por master-
 *  detail persistente en URL (`?slug=`). El drawer overlay-a solo col 2 —
 *  col 1 sigue interactiva para cambiar de FP sin cerrar el drawer.
 *
 *  Query keys legacy `["getProdStatus"]`/`["getRegistryRepos"]` preservadas
 *  en esta fase para no romper el `qc.invalidateQueries` interno de
 *  `ProdDeployProgressModal`. Rename a `["infra","prod","fe",...]` se hace
 *  en Fase 5 (cleanup) cuando los modales se muevan a `Infraestructura/`. */
export function ProdFeView() {
  const { filters, patchFilters } = useInfraFilters();
  const qc = useQueryClient();
  const [modalView, setModalView] = useState<DeploymentsModalView>(null);

  const statusQuery = useQuery({
    queryKey: ["getProdStatus"],
    queryFn: getProdStatus,
  });

  const reposQuery = useQuery({
    queryKey: ["getRegistryRepos"],
    queryFn: getRegistryRepos,
    staleTime: 30_000,
  });

  const imagesByRepo = useMemo(() => {
    const map = new Map<string, RegistryImage[]>();
    if (!reposQuery.data) return map;
    for (const fp of reposQuery.data.items) {
      for (const repo of fp.repos) {
        const sorted = [...repo.images].sort((a, b) => {
          if (a.pushed_at == null && b.pushed_at == null) return 0;
          if (a.pushed_at == null) return 1;
          if (b.pushed_at == null) return -1;
          return b.pushed_at.localeCompare(a.pushed_at);
        });
        map.set(repo.repo, sorted);
      }
    }
    return map;
  }, [reposQuery.data]);

  const selectedItem: ProdStatusItem | null = useMemo(() => {
    if (!filters.slug || !statusQuery.data) return null;
    return (
      statusQuery.data.items.find((it) => it.fp_slug === filters.slug) ?? null
    );
  }, [filters.slug, statusQuery.data]);

  const selectedImages = useMemo(() => {
    if (!selectedItem?.remote?.image_repo) return [];
    return imagesByRepo.get(selectedItem.remote.image_repo) ?? [];
  }, [selectedItem, imagesByRepo]);

  const handlePromote = (input: {
    fpSlug: string;
    imageRepo: string;
    currentTag: string | null;
    targetTag: string;
  }) => {
    const targetImg = selectedImages.find((i) => i.tag === input.targetTag);
    const currentImg = input.currentTag
      ? selectedImages.find((i) => i.tag === input.currentTag)
      : null;
    const isRollback =
      !!currentImg?.pushed_at &&
      !!targetImg?.pushed_at &&
      targetImg.pushed_at < currentImg.pushed_at;
    setModalView({ kind: "confirm-promote", ...input, isRollback });
  };

  return (
    <div className="flex flex-col gap-3 flex-1 min-h-0">
      {statusQuery.isLoading && (
        <div className="flex items-center gap-2 text-default-500 flex-shrink-0">
          <Spinner size="sm" />
          <span className="text-sm">Cargando estado de producción…</span>
        </div>
      )}

      {statusQuery.error && <ApiErrorMessage error={statusQuery.error} />}

      {statusQuery.data && !statusQuery.data.remote_reachable && (
        <div className="rounded-md border border-warning-200 bg-warning-50 p-3 text-sm text-warning-800 flex-shrink-0">
          El host de producción (10.66.66.1) no está respondiendo. Se muestra
          el historial local; el estado en vivo por FP quedó no disponible.
          {statusQuery.data.remote_error && (
            <span className="block mt-1 text-xs text-warning-700">
              Detalle: {statusQuery.data.remote_error}
            </span>
          )}
        </div>
      )}

      {reposQuery.data && !reposQuery.data.registry_reachable && (
        <div className="rounded-md border border-warning-200 bg-warning-50 p-3 text-sm text-warning-800 flex-shrink-0">
          El registry no está respondiendo. Los selectores de tag caen al
          cache local (parcial).
        </div>
      )}

      {reposQuery.error && <ApiErrorMessage error={reposQuery.error} />}

      {statusQuery.data && (
        <div className="grid grid-cols-1 xl:grid-cols-5 gap-4 flex-1 min-h-0 overflow-hidden">
          <div className="xl:col-span-1 flex flex-col min-h-0 overflow-hidden border border-divider rounded-lg bg-content1">
            <div className="p-3 border-b border-divider flex-shrink-0">
              <h2 className="text-xs font-semibold text-default-700 uppercase tracking-wide">
                FrontendProjects ({statusQuery.data.items.length})
              </h2>
            </div>
            <div className="flex-1 overflow-auto">
              <ProdFeMinicardList
                items={statusQuery.data.items}
                imagesByRepo={imagesByRepo}
                selectedSlug={filters.slug}
                onSelect={(slug) => patchFilters({ slug, drawer: null })}
              />
            </div>
          </div>

          <div className="xl:col-span-4 relative flex flex-col min-h-0 overflow-hidden border border-divider rounded-lg bg-content1">
            {selectedItem ? (
              <ProdFeDetailPanel
                item={selectedItem}
                images={selectedImages}
                remoteReachable={statusQuery.data.remote_reachable}
                onPromote={handlePromote}
                onOpenDrawer={(drawerKey) =>
                  patchFilters({ drawer: drawerKey })
                }
              />
            ) : (
              <div className="flex-1 flex items-center justify-center p-8">
                <p className="text-sm text-default-500 text-center max-w-xs">
                  Seleccioná un FrontendProject de la izquierda para ver el
                  detalle: tag corriendo, imágenes disponibles del registry e
                  historial de promociones.
                </p>
              </div>
            )}
            <InfraDetailDrawer
              isOpen={!!filters.drawer && !!selectedItem}
              onClose={() => patchFilters({ drawer: null })}
              title={selectedItem?.fp_slug ?? ""}
              subtitle={filters.drawer ?? undefined}
            >
              {selectedItem && filters.drawer && (
                <DrawerContent
                  item={selectedItem}
                  drawerKey={filters.drawer}
                  images={selectedImages}
                />
              )}
            </InfraDetailDrawer>
          </div>
        </div>
      )}

      {modalView?.kind === "confirm-promote" && (
        <ProdConfirmPromoteModal
          fpSlug={modalView.fpSlug}
          imageRepo={modalView.imageRepo}
          currentTag={modalView.currentTag}
          targetTag={modalView.targetTag}
          isRollback={modalView.isRollback}
          onConfirmed={(remoteMountId) => {
            const view = modalView;
            if (view?.kind !== "confirm-promote") return;
            setModalView({
              kind: "mount-progress",
              remoteMountId,
              fpSlug: view.fpSlug,
              tag: view.targetTag,
            });
          }}
          onCancel={() => setModalView(null)}
        />
      )}

      {modalView?.kind === "mount-progress" && (
        <ProdDeployProgressModal
          remoteMountId={modalView.remoteMountId}
          fpSlug={modalView.fpSlug}
          tag={modalView.tag}
          onClose={() => {
            setModalView(null);
            qc.invalidateQueries({ queryKey: ["getProdStatus"] });
          }}
        />
      )}
    </div>
  );
}

// ---- Drawer content dispatcher ------------------------------------

function DrawerContent({
  item,
  drawerKey,
  images,
}: {
  item: ProdStatusItem;
  drawerKey: string;
  images: RegistryImage[];
}) {
  if (drawerKey.startsWith("img:")) {
    const tag = drawerKey.slice(4);
    const image = images.find((i) => i.tag === tag);
    if (!image) {
      return (
        <p className="p-4 text-sm text-default-500">
          Imagen <code className="font-mono">{tag}</code> no encontrada en el
          listado del registry.
        </p>
      );
    }
    return (
      <div className="p-4 space-y-3">
        <h3 className="text-sm font-semibold text-foreground">
          Imagen del registry
        </h3>
        <DrawerFieldList>
          <DrawerField label="Tag" value={image.tag} mono />
          <DrawerField label="Digest" value={image.digest ?? "—"} mono breakAll />
          <DrawerField
            label="Pusheado por"
            value={
              image.pushed_by
                ? `${image.pushed_by.name} (${image.pushed_by.email})`
                : "—"
            }
          />
          <DrawerField label="Pusheado en" value={image.pushed_at ?? "—"} />
          <DrawerField label="Size" value={formatBytes(image.size_bytes)} />
          <DrawerField label="Media type" value={image.media_type} mono />
          <DrawerField
            label="Tracked"
            value={image.tracked ? "sí" : "no (pre-atribución)"}
          />
        </DrawerFieldList>
      </div>
    );
  }
  if (drawerKey.startsWith("promo:")) {
    const id = Number.parseInt(drawerKey.slice(6), 10);
    const promo = item.promotions.history.find((p) => p.id === id);
    if (!promo) {
      return (
        <p className="p-4 text-sm text-default-500">
          Promoción #{id} no encontrada en el historial.
        </p>
      );
    }
    return (
      <div className="p-4 space-y-3">
        <h3 className="text-sm font-semibold text-foreground">
          Promoción #{promo.id}
        </h3>
        <DrawerFieldList>
          <DrawerField label="Tag" value={promo.tag} mono />
          <DrawerField label="Status" value={promo.status} />
          <DrawerField
            label="Requester"
            value={`${promo.requested_by.name} (${promo.requested_by.email})`}
          />
          <DrawerField label="Cuándo" value={promo.created_at} />
          {promo.detail && (
            <DrawerField label="Detalle" value={promo.detail} tone="danger" />
          )}
        </DrawerFieldList>
      </div>
    );
  }
  return (
    <p className="p-4 text-sm text-default-500">
      Sin contenido para <code className="font-mono">{drawerKey}</code>.
    </p>
  );
}

function DrawerFieldList({ children }: { children: React.ReactNode }) {
  return (
    <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-2 text-xs">
      {children}
    </dl>
  );
}

function DrawerField({
  label,
  value,
  mono = false,
  breakAll = false,
  tone,
}: {
  label: string;
  value: string;
  mono?: boolean;
  breakAll?: boolean;
  tone?: "danger";
}) {
  const toneClass = tone === "danger" ? "text-danger-700" : "text-default-700";
  return (
    <>
      <dt className="text-default-500 uppercase tracking-wide text-[10px] pt-0.5">
        {label}
      </dt>
      <dd
        className={[
          toneClass,
          mono ? "font-mono" : "",
          breakAll ? "break-all" : "",
        ]
          .filter(Boolean)
          .join(" ")}
      >
        {value}
      </dd>
    </>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  }
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}
