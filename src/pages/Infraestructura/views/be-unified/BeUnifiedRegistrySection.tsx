import { Button } from "@heroui/button";
import { Checkbox } from "@heroui/checkbox";
import { Chip } from "@heroui/chip";
import { ChevronDown, ChevronRight, Rocket, Server } from "lucide-react";
import { Fragment, useEffect, useMemo, useState } from "react";
import type {
  BuildRequest,
  LocalDev,
  MountState,
  PlanKind,
} from "../../../../api/types";
import { normalizeMountWorktrees } from "../../../../api/types";
import { AppTooltip } from "../../../../components/ChartTooltipCard";
import { DevName } from "../../../../components/DevName";
import { BuildStatusChip } from "../../../Sandbox/components/builds/BuildStatusChip";
import { formatDateTime } from "../../../Plans/utils/formatDateTime";
import { formatRelative } from "../../../Sandbox/utils/formatRelative";
import { CommitDetailAccordion } from "../../components/CommitDetailAccordion";
import type { BeBranchModel } from "../../types/beBranchModel";

interface Props {
  serviceSlug: string;
  mount: MountState | null;
  model: BeBranchModel;
  allBuilds: BuildRequest[];
  devsById: Map<number, LocalDev>;
  canPromoteProd: boolean;
  onRequestDeploy: (version: string) => void;
  onOpenDrawer: (key: string) => void;
  onOpenPlan?: (planId: number, kind: PlanKind) => void;
  /** Click sobre el hash de un build → abre drawer left-side con detalle
   *  del commit + `PlanChip` cuando el BE emita `linked_plan_ref`. */
  onOpenCommitDrawer: (input: {
    sha: string;
    ref: string;
    worktreeLabel: string | null;
  }) => void;
}

const INCLUDE_ORPHANS_KEY = "infra-be-registry:include-orphans";

/** Sección footer del panel BE-2 con la lista completa de builds registry.
 *  Read-only excepto por el botón "Deployar" por row — la acción principal
 *  "Construir" ya vive en cada `BeUnifiedBranchCard`.
 *
 *  Toggle `Incluir huérfanas` (persist localStorage por `INCLUDE_ORPHANS_KEY`):
 *  - Por default: solo builds cuya `git_ref` está en `model.branches[]`
 *    (i.e. tienen card de rama arriba). Reduce ruido visual.
 *  - Con toggle: suma `model.orphanBuilds[]` (builds sin rama activa —
 *    ramas muertas, tags remotos, o refs post-30d de inactividad).
 *
 *  Chevron por row expande `CommitDetailAccordion` con los últimos commits
 *  de la rama del build (`worktreeLabel` resuelto por lookup en `mount`). */
