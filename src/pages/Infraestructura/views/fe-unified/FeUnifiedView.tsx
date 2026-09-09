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
import { useCallback, useMemo, useState } from "react";
import { postRegistryMount } from "../../../../api/managementClient";
import { getRegistryMounts, getRegistryRepos } from "../../../../api/prodRegistry";
import type {
  FeMountRequestRow,
  PostRegistryMountResponse,
  ProdStatusItem,
  RegistryImage,
  RegistryMountsItem,
  RegistryMountStatus,
  RegistryReposItem,
} from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { useWorkspace } from "../../../../contexts/WorkspaceContext";
import { ProdConfirmPromoteModal } from "../../../Deployments/components/ProdConfirmPromoteModal";
import { ProdDeployProgressModal } from "../../../Deployments/components/ProdDeployProgressModal";
import type { DeploymentsModalView } from "../../../Deployments/types/modalView";
import { formatDateTime } from "../../../Plans/utils/formatDateTime";
import { InfraDetailDrawer } from "../../components/InfraDetailDrawer";
import {
  InfraLogsDrawerBody,
  logsDrawerKey,
  parseLogsDrawerKey,
} from "../../components/InfraLogsDrawerBody";
import { useInfraFilters } from "../../hooks/useInfraFilters";
import { SbxFeMinicardList } from "../sbx/SbxFeMinicardList";
import { FeRegistryPushGuide } from "../sbx/push-guide/FeRegistryPushGuide";
import { useFeMatrixData } from "./hooks/useFeMatrixData";
import { defaultOpenSectionKeys } from "./matrix/feMatrixCandidates";
import { FeImageMatrix } from "./matrix/FeImageMatrix";
import { ImageBannerCell } from "./matrix/ImageBannerCell";
import { MatrixBannerBar } from "./matrix/MatrixBannerBar";
import { ProdBannerCell } from "./matrix/ProdBannerCell";
import { SbxBannerCell } from "./matrix/SbxBannerCell";
import { ProdHistoryDrawer } from "./matrix/drawer/ProdHistoryDrawer";
import { ProdRemoteSnapshotDrawer } from "./matrix/drawer/ProdRemoteSnapshotDrawer";

type ConfirmMountView =
  | { kind: "mount"; fpSlug: string; repo: string; tag: string }
  | null;

/** Vista unificada FE. Layout: minicards izq (1/5), matriz image-céntrica der
 *  (4/5) — clon estructural del panel BE. Reusa las query keys legacy
 *  `["getRegistryRepos"]`, `["getProdStatus"]`, `["getRegistryMounts"]` (vía
 *  `useFeMatrixData`) para dedup con el resto de la app.
 *
 *  Drawer keys:
 *    - `sbx:img:<repo>:<tag>` — ficha extendida de una imagen (desde la col Sbx).
 *    - `prod:img:<tag>` — ídem desde la col Prod (legado).
 *    - `prod:promo:<id>` — ficha de una promoción histórica.
 *    - `history` — historial completo de promociones del FP.
 *    - `remote-snapshot` — snapshot del container remoto (tabs "corriendo" +
 *      "último mount"). */
