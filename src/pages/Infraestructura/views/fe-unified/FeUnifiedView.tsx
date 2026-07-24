import { Button } from "@heroui/button";
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from "@heroui/modal";
import { Spinner } from "@heroui/spinner";
import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { postRegistryMount } from "../../../../api/managementClient";
import { getProdStatus, getRegistryRepos } from "../../../../api/prodRegistry";
import type {
  ProdStatusItem,
  RegistryImage,
  RegistryReposItem,
} from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { ProdConfirmPromoteModal } from "../../../Deployments/components/ProdConfirmPromoteModal";
import { ProdDeployProgressModal } from "../../../Deployments/components/ProdDeployProgressModal";
import type { DeploymentsModalView } from "../../../Deployments/types/modalView";
import { formatDateTime } from "../../../Plans/utils/formatDateTime";
import { InfraDetailDrawer } from "../../components/InfraDetailDrawer";
import {
  InfraLogsDrawerBody, parseLogsDrawerKey,
} from "../../components/InfraLogsDrawerBody";
import { useInfraFilters } from "../../hooks/useInfraFilters";
import { SbxFeMinicardList } from "../sbx/SbxFeMinicardList";
import { FeUnifiedDetailPanel } from "./FeUnifiedDetailPanel";

type ConfirmMountView =
  | { kind: "mount"; fpSlug: string; repo: string; tag: string }
  | null;

function pickCurrentTag(item: RegistryReposItem | null): string | null {
  if (!item) return null;
  let bestTag: string | null = null;
  let bestAt: string | null = null;
  for (const repo of item.repos) {
    for (const img of repo.images) {
      if (!img.pushed_at) continue;
      if (!bestAt || img.pushed_at > bestAt) {
        bestAt = img.pushed_at;
        bestTag = img.tag;
      }
    }
  }
  return bestTag;
}

/** Vista unificada FE (Fase 2 de #2180). Reemplaza a las ex `SbxFeView` +
 *  `ProdFeView`. Layout: minicards izq (1/5), detail panel unificado der
 *  (4/5). El detail panel splitea Sbx (col izq) + Prod (col der) al
 *  `xl:grid-cols-2`; en < xl apila.
 *
 *  Reusa las query keys legacy `["getRegistryRepos"]` + `["getProdStatus"]`
 *  para dedup automático (los invalidate de `ProdDeployProgressModal` y de
 *  la mutation de mount sandbox siguen funcionando sin cambios).
 *
 *  Drawer keys van prefijados por origen: `sbx:img:<repo>:<tag>` (registry
 *  entry desde Sbx), `prod:img:<tag>` (registry entry desde Prod), o
 *  `prod:promo:<id>` (histórico de promociones). El dispatcher interno
 *  desambigua por prefijo. */