export function BeUnifiedRegistrySection({
  serviceSlug,
  mount,
  model,
  allBuilds,
  devsById,
  canPromoteProd,
  onRequestDeploy,
  onOpenDrawer,
  onOpenPlan,
  onOpenCommitDrawer,
}: Props) {
  const [includeOrphans, setIncludeOrphans] = useState<boolean>(() =>
    readIncludeOrphans(),
  );
  useEffect(() => {
    try {
      window.localStorage.setItem(
        INCLUDE_ORPHANS_KEY,
        includeOrphans ? "1" : "0",
      );
    } catch {
      // localStorage full o unavailable — ignorar, el toggle sigue funcionando
      // en memoria hasta el próximo reload.
    }
  }, [includeOrphans]);

  const [expandedBuildId, setExpandedBuildId] = useState<number | null>(null);

  const orphanIds = useMemo(
    () => new Set(model.orphanBuilds.map((b) => b.id)),
    [model.orphanBuilds],
  );

  const appliedShaLong = useMemo(() => {
    if (!mount) return null;
    const worktrees = normalizeMountWorktrees(mount);
    const applied = worktrees.find((wt) => wt.label === mount.applied_label);
    return applied?.git?.head_sha ?? null;
  }, [mount]);

  const prodCurrentVersion = useMemo(() => {
    const running = model.branches.find((b) => b.isRunningInProd);
    return running?.prod.version ?? null;
  }, [model.branches]);

  const visibleBuilds = useMemo(() => {
    const filtered = includeOrphans
      ? allBuilds
      : allBuilds.filter((b) => !orphanIds.has(b.id));
    return [...filtered]
      .sort((a, b) => {
        const aPrio = getPriority(a, orphanIds.has(a.id));
        const bPrio = getPriority(b, orphanIds.has(b.id));
        if (aPrio !== bPrio) return aPrio - bPrio;
        return b.created_at.localeCompare(a.created_at);
      })
      .slice(0, 30);

    function getPriority(b: BuildRequest, isOrphan: boolean): number {
      const isProd =
        prodCurrentVersion != null &&
        b.result?.version === prodCurrentVersion;
      const isSbx =
        appliedShaLong != null && b.result?.sha === appliedShaLong;
      if (isProd) return 0;
      if (isSbx) return 1;
      if (isOrphan) return 3;
      return 2;
    }
  }, [
    allBuilds,
    includeOrphans,
    orphanIds,
    prodCurrentVersion,
    appliedShaLong,
  ]);

  const worktreeLabelByRef = useMemo(() => {
    if (!mount) return new Map<string, string>();
    const map = new Map<string, string>();
    for (const wt of normalizeMountWorktrees(mount)) {
      const ref = wt.git?.ref ?? wt.branch;
      if (ref) map.set(ref, wt.label);
      map.set(wt.label, wt.label);
    }
    return map;
  }, [mount]);

  return (
    <section aria-labelledby="be-registry-heading" className="space-y-2">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h3
          id="be-registry-heading"
          className="text-xs font-semibold text-default-700 uppercase tracking-wide"
        >
          Builds registry ({visibleBuilds.length}
          {includeOrphans
            ? ` de ${allBuilds.length}`
            : ` · ${model.orphanBuilds.length} huérfanas ocultas`}
          )
        </h3>
        <Checkbox
          size="sm"
          isSelected={includeOrphans}
          onValueChange={setIncludeOrphans}
        >
          <span className="text-xs">Incluir huérfanas</span>
        </Checkbox>
      </div>

      {visibleBuilds.length === 0 ? (
        <p className="text-xs text-default-500 border border-dashed border-divider rounded-md p-4 text-center">
          {allBuilds.length === 0
            ? "Sin builds registrados."
            : "Todos los builds visibles son huérfanos. Activá el checkbox para verlos."}
        </p>
      ) : (
        <div className="border border-default-200 rounded-md">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-default-700 uppercase tracking-wide">
                <ThSticky width="w-8" />
                <ThSticky>Ref</ThSticky>
                <ThSticky>SHA</ThSticky>
                <ThSticky>Estado</ThSticky>
                <ThSticky>Version</ThSticky>
                <ThSticky>Dev</ThSticky>
                <ThSticky>Cuándo</ThSticky>
                <ThSticky align="right">Acciones</ThSticky>
              </tr>
            </thead>
            <tbody>
              {visibleBuilds.map((b) => {
                const isOrphan = orphanIds.has(b.id);
                const canDeployThis =
                  b.status === "success" && !!b.result?.version;
                const isInSbx =
                  !!appliedShaLong &&
                  !!b.result?.sha &&
                  b.result.sha === appliedShaLong;
                const isInProd =
                  prodCurrentVersion != null &&
                  b.result?.version === prodCurrentVersion;
                const isDeployCandidate =
                  canDeployThis && isInSbx && !isInProd && canPromoteProd;
                const isExpanded = expandedBuildId === b.id;
                const worktreeLabel =
                  worktreeLabelByRef.get(b.git_ref) ??
                  (b.git_ref === "latest"
                    ? (worktreeLabelByRef.get("canonical") ?? null)
                    : null);
                const rowBg =
                  isInSbx && isInProd
                    ? "bg-success-50/60 hover:bg-success-100/60"
                    : isInProd
                      ? "bg-warning-50/60 hover:bg-warning-100/60"
                      : isInSbx
                        ? "bg-primary-50/60 hover:bg-primary-100/60"
                        : isOrphan
                          ? "bg-default-50/60 italic hover:bg-default-100/60"
                          : "hover:bg-default-50";
                return (
                  <Fragment key={b.id}>
                    <tr
                      className={`relative border-t border-default-200 cursor-pointer ${rowBg}`}
                      onClick={() => onOpenDrawer(`build:${b.id}`)}
                    >
                      <td
                        className="px-2 py-1.5 align-middle"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {(isInSbx || isInProd) && (
                          <span className="absolute top-1/2 -translate-y-1/2 left-0 -translate-x-1/2 z-10 inline-flex flex-col gap-0.5">
                            {isInProd && (
                              <AppTooltip
                                variant="action"
                                title="Este build corre en Producción"
                                placement="right"
                              >
                                <span className="inline-flex items-center justify-center rounded-full bg-warning-100 text-warning-700 w-4 h-4 cursor-help">
                                  <Rocket size={10} />
                                </span>
                              </AppTooltip>
                            )}
                            {isInSbx && (
                              <AppTooltip
                                variant="action"
                                title="Este build corre en el Sandbox aplicado"
                                placement="right"
                              >
                                <span className="inline-flex items-center justify-center rounded-full bg-primary-100 text-primary-700 w-4 h-4 cursor-help">
                                  <Server size={10} />
                                </span>
                              </AppTooltip>
                            )}
                          </span>
                        )}
                        <Button
                          size="sm"
                          isIconOnly
                          variant="light"
                          aria-label={
                            isExpanded ? "Ocultar commits" : "Ver commits"
                          }
                          aria-expanded={isExpanded}
                          onPress={() =>
                            setExpandedBuildId(isExpanded ? null : b.id)
                          }
                        >
                          {isExpanded ? (
                            <ChevronDown size={14} />
                          ) : (
                            <ChevronRight size={14} />
                          )}
                        </Button>
                      </td>
                      <td className="px-3 py-1.5 align-middle">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <code className="text-default-700">{b.git_ref}</code>
                          {isOrphan && (
                            <AppTooltip
                              variant="action"
                              title="Rama sin worktree y sin deploy prod actual"
                            >
                              <Chip
                                size="sm"
                                color="default"
                                variant="flat"
                                className="cursor-help"
                              >
                                huérfana
                              </Chip>
                            </AppTooltip>
                          )}
                        </div>
                      </td>
                      <td
                        className="px-3 py-1.5 align-middle"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {b.result?.sha ? (
                          <AppTooltip
                            variant="dense"
                            title={`Commit ${b.result.sha.slice(0, 8)}`}
                            subtitle={b.result.sha}
                            rows={[
                              { label: "Ref", value: b.git_ref },
                              {
                                label: "Version",
                                value: b.result.version ?? "—",
                              },
                              {
                                label: "Buildeado",
                                value: `hace ${formatRelative(b.created_at)}`,
                              },
                            ]}
                            footer="Click para ver commit + plan asociado"
                            placement="top"
                          >
                            <button
                              type="button"
                              className="font-mono text-primary-600 hover:text-primary-700 hover:underline focus:outline-none focus-visible:ring-1 focus-visible:ring-primary/40 rounded"
                              onClick={() =>
                                onOpenCommitDrawer({
                                  sha: b.result!.sha,
                                  ref: b.git_ref,
                                  worktreeLabel,
                                })
                              }
                            >
                              {b.result.sha.slice(0, 8)}
                            </button>
                          </AppTooltip>
                        ) : (
                          <span className="text-default-400">—</span>
                        )}
                      </td>
                      <td className="px-3 py-1.5 align-middle">
                        <BuildStatusChip status={b.status} />
                      </td>
                      <td className="px-3 py-1.5 align-middle">
                        {b.result?.version ? (
                          <code className="text-[11px]">
                            {b.result.version}
                          </code>
                        ) : (
                          <span className="text-default-400">—</span>
                        )}
                      </td>
                      <td className="px-3 py-1.5 align-middle">
                        {b.requested_by_dev_id != null ? (
                          <DevName
                            devId={b.requested_by_dev_id}
                            devsById={devsById}
                          />
                        ) : (
                          <span className="text-default-400">—</span>
                        )}
                      </td>
                      <td className="px-3 py-1.5 align-middle">
                        <AppTooltip
                          variant="action"
                          title={formatDateTime(b.created_at)}
                          placement="top"
                        >
                          <span className="text-default-700 cursor-help">
                            {formatRelative(b.created_at)}
                          </span>
                        </AppTooltip>
                      </td>
                      <td
                        className="px-3 py-1.5 align-middle text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {canDeployThis ? (
                          <AppTooltip
                            variant="dense"
                            title="Deployar a producción"
                            footer={
                              isDeployCandidate
                                ? "Candidato natural: corre en Sbx, aún no en Prod"
                                : canPromoteProd
                                  ? "Promueve esta version al entorno productivo"
                                  : "Requiere capability promote_prod sobre este service"
                            }
                            placement="top"
                          >
                            <span className="inline-flex">
                              {isDeployCandidate ? (
                                <Button
                                  size="sm"
                                  variant="solid"
                                  color="warning"
                                  startContent={<Rocket size={13} />}
                                  onPress={() =>
                                    b.result?.version &&
                                    onRequestDeploy(b.result.version)
                                  }
                                >
                                  Deploy
                                </Button>
                              ) : (
                                <Button
                                  size="sm"
                                  isIconOnly
                                  variant="light"
                                  color="warning"
                                  aria-label="Deployar a producción"
                                  isDisabled={!canPromoteProd || isInProd}
                                  onPress={() =>
                                    b.result?.version &&
                                    onRequestDeploy(b.result.version)
                                  }
                                >
                                  <Rocket size={14} />
                                </Button>
                              )}
                            </span>
                          </AppTooltip>
                        ) : (
                          <span className="text-default-300 text-[11px]">
                            —
                          </span>
                        )}
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr className="border-t border-default-200 bg-default-50">
                        <td colSpan={8} className="px-3 py-3">
                          <CommitDetailAccordion
                            serviceSlug={serviceSlug}
                            worktreeLabel={worktreeLabel}
                            currentSha={b.result?.sha ?? null}
                            refLabel={b.git_ref}
                            onOpenPlan={onOpenPlan}
                          />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function readIncludeOrphans(): boolean {
  try {
    return window.localStorage.getItem(INCLUDE_ORPHANS_KEY) === "1";
  } catch {
    return false;
  }
}

function ThSticky({
  children,
  align = "left",
  width,
}: {
  children?: React.ReactNode;
  align?: "left" | "right";
  width?: string;
}) {
  return (
    <th
      className={[
        "sticky top-0 z-10 bg-default-100 px-3 py-2 font-semibold",
        align === "right" ? "text-right" : "text-left",
        width ?? "",
      ].join(" ")}
    >
      {children}
    </th>
  );
}
