import { Button } from "@heroui/button";
import { Spinner } from "@heroui/spinner";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Hammer, History } from "lucide-react";
import { useCallback, useState } from "react";
import { postBeDeploy, postServiceBuild } from "../../../../api/managementClient";
import type {
  BeProdStatusItem,
  FeatureJob,
  LocalDev,
  MountBulkAppliedGit,
  PostServiceBuildBody,
  PostServiceBuildResponse,
} from "../../../../api/types";
import type { MatrixCommitTarget } from "../../types/beCommitMatrix";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { AppTooltip } from "../../../../components/ChartTooltipCard";
import { useWorkspace } from "../../../../contexts/WorkspaceContext";
import { BuildConfirmModal } from "../../../Sandbox/components/builds/BuildConfirmModal";
import { MountHistoryTable } from "../../../Sandbox/components/MountHistoryTable";
import { canBuildPush } from "../../../Sandbox/utils/buildCaps";
import { PlansModal } from "../../../Plans/components/PlansModal";
import type { PlansModalView } from "../../../Plans/types/modalView";
import { InfraDetailDrawer } from "../../components/InfraDetailDrawer";
import {
  InfraLogsDrawerBody,
  logsDrawerKey,
  parseLogsDrawerKey,
} from "../../components/InfraLogsDrawerBody";
import { BeDeployConfirmModal } from "../shared/BeDeployConfirmModal";
import { BeDeployProgressModal } from "../shared/BeDeployProgressModal";
import { useBeMatrixData } from "./hooks/useBeMatrixData";
import {
  BeCommitMatrix,
  defaultOpenSectionKeys,
} from "./matrix/BeCommitMatrix";
import { GitBannerCell } from "./matrix/GitBannerCell";
import { MatrixBannerBar } from "./matrix/MatrixBannerBar";
import { ProdBannerCell } from "./matrix/ProdBannerCell";
import { SbxBannerCell } from "./matrix/SbxBannerCell";

/** Commits por worktree. El BE topea `log_limit` en **50**. */
const LOG_LIMIT_DEFAULT = 20;
const LOG_LIMIT_EXPANDED = 50;

interface Props {
  selectedSlug: string;
  devsById: Map<number, LocalDev>;
  linkedFeatureJob: FeatureJob | null;
  appliedGit: MountBulkAppliedGit | null;
  canonicalHeadSha: string | null;
  drawerKey: string | null;
  /** `row.key` de la fila expandida (`?c=` de la URL). Una sola a la vez. */
  expandedCommitKey: string | null;
  /** `BeProdStatusItem` del slug actual — cortesía de `useProdStatus` a nivel
   *  `BeUnifiedView`. `null` si el status todavía no cargó o el slug no viene
   *  en el response. Alimenta el botón "Operativa" del banner Prod. */
  prodStatusItem: BeProdStatusItem | null;
  onToggleCommit: (key: string | null) => void;
  onCloseDetail: () => void;
  onOpenDrawer: (key: string) => void;
  onCloseDrawer: () => void;
  onOpenOpsMenu: (item: BeProdStatusItem) => void;
}

type DeployView =
  | { kind: "confirm"; version: string }
  | { kind: "progress"; version: string; remoteDeployId: number }
  | null;

/** Orquestador del panel BE (#2387). Una sola razón de cambio: **componer la
 *  página BE para un slug dado**. Los datos vienen de `useBeMatrixData`; la
 *  matriz sólo renderiza; los overlays (modales + drawer) viven acá porque
 *  ninguna celda monta chrome propio — todas burbujean callbacks hasta este
 *  nivel.
 *
 *  Mutations propias: `postServiceBuild` (build+push) y `postBeDeploy`, que
 *  cubre **deploy y vuelta a una version previa** — el BE no tiene endpoint de
 *  rollback: es la misma llamada con otro tag. */
