import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import {
  ChevronDown,
  ChevronRight,
  GitBranch,
  Hammer,
  Rocket,
} from "lucide-react";
import { useState } from "react";
import type { PlanKind } from "../../../../api/types";
import { AppTooltip } from "../../../../components/ChartTooltipCard";
import { formatDateTime } from "../../../Plans/utils/formatDateTime";
import { formatRelative } from "../../../Sandbox/utils/formatRelative";
import { CommitDetailAccordion } from "../../components/CommitDetailAccordion";
import { mountLeaseColor } from "../../types/beStatusColors";
import type { BranchCard } from "../../types/beBranchModel";

interface Props {
  serviceSlug: string;
  branch: BranchCard;
  devsById: Map<number, { id: number; name: string }>;
  canBuildPush: boolean;
  canPromoteProd: boolean;
  onRequestBuild: (gitRef: string) => void;
  onRequestDeploy: (version: string) => void;
  onOpenDrawer: (key: string) => void;
  onOpenPlan?: (planId: number, kind: PlanKind) => void;
}

/** Card por rama del layout BE-2 (post-Fase 9). Fusiona Sbx + Registry en
 *  una card; la info de Prod se mudó a la columna Producción propia del
 *  panel. La rama que corre en Prod mantiene mini chip "corre en Prod" +
 *  border-success como pista visual sin necesidad de mirar la col Prod.
 *
 *  ```
 *  ┌ [name] [chip corre en Prod] [chip canonical] [N builds] ─────┐
 *  │ [Sandbox column]              [Registry column]              │
 *  │ acciones inline: build push · deploy prod · ver diff          │
 *  │ ↳ expandible → CommitDetailAccordion                          │
 *  └──────────────────────────────────────────────────────────────┘
 *  ```
 *
 *  Border success + tint cuando `branch.isRunningInProd`. Sin acciones
 *  destructivas (mount/release lease quedan gated en el drawer para
 *  reducir superficie de errores accidentales). */
export function BeUnifiedBranchCard({
  serviceSlug,
  branch,
  devsById,
  canBuildPush,
  canPromoteProd,
  onRequestBuild,
  onRequestDeploy,
  onOpenDrawer,
  onOpenPlan,
}: Props) {
  const [expanded, setExpanded] = useState(false);
  const { sbx, registry, isRunningInProd, isCanonical } = branch;

  // El deploy prod matchea por `version`. Cuando la rama corre en prod pero su
  // último build NO es el deployado, prod está atrás → toda la card va warning
  // para señalizar "hay algo más nuevo sin deployar".
  const latestVersion = registry.lastSuccessBuild?.result?.version ?? null;
  const latestIsInProd =
    isRunningInProd &&
    latestVersion != null &&
    latestVersion === branch.prod.version;
  const prodBehind =
    isRunningInProd && !latestIsInProd && branch.prod.version != null;

  const border = prodBehind
    ? "border-warning-300 bg-warning-50/40"
    : isRunningInProd
      ? "border-success-300 bg-success-50/40"
      : isCanonical
        ? "border-primary-200 bg-primary-50/30"
        : "border-default-200";

  const drawerKey =
    sbx.worktreeLabel != null
      ? `wt:${sbx.worktreeLabel}`
      : `branch:${branch.name}`;
  const canBuild = canBuildPush;
  const deployableVersion = registry.lastSuccessBuild?.result?.version ?? null;

  return (
    <article
      aria-label={`Rama ${branch.name}`}
      className={`rounded-md border ${border} p-3 space-y-3`}
    >
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0 flex-1 flex items-center gap-2 flex-wrap">
          <GitBranch
            size={14}
            className={
              prodBehind
                ? "text-warning"
                : isRunningInProd
                  ? "text-success"
                  : isCanonical
                    ? "text-primary"
                    : "text-default-400"
            }
          />
          <code className="text-sm font-mono text-foreground truncate">
            {branch.name}
          </code>
          {isRunningInProd && (
            <AppTooltip
              variant="action"
              title="Esta rama tiene el deploy activo en prod — no necesariamente su último build"
            >
              <Chip
                size="sm"
                color="success"
                variant="flat"
                className="cursor-help"
              >
                corre en Prod
              </Chip>
            </AppTooltip>
          )}
          {isCanonical && (
            <Chip size="sm" color="primary" variant="flat">
              canonical
            </Chip>
          )}
          {sbx.dirty && (
            <Chip size="sm" color="warning" variant="flat">
              dirty
            </Chip>
          )}
          <span className="text-[11px] text-default-500">
            {registry.totalBuilds} build{registry.totalBuilds === 1 ? "" : "s"}
          </span>
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          <AppTooltip
            variant="dense"
            title="Build + push del último commit"
            footer={
              canBuild
                ? "Encola un job de build para esta rama"
                : "Requiere capability build_push_be sobre este service"
            }
          >
            <span className="inline-flex">
              <Button
                size="sm"
                variant="light"
                color="primary"
                isIconOnly
                isDisabled={!canBuild}
                aria-label="Build + push"
                onPress={() => onRequestBuild(branch.name)}
              >
                <Hammer size={14} />
              </Button>
            </span>
          </AppTooltip>
          <AppTooltip
            variant="dense"
            title="Deployar a producción"
            footer={
              !deployableVersion
                ? "No hay build success para esta rama todavía"
                : canPromoteProd
                  ? `Promueve version ${deployableVersion}`
                  : "Requiere capability promote_prod sobre este service"
            }
          >
            <span className="inline-flex">
              <Button
                size="sm"
                variant="light"
                color="success"
                isIconOnly
                isDisabled={!deployableVersion || !canPromoteProd}
                aria-label="Deployar a producción"
                onPress={() =>
                  deployableVersion && onRequestDeploy(deployableVersion)
                }
              >
                <Rocket size={14} />
              </Button>
            </span>
          </AppTooltip>
          <Button
            size="sm"
            variant="light"
            onPress={() => onOpenDrawer(drawerKey)}
          >
            Ver diff
          </Button>
          <AppTooltip
            variant="action"
            title={expanded ? "Ocultar commits" : "Ver últimos commits"}
          >
            <Button
              size="sm"
              isIconOnly
              variant="light"
              aria-label={expanded ? "Ocultar commits" : "Ver últimos commits"}
              aria-expanded={expanded}
              onPress={() => setExpanded((v) => !v)}
            >
              {expanded ? (
                <ChevronDown size={16} />
              ) : (
                <ChevronRight size={16} />
              )}
            </Button>
          </AppTooltip>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
        <SbxCell sbx={sbx} devsById={devsById} />
        <RegistryCell
          registry={registry}
          prod={branch.prod}
          latestIsInProd={latestIsInProd}
          prodBehind={prodBehind}
        />
      </div>

      {expanded && (
        <div className="pt-2 border-t border-divider">
          <CommitDetailAccordion
            serviceSlug={serviceSlug}
            worktreeLabel={sbx.worktreeLabel}
            currentSha={sbx.headSha ?? registry.lastSuccessBuild?.result?.sha ?? null}
            refLabel={branch.name}
            onOpenPlan={onOpenPlan}
          />
        </div>
      )}
    </article>
  );
}

