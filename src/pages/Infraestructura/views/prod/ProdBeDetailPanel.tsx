import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { useQuery } from "@tanstack/react-query";
import { GitBranch, GitCommit, Info, Server } from "lucide-react";
import { useMemo } from "react";
import { listServiceBuilds } from "../../../../api/managementClient";
import type {
  BeDeployRequest,
  BeDeploysListItem,
  BuildRequest,
} from "../../../../api/types";
import { useWorkspace } from "../../../../contexts/WorkspaceContext";
import { AppTooltip } from "../../../../components/ChartTooltipCard";
import { ConfirmationChip } from "../../../Deployments/components/ProdFpTable";
import { formatDateTime } from "../../../Plans/utils/formatDateTime";
import { formatRelative } from "../../../Sandbox/utils/formatRelative";
import { DEPLOY_STATUS_COLOR } from "../../types/beStatusColors";
import { BeBuildFrequencyStrip } from "../shared/charts/BeBuildFrequencyStrip";
import { BeDeployStatusDonut } from "./charts/BeDeployStatusDonut";

interface Props {
  item: BeDeploysListItem;
  onDeploy: (input: { serviceSlug: string; version: string }) => void;
  onOpenDrawer: (drawerKey: string) => void;
  /** Cross-jump a Sbx/BE con el mismo slug seleccionado. */
  onJumpToSbx: (slug: string) => void;
}

/** Col 2 (2/3) del layout Prod/BE. 4 secciones:
 *  1. Header sticky: slug + version corriendo.
 *  2. Deploy activo (si `last` en running/requested).
 *  3. Últimas builds disponibles (tabla sticky, `<CROSS_BACKEND_BUILDS>` pattern).
 *  4. Historial de deploys (tabla sticky) + donut hand-rolled con distribución.
 *
 *  Reutiliza `listServiceBuilds` (query key `["listServiceBuilds"]`, dedup
 *  automático si Sbx/BE también la usa). */
export function ProdBeDetailPanel({
  item,
  onDeploy,
  onOpenDrawer,
  onJumpToSbx,
}: Props) {
  const { has } = useWorkspace();
  const canDeploy = has("promote_prod", {
    type: "service",
    id: item.service_slug,
  });

  const buildsQuery = useQuery({
    queryKey: ["listServiceBuilds"],
    queryFn: listServiceBuilds,
    staleTime: 15_000,
  });

  const serviceBuilds = buildsQuery.data?.items.find(
    (b) => b.service_slug === item.service_slug,
  );
  const availableBuilds = serviceBuilds?.history ?? [];
  const successfulDeploys = item.history.filter((d) => d.status === "success");
  const currentVersion = successfulDeploys[0]?.version ?? null;
  const currentBuild = useMemo(() => {
    if (!currentVersion) return null;
    return (
      availableBuilds.find((b) => b.result?.version === currentVersion) ?? null
    );
  }, [availableBuilds, currentVersion]);
  const isActive =
    item.last?.status === "running" || item.last?.status === "requested";

  return (
    <div className="flex flex-col h-full min-h-0">
      <header className="flex items-start justify-between gap-3 p-4 border-b border-divider flex-shrink-0">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-foreground truncate">
            {item.service_slug}
          </h2>
          {currentVersion && (
            <p className="text-xs text-default-500 truncate mt-0.5">
              Version deployada:{" "}
              <code className="font-mono text-default-700">
                {currentVersion}
              </code>
            </p>
          )}
          {currentBuild?.result?.sha && (
            <AppTooltip
              variant="action"
              title="Commit deployado"
              placement="bottom"
            >
              <p className="text-xs text-default-500 truncate mt-0.5 flex items-center gap-1 cursor-help">
                <GitCommit size={12} className="text-default-400 shrink-0" />
                <code className="font-mono text-default-700">
                  {currentBuild.result.sha.slice(0, 8)}
                </code>
                <span className="text-default-400">·</span>
                <span className="text-default-500 truncate">
                  ref{" "}
                  <code className="font-mono text-default-600">
                    {currentBuild.git_ref}
                  </code>
                </span>
              </p>
            </AppTooltip>
          )}
        </div>
        <div className="flex items-center gap-1">
          {item.last && (
            <Chip size="sm" color={DEPLOY_STATUS_COLOR[item.last.status]} variant="flat">
              último: {item.last.status}
            </Chip>
          )}
          <AppTooltip variant="action" title="Ver este backend en Sandbox">
            <Button
              isIconOnly
              size="sm"
              variant="light"
              color="primary"
              aria-label="Ver en Sandbox / BE"
              onPress={() => onJumpToSbx(item.service_slug)}
            >
              <Server size={16} />
            </Button>
          </AppTooltip>
        </div>
      </header>

      <div className="flex-1 overflow-auto p-4 space-y-6">
        {isActive && item.last && (
          <ActiveDeploySection deploy={item.last} onOpenDrawer={onOpenDrawer} />
        )}

        <BranchesAndBuildsSection
          builds={availableBuilds}
          canDeploy={canDeploy}
          onDeploy={(version) =>
            onDeploy({ serviceSlug: item.service_slug, version })
          }
        />

        <HistorySection
          history={item.history}
          canRollback={canDeploy}
          onRollback={(version) =>
            onDeploy({ serviceSlug: item.service_slug, version })
          }
          onOpenDrawer={(deployId) => onOpenDrawer(`deploy:${deployId}`)}
        />
      </div>
    </div>
  );
}