export function FeUnifiedView() {
  const { filters, patchFilters } = useInfraFilters();
  const qc = useQueryClient();
  const { has } = useWorkspace();
  const [confirmMount, setConfirmMount] = useState<ConfirmMountView>(null);
  const [prodModal, setProdModal] = useState<DeploymentsModalView>(null);
  const [pushGuideOpen, setPushGuideOpen] = useState(false);

  /** `null` = todavía no eligió nadie ⇒ default (`defaultOpenSectionKeys`).
   *  El slug viaja dentro para que al cambiar de FP vuelva al default sin
   *  `useEffect` de sync. Mismo patrón del panel BE. */
  const [openSections, setOpenSections] = useState<{
    fpSlug: string;
    keys: ReadonlySet<string>;
  } | null>(null);

  const data = useFeMatrixData({ fpSlug: filters.slug });

  const canMountSbx = filters.slug
    ? has("read_full", { type: "frontend_project", id: filters.slug })
    : false;
  const canPromoteProd = filters.slug
    ? has("promote_prod", { type: "frontend_project", id: filters.slug })
    : false;

  // Ver `FeUnifiedView` legacy: el POST devuelve `pending` (encolado en el
  // fe-mount-worker), invalidamos las 2 queries relevantes y dejamos que el
  // modal polee `getRegistryMounts` hasta el status terminal.
  const mountMutation = useMutation({
    mutationFn: (input: { repo: string; tag: string }) =>
      postRegistryMount({ repo: input.repo, tag: input.tag }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getRegistryRepos"] });
      qc.invalidateQueries({ queryKey: ["getRegistryMounts"] });
    },
  });

  const openSectionKeys =
    openSections != null && openSections.fpSlug === filters.slug
      ? openSections.keys
      : defaultOpenSectionKeys(data.matrix);

  const handleToggleSection = useCallback(
    (key: string) => {
      // Base = el efectivo, no `prev`: en el primer click `openSections` es
      // null y arrancar de cero cerraría el default en lugar de togglear.
      const next = new Set(openSectionKeys);
      if (!next.delete(key)) next.add(key);
      setOpenSections({ fpSlug: filters.slug ?? "", keys: next });
    },
    [openSectionKeys, filters.slug],
  );

  const handleToggleExpanded = useCallback(
    (key: string) => {
      patchFilters({ c: filters.c === key ? null : key });
    },
    [filters.c, patchFilters],
  );

  const handleMountVersion = (input: { repo: string; tag: string }) => {
    if (!filters.slug) return;
    setConfirmMount({
      kind: "mount",
      fpSlug: filters.slug,
      repo: input.repo,
      tag: input.tag,
    });
  };

  const handlePromoteFromSbx = (input: { repo: string; tag: string }) => {
    if (!filters.slug) return;
    const remote = data.prodItem?.remote;
    if (!remote?.image_repo) {
      // Sin remote de prod no podemos disparar el flow: abrimos el drawer con
      // la ficha de la imagen para inspección.
      patchFilters({ drawer: `sbx:img:${input.repo}:${input.tag}` });
      return;
    }
    // isRollback: comparar `pushed_at` del target vs current — mismo criterio
    // que el `FeUnifiedView` legacy (ver `handlePromoteFromProd`).
    const currentTag = remote.current_tag ?? null;
    const group = data.matrix.groups.find((g) => g.repo === input.repo);
    const targetRow = group?.rows.find((r) => r.tag === input.tag);
    const currentRow = currentTag
      ? group?.rows.find((r) => r.tag === currentTag)
      : null;
    const isRollback =
      !!currentRow?.image.pushed_at &&
      !!targetRow?.image.pushed_at &&
      targetRow.image.pushed_at < currentRow.image.pushed_at;
    setProdModal({
      kind: "confirm-promote",
      fpSlug: filters.slug,
      imageRepo: remote.image_repo,
      currentTag,
      targetTag: input.tag,
      isRollback,
    });
  };

  const handleRollbackFromHistory = (targetTag: string) => {
    if (!filters.slug) return;
    const remote = data.prodItem?.remote;
    if (!remote?.image_repo) return;
    // El drawer `history` no tiene el `repo` del promotion en su callback (es
    // la misma tabla que el histórico full) — reusamos el `image_repo` del
    // remote, que es la única cadena que hoy corre en prod.
    handlePromoteFromSbx({ repo: remote.image_repo, tag: targetTag });
  };

  const activeMountRequest = useMemo(
    () => firstInFlightRequest(data.mountsItem?.history ?? null),
    [data.mountsItem],
  );

  const currentMountedTag = data.mountsItem?.current_mounted?.tag ?? null;
  const currentMountedRepo = data.mountsItem?.current_mounted?.repo ?? null;

  const displayName =
    data.registryItem && data.registryItem.name !== data.registryItem.fp_slug
      ? data.registryItem.name
      : null;

  return (
    <div className="flex flex-col gap-3 flex-1 min-h-0">
      {data.isLoading && (
        <div className="flex items-center gap-2 text-default-500 flex-shrink-0">
          <Spinner size="sm" />
          <span className="text-sm">Cargando imágenes del registry…</span>
        </div>
      )}

      {data.errors.map((err, i) => (
        <ApiErrorMessage key={i} error={err} />
      ))}

      {!data.registryReachable && !data.isLoading && (
        <div className="rounded-md border border-warning-200 bg-warning-50 p-3 text-sm text-warning-800 flex-shrink-0">
          El registry no está respondiendo. El listado cae al cache local
          (parcial) — algunos tags pueden faltar.
        </div>
      )}

      {!data.remoteReachable && !data.isLoading && (
        <div className="rounded-md border border-warning-200 bg-warning-50 p-3 text-sm text-warning-800 flex-shrink-0">
          El host de producción no está respondiendo. Se muestra el
          historial local; el estado en vivo por FP quedó no disponible.
          {data.remoteError && (
            <span className="block mt-1 text-xs text-warning-700">
              Detalle: {data.remoteError}
            </span>
          )}
        </div>
      )}

      {!data.isLoading && (
        <div className="grid grid-cols-1 xl:grid-cols-5 gap-4 flex-1 min-h-0 overflow-hidden">
          <div className="xl:col-span-1 flex flex-col min-h-0 overflow-hidden border border-divider rounded-lg bg-content1">
            <div className="p-3 border-b border-divider flex-shrink-0">
              <h2 className="text-xs font-semibold text-default-700 uppercase tracking-wide">
                FrontendProjects
              </h2>
            </div>
            <div className="flex-1 overflow-auto">
              <MinicardListSection
                selectedSlug={filters.slug}
                onSelect={(slug) =>
                  patchFilters({ slug, drawer: null, c: null })
                }
              />
            </div>
          </div>

          <div className="xl:col-span-4 relative flex flex-col min-h-0 overflow-hidden border border-divider rounded-lg bg-content1">
            {data.registryItem ? (
              <FeImageMatrix
                matrix={data.matrix}
                canMountSbx={canMountSbx}
                canPromoteProd={canPromoteProd}
                openSectionKeys={openSectionKeys}
                onToggleSection={handleToggleSection}
                expandedKey={filters.c}
                onToggleExpanded={handleToggleExpanded}
                onRequestMount={handleMountVersion}
                onRequestPromote={handlePromoteFromSbx}
                promotionsHistory={
                  data.prodItem?.promotions.history ?? []
                }
                onOpenHistoryDrawer={() =>
                  patchFilters({ drawer: "history" })
                }
                banner={
                  <MatrixBannerBar
                    image={
                      <ImageBannerCell
                        fpSlug={data.registryItem.fp_slug}
                        displayName={displayName}
                        repoCount={data.registryItem.repos.length}
                        imageCount={data.matrix.imageRowCount}
                        onOpenPushGuide={() => setPushGuideOpen(true)}
                        onOpenHistoryDrawer={() =>
                          patchFilters({ drawer: "history" })
                        }
                      />
                    }
                    sbx={
                      <SbxBannerCell
                        currentTag={currentMountedTag}
                        currentRepo={currentMountedRepo}
                        activeRequest={activeMountRequest}
                        onOpenLogs={() =>
                          patchFilters({
                            drawer: logsDrawerKey(
                              "sandbox",
                              data.registryItem!.fp_slug,
                            ),
                          })
                        }
                      />
                    }
                    prod={
                      <ProdBannerCell
                        remote={data.prodItem?.remote ?? null}
                        onOpenLogs={() =>
                          patchFilters({
                            drawer: logsDrawerKey(
                              "prod",
                              data.registryItem!.fp_slug,
                            ),
                          })
                        }
                        onOpenRemoteSnapshot={() =>
                          patchFilters({ drawer: "remote-snapshot" })
                        }
                        onClose={() =>
                          patchFilters({ slug: null, drawer: null, c: null })
                        }
                      />
                    }
                  />
                }
                emptyState={
                  <div className="flex-1 flex items-center justify-center p-8">
                    <p className="text-sm text-default-500 text-center max-w-xs">
                      Este FP no tiene repos en el registry todavía.
                    </p>
                  </div>
                }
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
              isOpen={!!filters.drawer && !!data.registryItem}
              onClose={() => patchFilters({ drawer: null })}
              title={data.registryItem?.fp_slug ?? ""}
              subtitle={filters.drawer ?? undefined}
            >
              {data.registryItem && filters.drawer && (
                <FeDrawerContent
                  drawerKey={filters.drawer}
                  registryItem={data.registryItem}
                  prodItem={data.prodItem}
                  onOpenDrawer={(k) => patchFilters({ drawer: k })}
                  onRollback={handleRollbackFromHistory}
                  canPromoteProd={canPromoteProd && data.remoteReachable}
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
          currentTag={currentMountedTag}
          isPending={mountMutation.isPending}
          error={mountMutation.error}
          result={mountMutation.data ?? null}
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

      {filters.slug && (
        <FeRegistryPushGuide
          fpSlug={filters.slug}
          isOpen={pushGuideOpen}
          onClose={() => setPushGuideOpen(false)}
        />
      )}
    </div>
  );
}

/** Primer request pendiente/en curso del history — el que el banner Sandbox
 *  muestra como "montando…". Recorre en orden desc (así viene del server);
 *  cae al primer match. Un solo mount activo por FP a la vez. */
function firstInFlightRequest(
  history: readonly FeMountRequestRow[] | null,
): FeMountRequestRow | null {
  if (!history) return null;
  for (const row of history) {
    if (row.status === "pending" || row.status === "running") return row;
  }
  return null;
}

/** Renderiza la lista de FPs consumiendo las MISMAS query keys que
 *  `useFeMatrixData` (`["getRegistryRepos"]` + `["getRegistryMounts"]`), así
 *  hay dedup automático — no dispara fetch adicional cuando la matriz ya
 *  las cargó. */
function MinicardListSection({
  selectedSlug,
  onSelect,
}: {
  selectedSlug: string | null;
  onSelect: (slug: string) => void;
}) {
  const { data } = useQuery({
    queryKey: ["getRegistryRepos"],
    queryFn: getRegistryRepos,
    staleTime: 30_000,
  });
  const { data: mountsData } = useQuery({
    queryKey: ["getRegistryMounts"],
    queryFn: getRegistryMounts,
    staleTime: 10_000,
  });
  const mountsByFp = useMemo(() => {
    const map = new Map<string, RegistryMountsItem>();
    for (const it of mountsData?.items ?? []) {
      if (it?.fp_slug) map.set(it.fp_slug, it);
    }
    return map;
  }, [mountsData]);
  return (
    <SbxFeMinicardList
      items={data?.items ?? []}
      selectedSlug={selectedSlug}
      mountsByFp={mountsByFp}
      onSelect={onSelect}
    />
  );
}

// ---- Confirm mount modal (sbx) --------------------------------------

const MOUNT_POLL_MS = 2000;

function ConfirmMountModal({
  fpSlug,
  repo,
  tag,
  currentTag,
  isPending,
  error,
  result,
  onConfirm,
  onCancel,
}: {
  fpSlug: string;
  repo: string;
  tag: string;
  currentTag: string | null;
  isPending: boolean;
  error: unknown;
  result: PostRegistryMountResponse | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const isDone = result != null;
  const isRemount = currentTag != null && currentTag === tag;
  const actionLabel = isRemount ? "Remontar esta versión" : "Volver a esta versión";

  // Ver el legacy: después del POST poleamos `getRegistryMounts` (dedupea con
  // el parent por key) hasta encontrar la row terminal de nuestro `request_id`.
  const mountsQuery = useQuery({
    queryKey: ["getRegistryMounts"],
    queryFn: getRegistryMounts,
    enabled: isDone,
    refetchInterval: (q) => {
      if (!isDone) return false;
      const reqId = result?.request_id;
      if (reqId == null) return false;
      const item = q.state.data?.items?.find((i) => i.fp_slug === fpSlug);
      const row = item?.history?.find((r) => r.id === reqId);
      if (!row) return MOUNT_POLL_MS;
      if (row.status === "pending" || row.status === "running") {
        return MOUNT_POLL_MS;
      }
      return false;
    },
    refetchIntervalInBackground: false,
  });

  const liveStatus: RegistryMountStatus | null = useMemo(() => {
    if (!isDone || !result) return null;
    const item = mountsQuery.data?.items?.find((i) => i.fp_slug === fpSlug);
    const row = item?.history?.find((r) => r.id === result.request_id);
    if (!row) return result.status;
    if (row.status === "mounted") return "success";
    if (row.status === "pending") return "pending";
    if (row.status === "running") return "running";
    if (row.status === "failed") return "failed";
    if (row.status === "ignored_same_digest") return "ignored_same_digest";
    return result.status;
  }, [isDone, result, mountsQuery.data, fpSlug]);

  const isTerminal =
    liveStatus === "success" ||
    liveStatus === "failed" ||
    liveStatus === "ignored_same_digest";

  return (
    <Modal
      isOpen
      size="md"
      onClose={onCancel}
      isDismissable={!isDone || isTerminal}
      hideCloseButton={isDone && !isTerminal}
    >
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          <span>
            {!isDone
              ? actionLabel
              : liveStatus === "success"
                ? "Mount aplicado"
                : liveStatus === "failed"
                  ? "Mount fallido"
                  : liveStatus === "ignored_same_digest"
                    ? "Sin cambios"
                    : "Mount en curso"}
          </span>
        </ModalHeader>
        <ModalBody className="space-y-3">
          <p className="text-sm text-default-700">
            {isRemount ? (
              <>
                Vas a re-montar la imagen{" "}
                <code className="font-mono">{repo}:{tag}</code> (ya corre en
                sandbox del FP <code className="font-mono">{fpSlug}</code>).
              </>
            ) : (
              <>
                Vas a montar la imagen{" "}
                <code className="font-mono">{repo}:{tag}</code> como contenedor
                de sandbox del FP <code className="font-mono">{fpSlug}</code>.
              </>
            )}
          </p>
          {currentTag && currentTag !== tag && !isDone && (
            <div className="rounded-md border border-default-200 bg-default-50 p-3 text-xs text-default-700">
              Reemplaza a la versión actualmente montada:{" "}
              <code className="font-mono">{currentTag}</code>.
            </div>
          )}
          {!isDone && (
            <div className="rounded-md border border-default-200 bg-default-50 p-3 text-xs text-default-500">
              Esto ejecuta <code>docker rm -f</code> +{" "}
              <code>docker run</code> sobre el contenedor del FP en sandbox
              (`swap`). Idempotente por image-id: si ya corre esa versión,
              responde <code>ignored_same_digest</code>.
            </div>
          )}
          {isDone && liveStatus && (
            <MountResultPanel
              status={liveStatus}
              requestId={result!.request_id}
            />
          )}
          {error != null && <ApiErrorMessage error={error} />}
        </ModalBody>
        <ModalFooter>
          {isDone ? (
            <Button
              size="sm"
              color="secondary"
              onPress={onCancel}
              isDisabled={!isTerminal}
            >
              {isTerminal ? "Cerrar" : "Esperando al worker…"}
            </Button>
          ) : (
            <>
              <Button size="sm" variant="light" onPress={onCancel}>
                Cancelar
              </Button>
              <Button
                size="sm"
                color="secondary"
                onPress={onConfirm}
                isLoading={isPending}
              >
                {isRemount ? "Remontar" : "Volver a esta versión"}
              </Button>
            </>
          )}
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

function MountResultPanel({
  status,
  requestId,
}: {
  status: RegistryMountStatus;
  requestId: number;
}) {
  const meta = MOUNT_STATUS_META[status];
  return (
    <div className={`rounded-md border p-3 text-xs ${meta.container}`}>
      <div className="flex items-center gap-2 mb-1">
        <span className={`font-semibold ${meta.title}`}>{meta.label}</span>
        <code className="font-mono text-[11px] text-default-500">
          request #{requestId}
        </code>
      </div>
      <p className={meta.body}>{meta.description}</p>
    </div>
  );
}

const MOUNT_STATUS_META: Record<
  RegistryMountStatus,
  {
    label: string;
    description: string;
    container: string;
    title: string;
    body: string;
  }
> = {
  pending: {
    label: "Encolado",
    description:
      "El fe-mount-worker va a levantar el swap en unos segundos. La lista se refresca sola cuando termine.",
    container: "border-warning-200 bg-warning-50",
    title: "text-warning-800",
    body: "text-warning-700",
  },
  running: {
    label: "Corriendo",
    description:
      "El worker ya está haciendo el swap del contenedor. Aguantá unos segundos.",
    container: "border-warning-200 bg-warning-50",
    title: "text-warning-800",
    body: "text-warning-700",
  },
  success: {
    label: "Montada",
    description: "El swap terminó y la versión pedida ya está corriendo.",
    container: "border-success-200 bg-success-50",
    title: "text-success-800",
    body: "text-success-700",
  },
  ignored_same_digest: {
    label: "Sin cambios",
    description:
      "Esa imagen ya estaba corriendo (mismo digest). No hicimos swap.",
    container: "border-default-200 bg-default-50",
    title: "text-default-700",
    body: "text-default-600",
  },
  failed: {
    label: "Falló",
    description:
      "El worker rechazó el swap. Revisá los logs del fe-mount-worker.",
    container: "border-danger-200 bg-danger-50",
    title: "text-danger-800",
    body: "text-danger-700",
  },
};

// ---- Drawer dispatcher --------------------------------------------

function FeDrawerContent({
  drawerKey,
  registryItem,
  prodItem,
  onOpenDrawer,
  onRollback,
  canPromoteProd,
}: {
  drawerKey: string;
  registryItem: RegistryReposItem;
  prodItem: ProdStatusItem | null;
  onOpenDrawer: (key: string) => void;
  onRollback: (targetTag: string) => void;
  canPromoteProd: boolean;
}) {
  const logsKey = parseLogsDrawerKey(drawerKey);
  if (logsKey) {
    return (
      <InfraLogsDrawerBody
        key={logsKey.env}
        slug={logsKey.slug}
        env={logsKey.env}
        component={logsKey.component}
        onChangeComponent={(component) =>
          onOpenDrawer(logsDrawerKey(logsKey.env, logsKey.slug, component))
        }
      />
    );
  }

  if (drawerKey === "history") {
    return (
      <ProdHistoryDrawer
        history={prodItem?.promotions.history ?? []}
        currentTag={prodItem?.remote?.current_tag ?? null}
        canRollback={canPromoteProd}
        onRollback={onRollback}
      />
    );
  }

  if (drawerKey === "remote-snapshot") {
    return <ProdRemoteSnapshotDrawer remote={prodItem?.remote ?? null} />;
  }

  if (drawerKey.startsWith("sbx:img:")) {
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
    const repoName = prodItem?.remote?.image_repo ?? null;
    const repo = repoName
      ? registryItem.repos.find((r) => r.repo === repoName)
      : null;
    const image = repo?.images.find((i) => i.tag === tag);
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
      <DrawerDesc>{image.tracked ? "sí" : "no (pre-atribución)"}</DrawerDesc>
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

