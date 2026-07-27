import { Button } from "@heroui/button";
import { Spinner } from "@heroui/spinner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ScrollText } from "lucide-react";
import { useMemo, useState } from "react";
import {
  listBeDeploys,
  listServiceBuilds,
  mcp,
  postBeDeploy,
  postServiceBuild,
} from "../../../../api/managementClient";
import type {
  BuildRequest,
  FeatureJob,
  LocalDev,
  MountBulkAppliedGit,
  MountRecentCommitsResponse,
  MountState,
  PlanKind,
  PostServiceBuildBody,
  PostServiceBuildResponse,
} from "../../../../api/types";
import { normalizeMountWorktrees } from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { AppTooltip } from "../../../../components/ChartTooltipCard";
import { DevName } from "../../../../components/DevName";
import { useWorkspace } from "../../../../contexts/WorkspaceContext";
import { BuildConfirmModal } from "../../../Sandbox/components/builds/BuildConfirmModal";
import {
  CommitAttributionAccordion,
  CommitAttributionBlock,
} from "../../../Sandbox/components/CommitAttributionAccordion";
import { MountHistoryTable } from "../../../Sandbox/components/MountHistoryTable";
import { SandboxActionStrip } from "../../../Sandbox/components/SandboxActionStrip";
import { canBuildPush } from "../../../Sandbox/utils/buildCaps";
import { PlansModal } from "../../../Plans/components/PlansModal";
import type { PlansModalView } from "../../../Plans/types/modalView";
import { formatDateTime } from "../../../Plans/utils/formatDateTime";
import { formatRelative } from "../../../Sandbox/utils/formatRelative";
import { InfraDetailDrawer } from "../../components/InfraDetailDrawer";
import {
  InfraLogsDrawerBody, parseLogsDrawerKey,
} from "../../components/InfraLogsDrawerBody";
import {
  ProdSnapshotSubheader,
  type ProdSnapshot,
} from "../../components/ProdSnapshotSubheader";
import {
  SbxSnapshotSubheader,
  type SbxSnapshot,
} from "../../components/SbxSnapshotSubheader";
import { BeDeployConfirmModal } from "../shared/BeDeployConfirmModal";
import { BeDeployProgressModal } from "../shared/BeDeployProgressModal";
import { BeUnifiedBranchCard } from "./BeUnifiedBranchCard";
import { BeUnifiedCanonicalCard } from "./BeUnifiedCanonicalCard";
import { BeUnifiedProdColumn } from "./BeUnifiedProdColumn";
import { BeUnifiedRegistrySection } from "./BeUnifiedRegistrySection";
import { useBeBranchModel } from "./hooks/useBeBranchModel";

const MOUNT_STALE_MS = 5 * 60 * 1000;

interface Props {
  selectedSlug: string;
  devsById: Map<number, LocalDev>;
  linkedFeatureJob: FeatureJob | null;
  /** Git del worktree aplicado + SHA de canonical, del bulk enriquecido
   *  (`?enrich=git`). El detalle `/mount` no expone git (worktrees vacío para
   *  canonical), así que el `BeUnifiedView` inyecta esto para: (a) marcar
   *  "corre en Sandbox" en el registry, y (b) poblar la card canonical + el
   *  snapshot Sandbox. `null` mientras el bulk no cargó o el git del host ↯. */
  appliedGit: MountBulkAppliedGit | null;
  canonicalHeadSha: string | null;
  drawerKey: string | null;
  onCloseDetail: () => void;
  onRequestMount: (mount: MountState) => void;
  onCreateWorktree: (mount: MountState) => void;
  onOpenDrawer: (key: string) => void;
  onCloseDrawer: () => void;
}

type DeployView =
  | { kind: "confirm"; version: string }
  | { kind: "progress"; version: string; remoteDeployId: number }
  | null;