// ---- Secciones ----------------------------------------------------

function ActiveDeploySection({
  deploy,
  onOpenDrawer,
}: {
  deploy: BeDeployRequest;
  onOpenDrawer: (drawerKey: string) => void;
}) {
  return (
    <section>
      <SectionHeading>Deploy activo</SectionHeading>
      <div className="border border-primary-200 bg-primary-50 rounded-md p-3 space-y-2 text-xs">
        <div className="flex items-center justify-between">
          <span className="text-default-700">
            <span className="font-mono">{deploy.version}</span>
            <span className="text-default-500"> por </span>
            <span>{deploy.requested_by.name}</span>
          </span>
          <Chip size="sm" color={DEPLOY_STATUS_COLOR[deploy.status]} variant="flat">
            {deploy.status}
          </Chip>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-default-500">
            iniciado {formatRelative(deploy.created_at)}
          </span>
          <Button
            size="sm"
            variant="light"
            color="primary"
            onPress={() => onOpenDrawer(`deploy:${deploy.id}`)}
          >
            Ver detalle
          </Button>
        </div>
      </div>
    </section>
  );
}

function BranchesAndBuildsSection({
  builds,
  canDeploy,
  onDeploy,
}: {
  builds: BuildRequest[];
  canDeploy: boolean;
  onDeploy: (version: string) => void;
}) {
  const grouped = useMemo(() => groupBuildsByRef(builds), [builds]);
  const totalWithVersion = builds.filter((b) => b.result?.version).length;

  return (
    <section>
      <SectionHeading>
        Ramas y builds ({totalWithVersion})
      </SectionHeading>
      {grouped.length === 0 ? (
        <p className="text-xs text-default-500">
          Sin builds registradas. Ejecutá un build+push del backend primero.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {grouped.map((group) => (
            <BranchBlock
              key={group.ref}
              group={group}
              canDeploy={canDeploy}
              onDeploy={onDeploy}
            />
          ))}
        </div>
      )}
    </section>
  );
}

interface BranchGroup {
  ref: string;
  isCanonical: boolean;
  builds: BuildRequest[];
  lastAt: string;
}

const CANONICAL_REFS = new Set(["main", "master"]);

function groupBuildsByRef(all: BuildRequest[]): BranchGroup[] {
  const withVersion = all.filter((b) => b.result?.version);
  const map = new Map<string, BuildRequest[]>();
  for (const b of withVersion) {
    const ref = b.git_ref || "—";
    const arr = map.get(ref) ?? [];
    arr.push(b);
    map.set(ref, arr);
  }
  const groups: BranchGroup[] = [];
  for (const [ref, items] of map) {
    const sorted = [...items].sort((a, b) =>
      b.created_at.localeCompare(a.created_at),
    );
    groups.push({
      ref,
      isCanonical: CANONICAL_REFS.has(ref),
      builds: sorted,
      lastAt: sorted[0]?.created_at ?? "",
    });
  }
  return groups.sort((a, b) => {
    if (a.isCanonical && !b.isCanonical) return -1;
    if (!a.isCanonical && b.isCanonical) return 1;
    if (a.ref === "main" && b.ref === "master") return -1;
    if (a.ref === "master" && b.ref === "main") return 1;
    return b.lastAt.localeCompare(a.lastAt);
  });
}

