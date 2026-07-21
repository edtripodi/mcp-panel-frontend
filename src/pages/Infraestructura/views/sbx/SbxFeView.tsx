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
import { getProdStatus, getRegistryRepos } from "../../../../api/prodRegistry";
import { postRegistryMount } from "../../../../api/managementClient";
import type {
  ProdStatusResponse,
  RegistryImage,
  RegistryReposItem,
} from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { formatDateTime } from "../../../Plans/utils/formatDateTime";
import { InfraDetailDrawer } from "../../components/InfraDetailDrawer";
import { useInfraFilters } from "../../hooks/useInfraFilters";
import { SbxFeDetailPanel } from "./SbxFeDetailPanel";
import { SbxFeMinicardList } from "./SbxFeMinicardList";

type ConfirmView =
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

/** Cross-referencia `getProdStatus` con las `imageRepo` de un FP para
 *  armar el map `image_repo → tag en prod`. Cuando el remoto está unreachable
 *  o el FP no tiene mount activo en prod, el map queda vacío (defensivo). */
function buildProdTagByRepo(
  fpSlug: string,
  prodStatus: ProdStatusResponse | undefined,
): Map<string, string> {
  const map = new Map<string, string>();
  if (!prodStatus) return map;
  const fpItem = prodStatus.items.find((it) => it.fp_slug === fpSlug);
  const remote = fpItem?.remote;
  if (remote?.image_repo && remote.current_tag) {
    map.set(remote.image_repo, remote.current_tag);
  }
  return map;
}

/** Vista Sbx/FE (Fase 4 de #2114). Inventario de imágenes FE del registry
 *  por FP con 2 acciones inline: "Volver a esta versión" (mount manual
 *  sandbox, `POST /registry/mount`) y "Promover a prod" (cross-jump a
 *  Prod/FE con el tag preseleccionado).
 *
 *  Reutiliza `getRegistryRepos` con la MISMA queryKey `["getRegistryRepos"]`
 *  que Prod/FE — dedup automático de TanStack Query, un solo fetch cross-vista.
 *
 *  Gap conocido: no hay endpoint `GET /registry/sandbox-status` — "qué
 *  corre en sandbox" se infiere del `pushed_at` más reciente de todos los
 *  repos del FP (el auto-mount deja esa como activa). */
export function SbxFeView() {
  const { filters, patchFilters } = useInfraFilters();
  const qc = useQueryClient();
  const [confirmView, setConfirmView] = useState<ConfirmView>(null);

  const reposQuery = useQuery({
    queryKey: ["getRegistryRepos"],
    queryFn: getRegistryRepos,
    staleTime: 30_000,
  });

  const prodStatusQuery = useQuery({
    queryKey: ["getProdStatus"],
    queryFn: getProdStatus,
    staleTime: 30_000,
  });

  const mountMutation = useMutation({
    mutationFn: (input: { repo: string; tag: string }) =>
      postRegistryMount({ repo: input.repo, tag: input.tag }),
    onSuccess: () => {
      setConfirmView(null);
      qc.invalidateQueries({ queryKey: ["getRegistryRepos"] });
    },
  });

  const selectedItem: RegistryReposItem | null = useMemo(() => {
    if (!filters.slug || !reposQuery.data) return null;
    return (
      reposQuery.data.items.find((it) => it.fp_slug === filters.slug) ?? null
    );
  }, [filters.slug, reposQuery.data]);

  const currentTag = useMemo(
    () => pickCurrentTag(selectedItem),
    [selectedItem],
  );

  const prodTagByRepo = useMemo(
    () =>
      buildProdTagByRepo(selectedItem?.fp_slug ?? "", prodStatusQuery.data),
    [selectedItem?.fp_slug, prodStatusQuery.data],
  );

  const handleMountVersion = (input: { repo: string; tag: string }) => {
    if (!selectedItem) return;
    setConfirmView({
      kind: "mount",
      fpSlug: selectedItem.fp_slug,
      repo: input.repo,
      tag: input.tag,
    });
  };

  const handlePromoteToProd = (input: { repo: string; tag: string }) => {
    if (!selectedItem) return;
    // Cross-jump a Prod/FE con el tag preseleccionado. `patchFilters`
    // preserva la selección slug (mismo FP) y agrega el drawer para
    // que abra la modal de promote allá.
    patchFilters({
      env: "prod",
      stack: "fe",
      slug: selectedItem.fp_slug,
      drawer: `img:${input.tag}`,
    });
  };

  return (
    <div className="flex flex-col gap-3 flex-1 min-h-0">
      {reposQuery.isLoading && (
        <div className="flex items-center gap-2 text-default-500 flex-shrink-0">
          <Spinner size="sm" />
          <span className="text-sm">Cargando imágenes del registry…</span>
        </div>
      )}

      {reposQuery.error && <ApiErrorMessage error={reposQuery.error} />}

      {reposQuery.data && !reposQuery.data.registry_reachable && (
        <div className="rounded-md border border-warning-200 bg-warning-50 p-3 text-sm text-warning-800 flex-shrink-0">
          El registry no está respondiendo. El listado cae al cache local
          (parcial) — algunos tags pueden faltar.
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
                onSelect={(slug) =>
                  patchFilters({ slug, drawer: null })
                }
              />
            </div>
          </div>

          <div className="xl:col-span-4 relative flex flex-col min-h-0 overflow-hidden border border-divider rounded-lg bg-content1">
            {selectedItem ? (
              <SbxFeDetailPanel
                item={selectedItem}
                currentTag={currentTag}
                prodTagByRepo={prodTagByRepo}
                onMountVersion={handleMountVersion}
                onPromoteToProd={handlePromoteToProd}
                onOpenDrawer={(drawerKey) =>
                  patchFilters({ drawer: drawerKey })
                }
              />
            ) : (
              <div className="flex-1 flex items-center justify-center p-8">
                <p className="text-sm text-default-500 text-center max-w-xs">
                  Seleccioná un FrontendProject de la izquierda para ver las
                  imágenes disponibles del registry y sus acciones.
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
                />
              )}
            </InfraDetailDrawer>
          </div>
        </div>
      )}

      {confirmView?.kind === "mount" && (
        <ConfirmMountModal
          fpSlug={confirmView.fpSlug}
          repo={confirmView.repo}
          tag={confirmView.tag}
          currentTag={currentTag}
          isPending={mountMutation.isPending}
          error={mountMutation.error}
          onConfirm={() =>
            mountMutation.mutate({
              repo: confirmView.repo,
              tag: confirmView.tag,
            })
          }
          onCancel={() => {
            setConfirmView(null);
            mountMutation.reset();
          }}
        />
      )}
    </div>
  );
}