export function BeUnifiedDetailPanel(props: Props) {
  const { has } = useWorkspace();
  const qc = useQueryClient();
  const canBuildForSlug = canBuildPush(has, props.selectedSlug);
  const canPromoteProd = has("promote_prod", {
    type: "service",
    id: props.selectedSlug,
  });

  const [planModalView, setPlanModalView] = useState<PlansModalView>(null);
  /** Modal avanzado (3 tabs: latest/commit/manual) — se abre desde el 🔨 del
   *  banner git. El 🔨 de una fila **no** pasa por acá: dispara la mutation
   *  directa contra el SHA de la fila. */
  const [buildModalOpen, setBuildModalOpen] = useState(false);
  const [deployView, setDeployView] = useState<DeployView>(null);
  const [logLimit, setLogLimit] = useState<number>(LOG_LIMIT_DEFAULT);
  /** Ramas abiertas. **Varias a la vez**: lo que permite que el panel entre sin
   *  scroll general es el layout flex de `BeCommitMatrix`, no que haya una sola
   *  abierta, y con una sola no se podía ver al mismo tiempo qué corre en el
   *  sandbox y qué en prod cuando viven en worktrees distintos.
   *
   *  `null` = todavía no eligió nadie ⇒ cae al default (`defaultOpenSectionKeys`).
   *  El slug viaja **dentro** del estado para que al cambiar de backend vuelva
   *  al default sin un `useEffect` de sync: lo que el user abrió en un service
   *  no dice nada sobre el siguiente. */
  const [openSections, setOpenSections] = useState<{
    slug: string;
    keys: ReadonlySet<string>;
  } | null>(null);

  const data = useBeMatrixData({
    serviceSlug: props.selectedSlug,
    appliedGit: props.appliedGit,
    canonicalHeadSha: props.canonicalHeadSha,
    logLimit,
  });
  const { layered, matrix } = data;

  /** Secciones efectivamente abiertas. Mientras el user no toque nada manda el
   *  default; una vez que tocó, manda lo suyo — incluido dejar todo plegado,
   *  que con varias ramas es una vista útil (todos los headers con su
   *  resumen). */
  const openSectionKeys =
    openSections != null && openSections.slug === props.selectedSlug
      ? openSections.keys
      : defaultOpenSectionKeys(matrix);

  const buildMutation = useMutation<
    PostServiceBuildResponse,
    unknown,
    PostServiceBuildBody
  >({
    // Sin retry: build NO es idempotente — un reintento silencioso duplica
    // la request en el registry.
    retry: false,
    mutationFn: (body) => postServiceBuild(props.selectedSlug, body),
    onSuccess: () => {
      setBuildModalOpen(false);
      qc.invalidateQueries({ queryKey: ["listServiceBuilds"] });
    },
  });

  /** Fire-and-forget desde el 🔨 de una fila. El SHA ya está resuelto por la
   *  matriz — no hay nada para elegir, así que no hay modal. El feedback en
   *  vivo lo lleva la fila (BuildStatusChip via `sbx.latest.status`); el
   *  error va al banner de errores arriba del panel. */
  const handleRowBuild = useCallback(
    (target: MatrixCommitTarget) => {
      buildMutation.mutate({ git_ref: target.sha });
    },
    [buildMutation],
  );

  const deployMutation = useMutation({
    mutationFn: (input: { version: string }) =>
      postBeDeploy(props.selectedSlug, { version: input.version }),
    onSuccess: (result, variables) => {
      setDeployView(
        result.remote_deploy_id != null
          ? {
            kind: "progress",
            version: variables.version,
            remoteDeployId: result.remote_deploy_id,
          }
          : null,
      );
      qc.invalidateQueries({ queryKey: ["infra", "prod", "be", "deploys"] });
    },
  });

  const { expandedCommitKey, onToggleCommit } = props;
  const handleToggleExpanded = useCallback(
    (key: string) => {
      onToggleCommit(expandedCommitKey === key ? null : key);
    },
    [expandedCommitKey, onToggleCommit],
  );

  const logsDrawer = props.drawerKey
    ? parseLogsDrawerKey(props.drawerKey)
    : null;
  const isHistoryDrawer = props.drawerKey === "history";

  return (
    <div className="flex flex-col h-full max-h-full min-h-0 overflow-hidden">
      {(data.isLoadingMount
        || data.errors.length > 0
        || buildMutation.error != null) && (
        <div className="flex-shrink-0 p-3 space-y-2 border-b border-divider">
          {data.isLoadingMount && (
            <div className="flex items-center gap-2 text-default-500">
              <Spinner size="sm" />
              <span className="text-sm">Cargando estado del mount…</span>
            </div>
          )}
          {data.errors.map((err, i) => (
            <ApiErrorMessage key={i} error={err} />
          ))}
          {buildMutation.error != null && (
            <ApiErrorMessage error={buildMutation.error} />
          )}
        </div>
      )}

      <BeCommitMatrix
        matrix={matrix}
        serviceSlug={props.selectedSlug}
        devsById={props.devsById}
        canBuildPush={canBuildForSlug}
        canPromoteProd={canPromoteProd}
        canManageGrants={has("manage_grants")}
        openSectionKeys={openSectionKeys}
        onToggleSection={(key) => {
          // La base sale de `openSectionKeys` (el efectivo) y no de `prev`:
          // en el primer click `prev` todavía es `null` y arrancar de cero
          // cerraría el default de golpe en vez de togglear una sección.
          const next = new Set(openSectionKeys);
          if (!next.delete(key)) next.add(key);
          setOpenSections({ slug: props.selectedSlug, keys: next });
        }}
        expandedKey={props.expandedCommitKey}
        onToggleExpanded={handleToggleExpanded}
        onRequestBuild={handleRowBuild}
        onRequestDeploy={(version) =>
          setDeployView({ kind: "confirm", version })
        }
        onOpenPlan={(planId) => setPlanModalView({ kind: "detail", planId })}
        onOpsCompleted={() =>
          qc.invalidateQueries({
            queryKey: ["getMountState", props.selectedSlug],
          })
        }
        banner={
          <MatrixBannerBar
            git={
              <GitBannerCell
                slug={props.selectedSlug}
                branchCount={
                  matrix.groups.filter((g) => g.kind === "worktree").length
                }
                commitCount={matrix.commitRowCount}
                badge={
                  props.linkedFeatureJob && (
                    <AppTooltip
                      variant="action"
                      title={`Feature job #${props.linkedFeatureJob.id} · plan #${props.linkedFeatureJob.plan_id ?? "?"}`}
                    >
                      <span className="text-[11px] text-primary cursor-help whitespace-nowrap">
                        FJ #{props.linkedFeatureJob.id} —{" "}
                        {props.linkedFeatureJob.status}
                      </span>
                    </AppTooltip>
                  )
                }
                /* Dos icon-only:
                   - Historial completo de eventos del mount.
                   - Hammer → abre el `BuildConfirmModal` avanzado (3 tabs:
                     latest / commit específico / ref manual). El 🔨 por fila
                     dispara build DIRECTO; este 🔨 del banner es para elegir
                     algo distinto al SHA de la fila (típicamente `latest`).

                   El `SandboxActionStrip` se retiró del banner — su acción
                   útil acá, el flip del worktree, ahora vive por commit en
                   cada fila (`MountCommitButton`), y del resto no operamos
                   desde este panel. Siguen disponibles en las minicards y en
                   la tabla de auditoría. */
                actions={
                  <>
                    <AppTooltip
                      variant="action"
                      title="Historial completo de eventos del mount"
                      placement="bottom"
                    >
                      <span className="inline-flex">
                        <Button
                          size="sm"
                          isIconOnly
                          variant="light"
                          aria-label="Historial del mount"
                          onPress={() => props.onOpenDrawer("history")}
                        >
                          <History size={14} />
                        </Button>
                      </span>
                    </AppTooltip>
                    {canBuildForSlug && (
                      <AppTooltip
                        variant="action"
                        title="Construir con opciones avanzadas (rama principal, commit específico o ref manual)"
                        placement="bottom"
                      >
                        <span className="inline-flex">
                          <Button
                            size="sm"
                            isIconOnly
                            variant="light"
                            color="primary"
                            aria-label="Construir con opciones avanzadas"
                            onPress={() => setBuildModalOpen(true)}
                          >
                            <Hammer size={14} />
                          </Button>
                        </span>
                      </AppTooltip>
                    )}
                  </>
                }
              />
            }
            sbx={
              <SbxBannerCell
                activeBuild={data.activeBuild}
                onOpenLogs={() =>
                  props.onOpenDrawer(
                    logsDrawerKey("sandbox", props.selectedSlug),
                  )
                }
              />
            }
            prod={
              <ProdBannerCell
                currentVersion={layered.prod.currentVersion}
                currentDeploy={layered.prod.currentDeploy}
                activeDeploy={layered.prod.activeInFlight}
                prodSha={data.prodSha}
                prodRef={layered.prod.runningRef}
                sbxSha={layered.appliedSha}
                sbxRef={data.appliedRef}
                builtCount={data.builtCount}
                prodStatusItem={props.prodStatusItem}
                onOpenLogs={() =>
                  props.onOpenDrawer(logsDrawerKey("prod", props.selectedSlug))
                }
                onOpenOpsMenu={
                  props.prodStatusItem
                    ? () => props.onOpenOpsMenu(props.prodStatusItem!)
                    : null
                }
                onClose={props.onCloseDetail}
              />
            }
          />
        }
        footer={
          logLimit < LOG_LIMIT_EXPANDED && matrix.commitRowCount > 0 ? (
            <div className="p-2 text-center border-t border-divider">
              <Button
                size="sm"
                variant="light"
                isLoading={data.isFetchingLog}
                onPress={() => setLogLimit(LOG_LIMIT_EXPANDED)}
              >
                Traer más commits (hasta {LOG_LIMIT_EXPANDED} por worktree)
              </Button>
            </div>
          ) : null
        }
      />

      {/* La consola de logs no depende del mount (los logs existen aunque no
          haya worktree aplicado), así que abre con el mount todavía en vuelo;
          el historial sí lo necesita. */}
      <InfraDetailDrawer
        isOpen={!!props.drawerKey && (!!data.mount || !!logsDrawer)}
        onClose={props.onCloseDrawer}
        title={props.selectedSlug}
        subtitle={props.drawerKey ?? undefined}
      >
        {logsDrawer && (
          <InfraLogsDrawerBody
            key={logsDrawer.env}
            slug={logsDrawer.slug}
            env={logsDrawer.env}
            component={logsDrawer.component}
            onChangeComponent={(component) =>
              props.onOpenDrawer(
                logsDrawerKey(logsDrawer.env, logsDrawer.slug, component),
              )
            }
          />
        )}
        {isHistoryDrawer && (
          <div className="p-4">
            <h3 className="text-sm font-semibold text-foreground mb-3">
              Historial completo de eventos del mount
            </h3>
            <MountHistoryTable
              serviceSlug={props.selectedSlug}
              devsById={props.devsById}
            />
          </div>
        )}
        {!logsDrawer && !isHistoryDrawer && props.drawerKey && (
          <p className="p-4 text-sm text-default-500">
            Contenido desconocido:{" "}
            <code className="font-mono">{props.drawerKey}</code>.
          </p>
        )}
      </InfraDetailDrawer>

      {buildModalOpen && (
        <BuildConfirmModal
          serviceSlug={props.selectedSlug}
          mutation={buildMutation}
          onClose={() => {
            setBuildModalOpen(false);
            buildMutation.reset();
          }}
        />
      )}

      {deployView?.kind === "confirm" && (
        <BeDeployConfirmModal
          serviceSlug={props.selectedSlug}
          version={deployView.version}
          isPending={deployMutation.isPending}
          error={deployMutation.error}
          onConfirm={() =>
            deployMutation.mutate({ version: deployView.version })
          }
          onCancel={() => {
            setDeployView(null);
            deployMutation.reset();
          }}
        />
      )}

      {deployView?.kind === "progress" && (
        <BeDeployProgressModal
          serviceSlug={props.selectedSlug}
          remoteDeployId={deployView.remoteDeployId}
          onClose={() => {
            setDeployView(null);
            qc.invalidateQueries({
              queryKey: ["infra", "prod", "be", "deploys"],
            });
          }}
        />
      )}

      <PlansModal
        view={planModalView}
        onClose={() => setPlanModalView(null)}
        onSetView={setPlanModalView}
      />
    </div>
  );
}