function BranchBlock({
  group,
  canDeploy,
  onDeploy,
}: {
  group: BranchGroup;
  canDeploy: boolean;
  onDeploy: (version: string) => void;
}) {
  const visible = group.builds.slice(0, 3);
  const border = group.isCanonical
    ? "border-primary-200 bg-primary-50/40"
    : "border-default-200";
  return (
    <div className={`border ${border} rounded-md p-3 space-y-2`}>
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <GitBranch
            size={13}
            className={group.isCanonical ? "text-primary" : "text-default-400"}
          />
          <code className="text-sm font-mono text-foreground truncate">
            {group.ref}
          </code>
          {group.isCanonical && (
            <Chip size="sm" color="primary" variant="flat">
              canonical
            </Chip>
          )}
          <span className="text-[11px] text-default-500">
            {group.builds.length} build{group.builds.length === 1 ? "" : "s"}
          </span>
        </div>
        <BeBuildFrequencyStrip builds={group.builds} />
      </div>
      <div className="border border-default-200 rounded overflow-hidden">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-default-700 uppercase tracking-wide">
              <ThSticky>Version</ThSticky>
              <ThSticky>SHA</ThSticky>
              <ThSticky>Cuándo</ThSticky>
              <ThSticky align="right">Acciones</ThSticky>
            </tr>
          </thead>
          <tbody>
            {visible.map((b) => {
              const version = b.result?.version;
              if (!version) return null;
              return (
                <tr
                  key={b.id}
                  className="border-t border-default-200 hover:bg-default-50"
                >
                  <td className="px-3 py-1.5 align-middle">
                    <code className="font-mono text-default-700">{version}</code>
                  </td>
                  <td className="px-3 py-1.5 align-middle">
                    <code className="text-default-500 text-[11px]">
                      {b.result?.sha.slice(0, 8) ?? "—"}
                    </code>
                  </td>
                  <td className="px-3 py-1.5 align-middle">
                    <TimestampWithTooltip iso={b.created_at} />
                  </td>
                  <td className="px-3 py-1.5 align-middle text-right">
                    <AppTooltip
                      variant="dense"
                      title="Deployar"
                      footer={
                        canDeploy
                          ? "Promueve esta version al entorno productivo"
                          : "Requiere capability promote_prod sobre este service"
                      }
                    >
                      <span className="inline-flex">
                        <Button
                          size="sm"
                          variant="light"
                          color="primary"
                          isDisabled={!canDeploy}
                          onPress={() => onDeploy(version)}
                        >
                          Deployar
                        </Button>
                      </span>
                    </AppTooltip>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {group.builds.length > visible.length && (
        <p className="text-[11px] text-default-400 text-right">
          +{group.builds.length - visible.length} builds más en el historial
        </p>
      )}
    </div>
  );
}

function HistorySection({
  history,
  canRollback,
  onRollback,
  onOpenDrawer,
}: {
  history: BeDeployRequest[];
  canRollback: boolean;
  onRollback: (version: string) => void;
  onOpenDrawer: (deployId: number) => void;
}) {
  return (
    <section>
      <div className="flex items-center justify-between mb-2">
        <SectionHeading>Historial de deploys ({history.length})</SectionHeading>
        {history.length > 0 && <BeDeployStatusDonut deploys={history} />}
      </div>
      {history.length === 0 ? (
        <p className="text-xs text-default-500">Sin deploys registrados.</p>
      ) : (
        <div className="border border-default-200 rounded-md overflow-hidden">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-default-700 uppercase tracking-wide">
                <ThSticky>Version</ThSticky>
                <ThSticky>Status</ThSticky>
                <ThSticky>Dev</ThSticky>
                <ThSticky>Cuándo</ThSticky>
                <ThSticky>Webhook</ThSticky>
                <ThSticky align="right">Acción</ThSticky>
              </tr>
            </thead>
            <tbody>
              {history.map((d) => (
                <tr
                  key={d.id}
                  className="border-t border-default-200 hover:bg-default-50 cursor-pointer"
                  onClick={() => onOpenDrawer(d.id)}
                >
                  <td className="px-3 py-2 align-middle">
                    <div className="flex items-center gap-1.5">
                      <code className="font-mono text-default-700">
                        {d.version}
                      </code>
                      {d.detail && (
                        <AppTooltip variant="action" title={d.detail}>
                          <Info
                            size={12}
                            className="text-danger-500"
                            aria-label="con detalle"
                          />
                        </AppTooltip>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-2 align-middle">
                    <Chip size="sm" color={DEPLOY_STATUS_COLOR[d.status]} variant="flat">
                      {d.status}
                    </Chip>
                  </td>
                  <td className="px-3 py-2 align-middle">
                    <span className="text-default-700">
                      {d.requested_by.name}
                    </span>
                  </td>
                  <td className="px-3 py-2 align-middle">
                    <TimestampWithTooltip iso={d.created_at} />
                  </td>
                  <td className="px-3 py-2 align-middle">
                    <ConfirmationChip lastEventId={d.last_event_id} />
                  </td>
                  <td
                    className="px-3 py-2 align-middle text-right"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <AppTooltip
                      variant="dense"
                      title="Deployar de nuevo"
                      footer={
                        canRollback
                          ? "Vuelve a promover esta version al entorno productivo"
                          : "Requiere capability promote_prod sobre este service"
                      }
                    >
                      <span className="inline-flex">
                        <Button
                          size="sm"
                          variant="light"
                          color="primary"
                          isDisabled={!canRollback}
                          onPress={() => onRollback(d.version)}
                        >
                          deployar de nuevo
                        </Button>
                      </span>
                    </AppTooltip>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

// ---- Helpers ------------------------------------------------------

function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-xs font-semibold text-default-700 uppercase tracking-wide">
      {children}
    </h3>
  );
}

function ThSticky({
  children,
  align = "left",
}: {
  children: React.ReactNode;
  align?: "left" | "right";
}) {
  return (
    <th
      className={[
        "sticky top-0 z-10 bg-default-100 px-3 py-2 font-semibold",
        align === "right" ? "text-right" : "text-left",
      ].join(" ")}
    >
      {children}
    </th>
  );
}

function TimestampWithTooltip({ iso }: { iso: string | null }) {
  if (!iso) return <span className="text-default-400">—</span>;
  return (
    <AppTooltip
      variant="action"
      title={formatDateTime(iso)}
      placement="top"
    >
      <span className="text-default-700 cursor-help">
        {formatRelative(iso)}
      </span>
    </AppTooltip>
  );
}