export function FeUnifiedView() {
  const { filters, patchFilters } = useInfraFilters();
  const qc = useQueryClient();
  const [confirmMount, setConfirmMount] = useState<ConfirmMountView>(null);
  const [prodModal, setProdModal] = useState<DeploymentsModalView>(null);

  const reposQuery = useQuery({
    queryKey: ["getRegistryRepos"],
    queryFn: getRegistryRepos,
    staleTime: 30_000,
  });

  const prodStatusQuery = useQuery({
    queryKey: ["getProdStatus"],
    queryFn: getProdStatus,
  });

  const mountMutation = useMutation({
    mutationFn: (input: { repo: string; tag: string }) =>
      postRegistryMount({ repo: input.repo, tag: input.tag }),
    onSuccess: () => {
      setConfirmMount(null);
      qc.invalidateQueries({ queryKey: ["getRegistryRepos"] });
    },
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

  const prodItemBySlug = useMemo(() => {
    const map = new Map<string, ProdStatusItem>();
    for (const it of prodStatusQuery.data?.items ?? []) {
      map.set(it.fp_slug, it);
    }
    return map;
  }, [prodStatusQuery.data]);

  const selectedRegistryItem: RegistryReposItem | null = useMemo(() => {
    if (!filters.slug || !reposQuery.data) return null;
    return (
      reposQuery.data.items.find((it) => it.fp_slug === filters.slug) ?? null
    );
  }, [filters.slug, reposQuery.data]);

  const selectedProdItem = filters.slug
    ? (prodItemBySlug.get(filters.slug) ?? null)
    : null;

  const sbxCurrentTag = useMemo(
    () => pickCurrentTag(selectedRegistryItem),
    [selectedRegistryItem],
  );

  const prodTagByRepo = useMemo(() => {
    const map = new Map<string, string>();
    const remote = selectedProdItem?.remote;
    if (remote?.image_repo && remote.current_tag) {
      map.set(remote.image_repo, remote.current_tag);
    }
    return map;
  }, [selectedProdItem]);

  const prodImages = useMemo(() => {
    const repo = selectedProdItem?.remote?.image_repo;
    if (!repo) return [];
    return imagesByRepo.get(repo) ?? [];
  }, [selectedProdItem, imagesByRepo]);

  const handleMountVersion = (input: { repo: string; tag: string }) => {
    if (!selectedRegistryItem) return;
    setConfirmMount({
      kind: "mount",
      fpSlug: selectedRegistryItem.fp_slug,
      repo: input.repo,
      tag: input.tag,
    });
  };

  const handlePromoteFromSbx = (input: { repo: string; tag: string }) => {
    if (!selectedRegistryItem || !selectedProdItem?.remote?.image_repo) {
      // Sin remote de prod no podemos disparar el flow de promote. En vez
      // de fallar silencioso, sugerimos abrir el drawer para inspección.
      patchFilters({ drawer: `sbx:img:${input.repo}:${input.tag}` });
      return;
    }
    setProdModal({
      kind: "confirm-promote",
      fpSlug: selectedRegistryItem.fp_slug,
      imageRepo: selectedProdItem.remote.image_repo,
      currentTag: selectedProdItem.remote.current_tag ?? null,
      targetTag: input.tag,
      isRollback: false,
    });
  };

  const handlePromoteFromProd = (input: {
    fpSlug: string;
    imageRepo: string;
    currentTag: string | null;
    targetTag: string;
  }) => {
    const targetImg = prodImages.find((i) => i.tag === input.targetTag);
    const currentImg = input.currentTag
      ? prodImages.find((i) => i.tag === input.currentTag)
      : null;
    const isRollback =
      !!currentImg?.pushed_at &&
      !!targetImg?.pushed_at &&
      targetImg.pushed_at < currentImg.pushed_at;
    setProdModal({ kind: "confirm-promote", ...input, isRollback });
  };

  const remoteReachable = prodStatusQuery.data?.remote_reachable ?? false;

  return (
    <div className="flex flex-col gap-3 flex-1 min-h-0">
      {reposQuery.isLoading && (
        <div className="flex items-center gap-2 text-default-500 flex-shrink-0">
          <Spinner size="sm" />
          <span className="text-sm">Cargando imágenes del registry…</span>
        </div>
      )}

      {reposQuery.error && <ApiErrorMessage error={reposQuery.error} />}
      {prodStatusQuery.error && (
        <ApiErrorMessage error={prodStatusQuery.error} />
      )}

      {reposQuery.data && !reposQuery.data.registry_reachable && (
        <div className="rounded-md border border-warning-200 bg-warning-50 p-3 text-sm text-warning-800 flex-shrink-0">
          El registry no está respondiendo. El listado cae al cache local
          (parcial) — algunos tags pueden faltar.
        </div>
      )}

      {prodStatusQuery.data && !prodStatusQuery.data.remote_reachable && (
        <div className="rounded-md border border-warning-200 bg-warning-50 p-3 text-sm text-warning-800 flex-shrink-0">
          El host de producción no está respondiendo. Se muestra el
          historial local; el estado en vivo por FP quedó no disponible.
          {prodStatusQuery.data.remote_error && (
            <span className="block mt-1 text-xs text-warning-700">
              Detalle: {prodStatusQuery.data.remote_error}
            </span>
          )}
        </div>
      )}

      {reposQuery.data && (
        <div className="grid grid-cols-1 xl:grid-cols-5 gap-4 flex-1 min-h-0 overflow-hidden">
          <div className="xl:col-span-1 flex flex-col min-h-0 overflow-hidden border border-divider rounded-lg bg-content1">
            <div className="p-3 border-b border-divider flex-shrink-0">
              <h2 className="text-xs font-semibold text-default-700 uppercase tracking-wide">
                FrontendProjects ({reposQuery.data.items.length})
              </h2>
            </div>
            <div className="flex-1 overflow-auto">
              <SbxFeMinicardList
                items={reposQuery.data.items}
                selectedSlug={filters.slug}
                onSelect={(slug) => patchFilters({ slug, drawer: null })}
              />
            </div>
          </div>

          <div className="xl:col-span-4 relative flex flex-col min-h-0 overflow-hidden border border-divider rounded-lg bg-content1">
            {selectedRegistryItem ? (
              <FeUnifiedDetailPanel
                fpSlug={selectedRegistryItem.fp_slug}
                registryItem={selectedRegistryItem}
                sbxCurrentTag={sbxCurrentTag}
                prodTagByRepo={prodTagByRepo}
                prodItem={selectedProdItem}
                prodImages={prodImages}
                remoteReachable={remoteReachable}
                onMountVersion={handleMountVersion}
                onPromoteFromSbx={handlePromoteFromSbx}
                onPromoteFromProd={handlePromoteFromProd}
                onOpenDrawer={(k) => patchFilters({ drawer: k })}
              />
            ) : (
              <div className="flex-1 flex items-center justify-center p-8">
                <p className="text-sm text-default-500 text-center max-w-xs">
                  Seleccioná un FrontendProject de la izquierda para ver
                  sandbox + producción lado a lado.
                </p>
              </div>
            )}
            <InfraDetailDrawer
              isOpen={!!filters.drawer && !!selectedRegistryItem}
              onClose={() => patchFilters({ drawer: null })}
              title={selectedRegistryItem?.fp_slug ?? ""}
              subtitle={filters.drawer ?? undefined}
            >
              {selectedRegistryItem && filters.drawer && (
                <FeDrawerContent
                  drawerKey={filters.drawer}
                  registryItem={selectedRegistryItem}
                  prodItem={selectedProdItem}
                  prodImages={prodImages}
                  onOpenDrawer={(k) => patchFilters({ drawer: k })}
                />
              )}
            </InfraDetailDrawer>
          </div>
        </div>
      )}

      {confirmMount?.kind === "mount" && (
        <ConfirmMountModal
          fpSlug={confirmMount.fpSlug}
          repo={confirmMount.repo}
          tag={confirmMount.tag}
          currentTag={sbxCurrentTag}
          isPending={mountMutation.isPending}
          error={mountMutation.error}
          onConfirm={() =>
            mountMutation.mutate({
              repo: confirmMount.repo,
              tag: confirmMount.tag,
            })
          }
          onCancel={() => {
            setConfirmMount(null);
            mountMutation.reset();
          }}
        />
      )}

      {prodModal?.kind === "confirm-promote" && (
        <ProdConfirmPromoteModal
          fpSlug={prodModal.fpSlug}
          imageRepo={prodModal.imageRepo}
          currentTag={prodModal.currentTag}
          targetTag={prodModal.targetTag}
          isRollback={prodModal.isRollback}
          onConfirmed={(remoteMountId) => {
            const view = prodModal;
            if (view?.kind !== "confirm-promote") return;
            setProdModal({
              kind: "mount-progress",
              remoteMountId,
              fpSlug: view.fpSlug,
              tag: view.targetTag,
            });
          }}
          onCancel={() => setProdModal(null)}
        />
      )}

      {prodModal?.kind === "mount-progress" && (
        <ProdDeployProgressModal
          remoteMountId={prodModal.remoteMountId}
          fpSlug={prodModal.fpSlug}
          tag={prodModal.tag}
          onClose={() => {
            setProdModal(null);
            qc.invalidateQueries({ queryKey: ["getProdStatus"] });
          }}
        />
      )}
    </div>
  );
}

// ---- Confirm mount modal (sbx) --------------------------------------

function ConfirmMountModal({
  fpSlug,
  repo,
  tag,
  currentTag,
  isPending,
  error,
  onConfirm,
  onCancel,
}: {
  fpSlug: string;
  repo: string;
  tag: string;
  currentTag: string | null;
  isPending: boolean;
  error: unknown;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal isOpen size="md" onClose={onCancel}>
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          <span>Volver la sandbox a esta versión</span>
        </ModalHeader>
        <ModalBody className="space-y-3">
          <p className="text-sm text-default-700">
            Vas a montar la imagen <code className="font-mono">{repo}:{tag}</code>{" "}
            como contenedor de sandbox del FP{" "}
            <code className="font-mono">{fpSlug}</code>.
          </p>
          {currentTag && currentTag !== tag && (
            <div className="rounded-md border border-default-200 bg-default-50 p-3 text-xs text-default-700">
              Reemplaza a la versión actualmente montada:{" "}
              <code className="font-mono">{currentTag}</code>.
            </div>
          )}
          <div className="rounded-md border border-default-200 bg-default-50 p-3 text-xs text-default-500">
            Esto ejecuta <code>docker rm -f</code> +{" "}
            <code>docker run</code> sobre el contenedor del FP en sandbox
            (`swap`). Idempotente por image-id: si ya corre esa versión,
            responde <code>ignored_same_digest</code>.
          </div>
          {error != null && <ApiErrorMessage error={error} />}
        </ModalBody>
        <ModalFooter>
          <Button size="sm" variant="light" onPress={onCancel}>
            Cancelar
          </Button>
          <Button
            size="sm"
            color="secondary"
            onPress={onConfirm}
            isLoading={isPending}
          >
            Volver a esta versión
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

// ---- Drawer dispatcher --------------------------------------------

function FeDrawerContent({
  drawerKey,
  registryItem,
  prodItem,
  prodImages,
  onOpenDrawer,
}: {
  drawerKey: string;
  registryItem: RegistryReposItem;
  prodItem: ProdStatusItem | null;
  prodImages: RegistryImage[];
  onOpenDrawer: (key: string) => void;
}) {
  const logsKey = parseLogsDrawerKey(drawerKey);
  if (logsKey) {
    // Los FE tienen un solo componente (`web`, los access logs de nginx), así
    // que el key nunca trae sufijo — el selector de componentes no aparece.
    return (
      <InfraLogsDrawerBody
        slug={logsKey.slug}
        component={logsKey.component}
        onChangeComponent={(component) =>
          onOpenDrawer(
            component
              ? `logs:${logsKey.slug}:${component}`
              : `logs:${logsKey.slug}`,
          )
        }
      />
    );
  }
  if (drawerKey.startsWith("sbx:img:")) {
    // Formato `sbx:img:<repo>:<tag>` — mismos datos que la fila del registry.
    const rest = drawerKey.slice("sbx:img:".length);
    const sep = rest.indexOf(":");
    if (sep < 0) return <InvalidKey drawerKey={drawerKey} />;
    const repoName = rest.slice(0, sep);
    const tag = rest.slice(sep + 1);
    const repo = registryItem.repos.find((r) => r.repo === repoName);
    const image = repo?.images.find((i) => i.tag === tag);
    if (!image) return <NotFoundKey drawerKey={drawerKey} />;
    return (
      <div className="p-4 space-y-3">
        <h3 className="text-sm font-semibold text-foreground">
          {repoName}:{image.tag} (sandbox)
        </h3>
        <ImageDetailList image={image} />
      </div>
    );
  }
  if (drawerKey.startsWith("prod:img:")) {
    const tag = drawerKey.slice("prod:img:".length);
    const image = prodImages.find((i) => i.tag === tag);
    if (!image) return <NotFoundKey drawerKey={drawerKey} />;
    return (
      <div className="p-4 space-y-3">
        <h3 className="text-sm font-semibold text-foreground">
          Imagen del registry (prod)
        </h3>
        <ImageDetailList image={image} />
      </div>
    );
  }
  if (drawerKey.startsWith("prod:promo:")) {
    const id = Number.parseInt(drawerKey.slice("prod:promo:".length), 10);
    const promo = prodItem?.promotions.history.find((p) => p.id === id);
    if (!promo) return <NotFoundKey drawerKey={drawerKey} />;
    return (
      <div className="p-4 space-y-3">
        <h3 className="text-sm font-semibold text-foreground">
          Promoción #{promo.id}
        </h3>
        <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-2 text-xs">
          <DrawerTerm>Tag</DrawerTerm>
          <DrawerDesc mono>{promo.tag}</DrawerDesc>
          <DrawerTerm>Status</DrawerTerm>
          <DrawerDesc>{promo.status}</DrawerDesc>
          <DrawerTerm>Requester</DrawerTerm>
          <DrawerDesc>
            {promo.requested_by.name} ({promo.requested_by.email})
          </DrawerDesc>
          <DrawerTerm>Cuándo</DrawerTerm>
          <DrawerDesc>{formatDateTime(promo.created_at)}</DrawerDesc>
          {promo.detail && (
            <>
              <DrawerTerm>Detalle</DrawerTerm>
              <DrawerDesc className="text-danger-700">
                {promo.detail}
              </DrawerDesc>
            </>
          )}
        </dl>
      </div>
    );
  }
  return <InvalidKey drawerKey={drawerKey} />;
}

function ImageDetailList({ image }: { image: RegistryImage }) {
  return (
    <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-2 text-xs">
      <DrawerTerm>Digest</DrawerTerm>
      <DrawerDesc mono breakAll>
        {image.digest ?? "—"}
      </DrawerDesc>
      <DrawerTerm>Pusheado por</DrawerTerm>
      <DrawerDesc>
        {image.pushed_by
          ? image.pushed_by.username
            ? `@${image.pushed_by.username}`
            : `${image.pushed_by.name} (${image.pushed_by.email})`
          : "—"}
      </DrawerDesc>
      <DrawerTerm>Pusheado en</DrawerTerm>
      <DrawerDesc>
        {image.pushed_at ? formatDateTime(image.pushed_at) : "—"}
      </DrawerDesc>
      <DrawerTerm>Size</DrawerTerm>
      <DrawerDesc>{formatBytes(image.size_bytes)}</DrawerDesc>
      <DrawerTerm>Media type</DrawerTerm>
      <DrawerDesc mono>{image.media_type}</DrawerDesc>
      <DrawerTerm>Tracked</DrawerTerm>
      <DrawerDesc>
        {image.tracked ? "sí" : "no (pre-atribución)"}
      </DrawerDesc>
    </dl>
  );
}

function DrawerTerm({ children }: { children: React.ReactNode }) {
  return (
    <dt className="text-default-500 uppercase tracking-wide text-[10px] pt-0.5">
      {children}
    </dt>
  );
}

function DrawerDesc({
  children,
  mono = false,
  breakAll = false,
  className = "",
}: {
  children: React.ReactNode;
  mono?: boolean;
  breakAll?: boolean;
  className?: string;
}) {
  return (
    <dd
      className={[
        className || "text-default-700",
        mono ? "font-mono" : "",
        breakAll ? "break-all" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {children}
    </dd>
  );
}

function NotFoundKey({ drawerKey }: { drawerKey: string }) {
  return (
    <p className="p-4 text-sm text-default-500">
      No se encontró contenido para <code className="font-mono">{drawerKey}</code>.
    </p>
  );
}

function InvalidKey({ drawerKey }: { drawerKey: string }) {
  return (
    <p className="p-4 text-sm text-default-500">
      Key inválida: <code className="font-mono">{drawerKey}</code>.
    </p>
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