// ---- Confirm modal ---------------------------------------------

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
            color="primary"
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

// ---- Drawer content --------------------------------------------

function DrawerContent({
  item,
  drawerKey,
}: {
  item: RegistryReposItem;
  drawerKey: string;
}) {
  if (!drawerKey.startsWith("img:")) {
    return (
      <p className="p-4 text-sm text-default-500">
        Sin contenido para <code className="font-mono">{drawerKey}</code>.
      </p>
    );
  }
  // drawerKey format: "img:<repo>:<tag>"
  const rest = drawerKey.slice(4);
  const sep = rest.indexOf(":");
  if (sep < 0) {
    return (
      <p className="p-4 text-sm text-default-500">
        Key inválida: <code className="font-mono">{drawerKey}</code>.
      </p>
    );
  }
  const repoName = rest.slice(0, sep);
  const tag = rest.slice(sep + 1);
  const repo = item.repos.find((r) => r.repo === repoName);
  const image = repo?.images.find((i) => i.tag === tag);
  if (!image) {
    return (
      <p className="p-4 text-sm text-default-500">
        Imagen <code className="font-mono">{repoName}:{tag}</code> no
        encontrada en el registry.
      </p>
    );
  }
  return (
    <div className="p-4 space-y-3">
      <h3 className="text-sm font-semibold text-foreground">
        {repoName}:{image.tag}
      </h3>
      <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-2 text-xs">
        <Term>Digest</Term>
        <Desc mono breakAll>
          {image.digest ?? "—"}
        </Desc>
        <Term>Pusheado por</Term>
        <Desc>
          {image.pushed_by
            ? `${image.pushed_by.name} (${image.pushed_by.email})`
            : "—"}
        </Desc>
        <Term>Pusheado en</Term>
        <Desc>{image.pushed_at ? formatDateTime(image.pushed_at) : "—"}</Desc>
        <Term>Size</Term>
        <Desc>{formatBytes(image.size_bytes)}</Desc>
        <Term>Media type</Term>
        <Desc mono>{image.media_type}</Desc>
        <Term>Tracked</Term>
        <Desc>{image.tracked ? "sí" : "no (pre-atribución)"}</Desc>
      </dl>
    </div>
  );
}

function Term({ children }: { children: React.ReactNode }) {
  return (
    <dt className="text-default-500 uppercase tracking-wide text-[10px] pt-0.5">
      {children}
    </dt>
  );
}

function Desc({
  children,
  mono = false,
  breakAll = false,
}: {
  children: React.ReactNode;
  mono?: boolean;
  breakAll?: boolean;
}) {
  return (
    <dd
      className={[
        "text-default-700",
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

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  }
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}