// ---- Cells --------------------------------------------------------

function SbxCell({
  sbx,
  devsById,
}: {
  sbx: BranchCard["sbx"];
  devsById: Map<number, { id: number; name: string }>;
}) {
  const holderName =
    sbx.leaseHolderDevId != null
      ? (devsById.get(sbx.leaseHolderDevId)?.name ?? `dev#${sbx.leaseHolderDevId}`)
      : null;
  return (
    <div className="border border-default-200 rounded-md p-2 space-y-1 bg-content1">
      <CellLabel>Sandbox</CellLabel>
      {sbx.kind === "none" ? (
        <p className="text-default-500 text-[11px]">
          Sin worktree ni canonical match.
        </p>
      ) : (
        <>
          <div className="flex items-center gap-1.5 flex-wrap">
            {sbx.isApplied && (
              <Chip size="sm" color="secondary" variant="flat">
                aplicado ahora
              </Chip>
            )}
            {sbx.kind === "worktree" && sbx.worktreeLabel && (
              <code className="text-[11px] text-default-700">
                {sbx.worktreeLabel}
              </code>
            )}
            {sbx.kind === "canonical" && (
              <span className="text-[11px] text-primary">canonical</span>
            )}
          </div>
          {sbx.headShortSha && (
            <div className="flex items-center gap-1">
              <code className="text-[11px] text-default-500">
                {sbx.headShortSha}
              </code>
            </div>
          )}
          {sbx.headSubject && (
            <p className="text-[11px] text-default-700 line-clamp-1">
              {sbx.headSubject}
            </p>
          )}
          {holderName && (
            <Chip
              size="sm"
              color={mountLeaseColor(sbx.leaseKind)}
              variant="flat"
              className="mt-0.5"
            >
              {holderName}
              {sbx.leaseKind === "autofix" ? " (bot)" : ""}
            </Chip>
          )}
        </>
      )}
    </div>
  );
}

function RegistryCell({
  registry,
  prod,
  latestIsInProd,
  prodBehind,
}: {
  registry: BranchCard["registry"];
  prod: BranchCard["prod"];
  latestIsInProd: boolean;
  prodBehind: boolean;
}) {
  const last = registry.lastSuccessBuild;
  const latestVersion = last?.result?.version ?? null;

  return (
    <div className="border border-default-200 rounded-md p-2 space-y-1 bg-content1">
      <CellLabel>Último build</CellLabel>
      {!last ? (
        <p className="text-default-500 text-[11px]">
          Sin build success para esta rama.
        </p>
      ) : (
        <>
          <div className="flex items-center gap-1.5 flex-wrap">
            <code className="text-[11px] text-default-700 font-mono">
              {latestVersion ?? "—"}
            </code>
            {latestIsInProd && (
              <Chip size="sm" color="success" variant="flat">
                en prod
              </Chip>
            )}
            {prodBehind && (
              <AppTooltip
                variant="action"
                title="Hay un build más nuevo que el que corre en producción — falta deployar"
              >
                <Chip
                  size="sm"
                  color="warning"
                  variant="flat"
                  className="cursor-help"
                >
                  más nuevo que prod
                </Chip>
              </AppTooltip>
            )}
          </div>
          {last.result?.sha && (
            <code className="text-[11px] text-default-500 font-mono">
              {last.result.sha.slice(0, 8)}
            </code>
          )}
          <p className="text-[11px] text-default-500">
            <AppTooltip
              variant="action"
              title={formatDateTime(last.created_at)}
              placement="top"
            >
              <span className="cursor-help">
                hace {formatRelative(last.created_at)}
              </span>
            </AppTooltip>
          </p>
          {prodBehind && (
            <div className="mt-1 pt-1 border-t border-default-200 flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] uppercase tracking-wide text-success-700 font-semibold">
                En prod
              </span>
              <code className="text-[11px] font-mono font-semibold text-success-700">
                {prod.version}
              </code>
              {prod.sha && (
                <code className="text-[11px] font-mono text-success-700/80">
                  {prod.sha.slice(0, 8)}
                </code>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function CellLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[10px] uppercase tracking-wide text-default-500 font-semibold">
      {children}
    </p>
  );
}