/** Detail panel unificado BE (Fase 9). Layout 4-col: sandbox `col-span-3`
 *  + producción `col-span-1`. Sandbox area = operación (canonical +
 *  branches + registry). Producción = informativa + rollback.
 *
 *  Queries (todas reusan keys existentes para dedup automático):
 *   - `["getMountState", slug]` — GET /services/{slug}/mount.
 *   - `["listServiceBuilds"]` — cross-backend build history.
 *   - `["infra","prod","be","deploys"]` — cross-backend deploys history.
 *   - `["infra","prod","be","deploy-detail", slug, remoteDeployId]` — dedup
 *     con el accordion de steps del `BeUnifiedProdColumn`.
 *
 *  Mutations owned localmente:
 *   - `postServiceBuild` — dispara build+push.
 *   - `postBeDeploy` — dispara deploy prod O rollback (misma llamada,
 *     tag distinto según endpoint doc). */
export function BeUnifiedDetailPanel(props: Props) {
  const { has } = useWorkspace();
  const canBuildForSlug = canBuildPush(has, props.selectedSlug);
  const canPromoteProd = has("promote_prod", {
    type: "service",
    id: props.selectedSlug,
  });
  const qc = useQueryClient();

  const [planModalView, setPlanModalView] = useState<PlansModalView>(null);
  const [buildConfirm, setBuildConfirm] = useState<{
    gitRefHint: string | null;
  } | null>(null);
  const [deployView, setDeployView] = useState<DeployView>(null);
  const [commitDrawer, setCommitDrawer] = useState<{
    sha: string;
    ref: string;
    worktreeLabel: string | null;
    build: BuildRequest;
  } | null>(null);

  const handleOpenPlan = (planId: number, _kind: PlanKind) => {
    setPlanModalView({ kind: "detail", planId });
  };

  const handleOpenCommitDrawer = (input: {
    sha: string;
    ref: string;
    worktreeLabel: string | null;
    build: BuildRequest;
  }) => {
    setCommitDrawer(input);
  };

  const mountQuery = useQuery({
    queryKey: ["getMountState", props.selectedSlug],
    queryFn: async () =>
      (
        await mcp.get<MountState>(
          `/api/management/services/${props.selectedSlug}/mount`,
        )
      ).data,
    staleTime: MOUNT_STALE_MS,
    refetchOnMount: false,
  });
  const mount = mountQuery.data ?? null;

  const buildsQuery = useQuery({
    queryKey: ["listServiceBuilds"],
    queryFn: listServiceBuilds,
    staleTime: 15_000,
  });
  const serviceBuildsItem = buildsQuery.data?.items.find(
    (it) => it.service_slug === props.selectedSlug,
  );
  const allBuilds: BuildRequest[] = serviceBuildsItem?.history ?? [];

  const deploysQuery = useQuery({
    queryKey: ["infra", "prod", "be", "deploys"],
    queryFn: listBeDeploys,
  });
  const deploysItem =
    deploysQuery.data?.items.find(
      (it) => it.service_slug === props.selectedSlug,
    ) ?? null;
  const deployHistory = deploysItem?.history ?? [];
  const lastDeploy = deploysItem?.last ?? null;
  const currentDeployedVersion =
    deployHistory.find((d) => d.status === "success")?.version ?? null;

  const model = useBeBranchModel({
    mount,
    builds: allBuilds,
    deploys: deploysItem,
    appliedGit: props.appliedGit,
    canonicalHeadSha: props.canonicalHeadSha,
  });

  // SHA (completo) corriendo en el sandbox, para el badge del registry.
  const appliedHeadSha =
    props.appliedGit?.head_sha ?? props.canonicalHeadSha ?? null;

  const sbxSnapshot = useMemo<SbxSnapshot>(() => {
    if (model.canonical.isAppliedNow) {
      return {
        ref: model.canonical.ref,
        fullSha: model.canonical.sha,
        shortSha: model.canonical.shortSha,
        authorName: model.canonical.authorName,
        committedAt: model.canonical.committedAt,
        label: "canonical",
      };
    }
    const applied = model.branches.find((b) => b.sbx.isApplied);
    if (applied) {
      return {
        ref: applied.name,
        fullSha: applied.sbx.headSha,
        shortSha: applied.sbx.headShortSha,
        authorName: null,
        committedAt: null,
        label: applied.sbx.worktreeLabel,
      };
    }
    return {
      ref: null,
      fullSha: null,
      shortSha: null,
      authorName: null,
      committedAt: null,
      label: null,
    };
  }, [model]);

  const prodSnapshot = useMemo<ProdSnapshot>(() => {
    const running = model.branches.find((b) => b.isRunningInProd);
    if (!running || !running.prod.currentDeploy) {
      return {
        ref: null,
        fullSha: null,
        shortSha: null,
        version: null,
        deployedByName: null,
        deployedAt: null,
      };
    }
    return {
      ref: running.name,
      fullSha: running.prod.sha,
      shortSha: running.prod.sha ? running.prod.sha.slice(0, 8) : null,
      version: running.prod.version,
      deployedByName: running.prod.currentDeploy.requested_by.name,
      deployedAt: running.prod.currentDeploy.created_at,
    };
  }, [model]);

  const buildMutation = useMutation<
    PostServiceBuildResponse,
    unknown,
    PostServiceBuildBody
  >({
    mutationFn: (body) => postServiceBuild(props.selectedSlug, body),
    onSuccess: () => {
      setBuildConfirm(null);
      qc.invalidateQueries({ queryKey: ["listServiceBuilds"] });
    },
  });

  const deployMutation = useMutation({
    mutationFn: (input: { version: string }) =>
      postBeDeploy(props.selectedSlug, { version: input.version }),
    onSuccess: (data, variables) => {
      if (data.remote_deploy_id != null) {
        setDeployView({
          kind: "progress",
          version: variables.version,
          remoteDeployId: data.remote_deploy_id,
        });
      } else {
        setDeployView(null);
      }
      qc.invalidateQueries({ queryKey: ["infra", "prod", "be", "deploys"] });
    },
  });

  const handleRequestBuild = (_gitRef: string) => {
    // El BuildConfirmModal maneja la selección fina (latest/commit/manual);
    // no forzamos el ref desde acá — el user puede confirmar el default.
    setBuildConfirm({ gitRefHint: _gitRef });
  };

  const handleRequestDeploy = (version: string) => {
    setDeployView({ kind: "confirm", version });
  };

  const logsDrawer = props.drawerKey
    ? parseLogsDrawerKey(props.drawerKey)
    : null;

  return (
    <div className="flex flex-col h-full max-h-full min-h-0 overflow-hidden">
      {/* Header único (espeja al FE): los banners Sandbox/Producción SON el
          encabezado — el slug, el link al FJ y las acciones viven dentro del
          banner Sandbox, sin un `<header>` aparte que duplicaba altura.
          Fijo arriba (`flex-shrink-0`); renderiza aunque el mount esté en
          vuelo para que el cierre y las acciones sigan accesibles. */}
      <div className="grid grid-cols-1 xl:grid-cols-8 border-b border-divider flex-shrink-0">
        <div className="xl:col-span-5">
          <SbxSnapshotSubheader
            sbx={sbxSnapshot}
            slug={props.selectedSlug}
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
            actions={
              <>
                <AppTooltip
                  variant="action"
                  title="Ver los logs de runtime de este backend en sandbox"
                >
                  <Button
                    size="sm"
                    variant="flat"
                    startContent={<ScrollText size={14} />}
                    onPress={() =>
                      props.onOpenDrawer(`logs:${props.selectedSlug}`)
                    }
                  >
                    Logs
                  </Button>
                </AppTooltip>
                <SandboxActionStrip
                  serviceSlug={props.selectedSlug}
                  mount={mount}
                  onRequestMount={props.onRequestMount}
                  onCreateWorktree={props.onCreateWorktree}
                  onClose={props.onCloseDetail}
                />
              </>
            }
          />
        </div>
        <div className="border-t xl:border-t-0 xl:border-l border-divider xl:col-span-3">
          <ProdSnapshotSubheader
            prod={prodSnapshot}
            sbxForDrift={sbxSnapshot}
            slug={props.selectedSlug}
          />
        </div>
      </div>

      {/* En `xl` el body NO scrollea: cada columna del split 5+3 es su propio
          scroller, así Producción queda anclada mientras se recorre Sandbox.
          Debajo de `xl` las columnas apilan y el scroll vuelve al body. */}
      <div className="flex-1 min-h-0 p-4 flex flex-col overflow-y-auto overflow-x-hidden xl:overflow-hidden">
        {mountQuery.isLoading && (
          <div className="flex-shrink-0 flex items-center gap-2 text-default-500 mb-4">
            <Spinner size="sm" />
            <span className="text-sm">Cargando estado del mount…</span>
          </div>
        )}
        {mountQuery.error && (
          <div className="flex-shrink-0 mb-4">
            <ApiErrorMessage error={mountQuery.error} />
          </div>
        )}
        {buildsQuery.error && (
          <div className="flex-shrink-0 mb-4">
            <ApiErrorMessage error={buildsQuery.error} />
          </div>
        )}
        {deploysQuery.error && (
          <div className="flex-shrink-0 mb-4">
            <ApiErrorMessage error={deploysQuery.error} />
          </div>
        )}

        {mount && (
          <div className="grid grid-cols-1 xl:grid-cols-8 xl:grid-rows-[minmax(0,1fr)] gap-4 xl:flex-1 xl:min-h-0">
            {/* `-ml-3 pl-3`: extiende el clip box 12px a la izquierda sin
                mover el contenido. Sin eso, `overflow-x-hidden` recorta en
                su padding box y se come los `RowStatusBadges` de las filas,
                que cuelgan 8px hacia afuera del borde. */}
            <section className="xl:col-span-5 flex flex-col gap-4 min-w-0 xl:min-h-0 xl:overflow-y-auto xl:overflow-x-hidden xl:pr-1 xl:-ml-3 xl:pl-3">
              <section
                aria-labelledby="be-branches-heading"
                className="space-y-2"
              >
                <h3
                  id="be-branches-heading"
                  className="text-xs font-semibold text-default-700 uppercase tracking-wide"
                >
                  Ramas activas ({model.branches.length})
                </h3>
                {model.branches.length === 0 ? (
                  <p className="text-xs text-default-500 border border-dashed border-divider rounded-md p-4 text-center">
                    Sin ramas activas (ni worktrees, ni deploy prod, ni builds
                    recientes).
                  </p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {model.branches.map((branch) => (
                      <BeUnifiedBranchCard
                        key={branch.name}
                        serviceSlug={props.selectedSlug}
                        branch={branch}
                        devsById={props.devsById}
                        canBuildPush={canBuildForSlug}
                        canPromoteProd={canPromoteProd}
                        onRequestBuild={handleRequestBuild}
                        onRequestDeploy={handleRequestDeploy}
                        onOpenDrawer={props.onOpenDrawer}
                        onOpenPlan={handleOpenPlan}
                      />
                    ))}
                  </div>
                )}
              </section>

              <BeUnifiedRegistrySection
                serviceSlug={props.selectedSlug}
                mount={mount}
                model={model}
                allBuilds={allBuilds}
                devsById={props.devsById}
                canPromoteProd={canPromoteProd}
                appliedHeadSha={appliedHeadSha}
                appliedGit={props.appliedGit}
                onRequestDeploy={handleRequestDeploy}
                onOpenDrawer={props.onOpenDrawer}
                onOpenPlan={handleOpenPlan}
                onOpenCommitDrawer={handleOpenCommitDrawer}
              />

              <BeUnifiedCanonicalCard
                serviceSlug={props.selectedSlug}
                canonical={model.canonical}
                onOpenDrawer={props.onOpenDrawer}
                onOpenPlan={handleOpenPlan}
              />
            </section>

            {/* Mismo gutter que la columna Sandbox — ver comentario arriba. */}
            <div className="xl:col-span-3 min-w-0 xl:min-h-0 xl:overflow-y-auto xl:overflow-x-hidden xl:pr-1 xl:-ml-3 xl:pl-3">
              <BeUnifiedProdColumn
                serviceSlug={props.selectedSlug}
                prodSnapshot={prodSnapshot}
                history={deployHistory}
                lastDeploy={lastDeploy}
                canPromoteProd={canPromoteProd}
                currentVersion={currentDeployedVersion}
                onRequestDeploy={handleRequestDeploy}
                onOpenDrawer={props.onOpenDrawer}
              />
            </div>
          </div>
        )}
      </div>

      {/* La consola de logs no depende del mount (los logs existen aunque no
          haya worktree aplicado), así que abre con el mount todavía en
          vuelo; el resto de las keys sí lo necesitan. */}
      <InfraDetailDrawer
        isOpen={!!props.drawerKey && (!!mount || !!logsDrawer)}
        onClose={props.onCloseDrawer}
        title={props.selectedSlug}
        subtitle={props.drawerKey ?? undefined}
      >
        {logsDrawer && (
          <InfraLogsDrawerBody
            slug={logsDrawer.slug}
            component={logsDrawer.component}
            onChangeComponent={(component) =>
              props.onOpenDrawer(
                component
                  ? `logs:${logsDrawer.slug}:${component}`
                  : `logs:${logsDrawer.slug}`,
              )
            }
          />
        )}
        {!logsDrawer && mount && props.drawerKey && (
          <BeDrawerContent
            slug={props.selectedSlug}
            mount={mount}
            drawerKey={props.drawerKey}
            devsById={props.devsById}
            builds={allBuilds}
            onOpenPlan={handleOpenPlan}
          />
        )}
      </InfraDetailDrawer>

      <InfraDetailDrawer
        isOpen={!!commitDrawer && !!mount}
        onClose={() => setCommitDrawer(null)}
        title={`Commit ${commitDrawer?.sha.slice(0, 8) ?? ""}`}
        subtitle={commitDrawer?.ref ?? undefined}
        widthClass="xl:w-[40%]"
      >
        {commitDrawer && (
          <CommitDrawerContent
            serviceSlug={props.selectedSlug}
            sha={commitDrawer.sha}
            gitRef={commitDrawer.ref}
            worktreeLabel={commitDrawer.worktreeLabel}
            build={commitDrawer.build}
            devsById={props.devsById}
            mount={mount}
            appliedGit={props.appliedGit}
            onOpenPlan={handleOpenPlan}
          />
        )}
      </InfraDetailDrawer>

      {buildConfirm && (
        <BuildConfirmModal
          serviceSlug={props.selectedSlug}
          mutation={buildMutation}
          onClose={() => {
            setBuildConfirm(null);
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

// ---- Drawer dispatcher --------------------------------------------

function BeDrawerContent({
  slug,
  mount,
  drawerKey,
  devsById,
  builds,
  onOpenPlan,
}: {
  slug: string;
  mount: MountState;
  drawerKey: string;
  devsById: Map<number, LocalDev>;
  builds: BuildRequest[];
  onOpenPlan: (planId: number, kind: PlanKind) => void;
}) {
  if (drawerKey === "history") {
    return (
      <div className="p-4">
        <h3 className="text-sm font-semibold text-foreground mb-3">
          Historial completo de eventos mount
        </h3>
        <MountHistoryTable serviceSlug={slug} devsById={devsById} />
      </div>
    );
  }
  if (drawerKey.startsWith("wt:")) {
    const label = drawerKey.slice(3);
    return (
      <WorktreeDrawerContent
        slug={slug}
        mount={mount}
        label={label}
        onOpenPlan={onOpenPlan}
      />
    );
  }
  if (drawerKey.startsWith("build:")) {
    const id = Number.parseInt(drawerKey.slice(6), 10);
    const build = builds.find((b) => b.id === id) ?? null;
    return <BuildDrawerContent build={build} id={id} />;
  }
  if (drawerKey.startsWith("branch:")) {
    const name = drawerKey.slice(7);
    return (
      <p className="p-4 text-sm text-default-500">
        Rama <code className="font-mono">{name}</code> sin worktree activo en el
        sandbox. Para ver el diff, montá un worktree con "Nuevo worktree" arriba
        en el header.
      </p>
    );
  }
  return (
    <p className="p-4 text-sm text-default-500">
      Contenido desconocido: <code className="font-mono">{drawerKey}</code>.
    </p>
  );
}

function BuildDrawerContent({
  build,
  id,
}: {
  build: BuildRequest | null;
  id: number;
}) {
  if (!build) {
    return (
      <p className="p-4 text-sm text-default-500">
        Build #{id} no encontrado en el listado (puede haber caído fuera del cap
        de historial).
      </p>
    );
  }
  return (
    <div className="p-4 space-y-3">
      <h3 className="text-sm font-semibold text-foreground">
        Build #{build.id}
      </h3>
      <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1.5 text-xs">
        <Term>Ref</Term>
        <Desc mono>{build.git_ref}</Desc>
        <Term>Status</Term>
        <Desc>{build.status}</Desc>
        {build.result?.version && (
          <>
            <Term>Version</Term>
            <Desc mono>{build.result.version}</Desc>
          </>
        )}
        {build.result?.sha && (
          <>
            <Term>SHA</Term>
            <Desc mono breakAll>
              {build.result.sha}
            </Desc>
          </>
        )}
        <Term>Cuándo</Term>
        <Desc>{formatDateTime(build.created_at)}</Desc>
        {build.detail && (
          <>
            <Term>Detalle</Term>
            <Desc className="text-danger-700">{build.detail}</Desc>
          </>
        )}
      </dl>
    </div>
  );
}

function WorktreeDrawerContent({
  slug,
  mount,
  label,
  onOpenPlan,
}: {
  slug: string;
  mount: MountState;
  label: string;
  onOpenPlan: (planId: number, kind: PlanKind) => void;
}) {
  const worktrees = mount.worktrees ?? [];
  const wtRaw = worktrees.find((w) =>
    typeof w === "string" ? w === label : w.label === label,
  );
  const wt = typeof wtRaw === "string" ? { label: wtRaw, git: null } : wtRaw;

  const commitsQuery = useQuery({
    queryKey: ["mountRecentCommits", slug, label, 10],
    queryFn: async () =>
      (
        await mcp.get<MountRecentCommitsResponse>(
          `/api/management/services/${slug}/mount/recent_commits`,
          { params: { worktree: label, limit: 10 } },
        )
      ).data,
    staleTime: 60_000,
  });

  const commits = commitsQuery.data?.commits ?? [];

  if (!wt) {
    return (
      <p className="p-4 text-sm text-default-500">
        Worktree <code className="font-mono">{label}</code> no encontrado.
      </p>
    );
  }

  const git = wt.git;
  const ref = git?.ref ?? (typeof wtRaw === "object" ? wtRaw.branch : null);

  return (
    <div className="p-4 space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-foreground mb-2">
          Worktree <code className="font-mono">{label}</code>
        </h3>
        <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1.5 text-xs">
          <Term>Ref</Term>
          <Desc mono>{ref ?? "—"}</Desc>
          <Term>HEAD SHA</Term>
          <Desc mono breakAll>
            {git?.head_sha ?? "—"}
          </Desc>
          <Term>Dirty</Term>
          <Desc>{git?.dirty ? "sí" : "no"}</Desc>
          {git?.head_subject && (
            <>
              <Term>Commit</Term>
              <Desc>{git.head_subject}</Desc>
            </>
          )}
          {git?.head_author && (
            <>
              <Term>Autor</Term>
              <Desc>
                {git.head_author}
                {git.head_author_email && (
                  <span className="text-default-500">
                    {" "}
                    ({git.head_author_email})
                  </span>
                )}
              </Desc>
            </>
          )}
          {git?.head_at && (
            <>
              <Term>Cuándo</Term>
              <Desc>{formatDateTime(git.head_at)}</Desc>
            </>
          )}
          {!git && (
            <>
              <Term>Git</Term>
              <Desc>Host git ↯ — sin datos enriquecidos.</Desc>
            </>
          )}
        </dl>
      </div>

      <div>
        <h4 className="text-xs font-semibold text-default-700 uppercase tracking-wide mb-2">
          Últimos commits
        </h4>
        {commitsQuery.isLoading && (
          <div className="flex items-center gap-2 text-default-500">
            <Spinner size="sm" />
            <span className="text-xs">Cargando commits…</span>
          </div>
        )}
        {commitsQuery.error && <ApiErrorMessage error={commitsQuery.error} />}
        {commitsQuery.data && commits.length === 0 && (
          <p className="text-xs text-default-500">
            Sin commits en el rango consultado.
          </p>
        )}
        {commits.length > 0 && (
          <ol className="space-y-1.5">
            {commits.map((c) => (
              <li key={c.sha}>
                <CommitAttributionAccordion
                  serviceSlug={slug}
                  sha={c.sha}
                  worktree={label}
                  onOpenPlan={onOpenPlan}
                >
                  <div className="text-xs space-y-0.5">
                    <div className="flex items-center gap-2">
                      <code className="text-default-500 text-[11px]">
                        {c.short}
                      </code>
                      <span className="text-foreground truncate">
                        {c.subject}
                      </span>
                    </div>
                    <div className="text-[11px] text-default-400">
                      {c.author_name} ·{" "}
                      <AppTooltip
                        variant="action"
                        title={formatDateTime(c.at)}
                        placement="top"
                      >
                        <span className="cursor-help">
                          {formatRelative(c.at)}
                        </span>
                      </AppTooltip>
                    </div>
                  </div>
                </CommitAttributionAccordion>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

/** Contenido del drawer left-side abierto desde el hash de una row de la
 *  registry table. Fetcha los últimos 10 commits del worktree que matchea
 *  el ref del build (dedup con `CommitDetailAccordion` por query key),
 *  busca la row con el sha exacto o prefixed, y renderiza:
 *
 *  - Sha full + short + ref.
 *  - Subject, author, when, parents.
 *  - Metadata del build (version, quién lo pidió, cuándo) — siempre, aun
 *    cuando el worktree no exista, tirando de la row `build` del registry.
 *  - Fallback desde el mount enriquecido: si el `sha` matchea el HEAD de
 *    algún worktree remoto (`mount.worktrees[].git` o `appliedGit`), se
 *    puebla subject/author/at desde ahí, sin depender del fetch
 *    `recent_commits`. Esto cubre el caso ref sin worktree checked-out
 *    pero SHA aplicado en sandbox.
 *  - `CommitAttributionBlock` con `showCommitMeta=false` para el bloque de
 *    attribution rica (source + plan + approved_by + closed_by) via el
 *    endpoint `/mount/commits/{sha}`. Click en el PlanChip embebido abre
 *    el modal del plan via `onOpenPlan` (que hoistea `PlansModal`). */
function CommitDrawerContent({
  serviceSlug,
  sha,
  gitRef,
  worktreeLabel,
  build,
  devsById,
  mount,
  appliedGit,
  onOpenPlan,
}: {
  serviceSlug: string;
  sha: string;
  gitRef: string;
  worktreeLabel: string | null;
  build: BuildRequest;
  devsById: Map<number, LocalDev>;
  mount: MountState | null;
  appliedGit: MountBulkAppliedGit | null;
  onOpenPlan: (planId: number, kind: PlanKind) => void;
}) {
  const enabled = !!worktreeLabel;
  const commitsQuery = useQuery({
    queryKey: ["mountRecentCommits", serviceSlug, worktreeLabel, 10],
    queryFn: async () =>
      (
        await mcp.get<MountRecentCommitsResponse>(
          `/api/management/services/${serviceSlug}/mount/recent_commits`,
          { params: { worktree: worktreeLabel, limit: 10 } },
        )
      ).data,
    staleTime: 30_000,
    enabled,
  });

  const commits = commitsQuery.data?.commits ?? [];
  const commit = commits.find((c) => c.sha === sha || c.sha.startsWith(sha));

  const localGitHit = useMemo(() => {
    const shaMatches = (headSha: string | null | undefined) =>
      !!headSha && (headSha === sha || headSha.startsWith(sha));
    for (const wt of normalizeMountWorktrees(mount)) {
      if (shaMatches(wt.git?.head_sha)) {
        return {
          worktreeLabel: wt.label,
          subject: wt.git!.head_subject,
          author_name: wt.git!.head_author,
          author_email: wt.git!.head_author_email,
          at: wt.git!.head_at,
        };
      }
    }
    if (shaMatches(appliedGit?.head_sha)) {
      return {
        worktreeLabel: null,
        subject: appliedGit!.head_subject,
        author_name: appliedGit!.head_author,
        author_email: appliedGit!.head_author_email ?? null,
        at: appliedGit!.head_at,
      };
    }
    return null;
  }, [mount, appliedGit, sha]);

  const commitMeta = commit
    ? {
        subject: commit.subject,
        author_name: commit.author_name,
        author_email: commit.author_email,
        at: commit.at,
        parents: commit.parents,
      }
    : localGitHit
      ? {
          subject: localGitHit.subject,
          author_name: localGitHit.author_name,
          author_email: localGitHit.author_email,
          at: localGitHit.at,
          parents: [] as string[],
        }
      : null;

  return (
    <div className="p-4 space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-foreground mb-2">
          Commit <code className="font-mono">{sha.slice(0, 8)}</code>
        </h3>
        <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1.5 text-xs">
          <Term>SHA</Term>
          <Desc mono breakAll>
            {sha}
          </Desc>
          <Term>Ref</Term>
          <Desc mono>{gitRef}</Desc>
          {commitMeta && (
            <>
              <Term>Subject</Term>
              <Desc>{commitMeta.subject ?? "Subject no disponible"}</Desc>
              <Term>Autor</Term>
              <Desc>
                {commitMeta.author_name ?? "Autor no disponible"}
                {commitMeta.author_email && (
                  <span className="text-default-500">
                    {" "}
                    ({commitMeta.author_email})
                  </span>
                )}
              </Desc>
              <Term>Cuándo</Term>
              <Desc>
                {commitMeta.at ? (
                  <>
                    {formatDateTime(commitMeta.at)}{" "}
                    <span className="text-default-500">
                      · hace {formatRelative(commitMeta.at)}
                    </span>
                  </>
                ) : (
                  "Fecha no disponible"
                )}
              </Desc>
              {commitMeta.parents.length > 0 && (
                <>
                  <Term>Parents</Term>
                  <Desc mono>
                    {commitMeta.parents.map((p) => p.slice(0, 8)).join(", ")}
                  </Desc>
                </>
              )}
            </>
          )}
        </dl>
      </div>

      <div>
        <h4 className="text-xs font-semibold text-default-700 uppercase tracking-wide mb-2">
          Build
        </h4>
        <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1.5 text-xs">
          <Term>Version</Term>
          <Desc mono>{build.result?.version ?? "Sin version registrada"}</Desc>
          <Term>Pedido por</Term>
          <Desc>
            {build.requested_by_dev_id != null ? (
              <DevName
                devId={build.requested_by_dev_id}
                devsById={devsById}
                placeholder="Dev desconocido"
              />
            ) : (
              "Dev no registrado"
            )}
          </Desc>
          <Term>Buildeado</Term>
          <Desc>
            {formatDateTime(build.created_at)}{" "}
            <span className="text-default-500">
              · hace {formatRelative(build.created_at)}
            </span>
          </Desc>
        </dl>
      </div>

      {!enabled && !localGitHit && (
        <p className="text-xs text-default-500 italic">
          Sin worktree en el sandbox y el SHA no es HEAD de ningún worktree
          remoto conocido. Solo se muestra la metadata del build.
        </p>
      )}

      {enabled && commitsQuery.isLoading && (
        <div className="flex items-center gap-2 text-default-500">
          <Spinner size="sm" />
          <span className="text-xs">Buscando commit en el worktree…</span>
        </div>
      )}

      {commitsQuery.error && <ApiErrorMessage error={commitsQuery.error} />}

      {enabled && commitsQuery.isSuccess && !commit && !localGitHit && (
        <p className="text-xs text-default-500 italic">
          Este commit está fuera de los últimos 10 del worktree remoto{" "}
          <code className="font-mono">{worktreeLabel}</code>. La metadata
          extendida no está disponible en el sandbox.
        </p>
      )}

      <div>
        <h4 className="text-xs font-semibold text-default-700 uppercase tracking-wide mb-2">
          Attribution (plan · aprobación · cierre)
        </h4>
        <CommitAttributionBlock
          serviceSlug={serviceSlug}
          sha={sha}
          worktree={worktreeLabel ?? undefined}
          onOpenPlan={onOpenPlan}
          showCommitMeta={false}
        />
      </div>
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
