import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import {
  ChevronDown,
  ChevronRight,
  Info,
  Rocket,
  RotateCcw,
} from "lucide-react";
import { Fragment, useState } from "react";
import { getBeDeploy } from "../../../../api/managementClient";
import type {
  BeDeployRequest,
  BeDeployStep,
} from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { AppTooltip } from "../../../../components/ChartTooltipCard";
import { ConfirmationChip } from "../../../Deployments/components/ProdFpTable";
import { formatDateTime } from "../../../Plans/utils/formatDateTime";
import { formatRelative } from "../../../Sandbox/utils/formatRelative";
import {
  ProdSnapshotSubheader,
  type ProdSnapshot,
} from "../../components/ProdSnapshotSubheader";
import type { SbxSnapshot } from "../../components/SbxSnapshotSubheader";
import { DEPLOY_STATUS_COLOR } from "../../types/beStatusColors";

interface Props {
  serviceSlug: string;
  sbxSnapshot: SbxSnapshot;
  prodSnapshot: ProdSnapshot;
  history: BeDeployRequest[];
  lastDeploy: BeDeployRequest | null;
  canPromoteProd: boolean;
  currentVersion: string | null;
  onRequestDeploy: (version: string) => void;
  onOpenDrawer: (key: string) => void;
}

const VISIBLE_HISTORY_CAP = 10;

/** Columna Producción del layout BE-2 4-col (Fase 9). Vive en
 *  `col-span-1` (~1/4 del panel). Layout vertical compacto:
 *
 *  1. `ProdSnapshotSubheader` (con drift chip).
 *  2. Banner "Deploy activo" cuando `lastDeploy.status ∈ {running,
 *     requested}` — link Ver steps abre drawer `deploy:<id>`.
 *  3. Historial de deploys en tabla con chevron por row:
 *     - Row: version + status chip + dev + when + ConfirmationChip.
 *     - Sub-row (expandido): steps del compose via `getBeDeploy`
 *       (name + status + exit_code + output).
 *     - Acción `Rollback` (RotateCcw): mismo `postBeDeploy`, gated por
 *       `canPromoteProd` y `d.status === "success"` y `d.version !==
 *       currentVersion` (no rollback a lo mismo).
 *  4. Cap 10 rows visibles + link "Ver más" que abre drawer `history`.
 */
export function BeUnifiedProdColumn({
  serviceSlug,
  sbxSnapshot,
  prodSnapshot,
  history,
  lastDeploy,
  canPromoteProd,
  currentVersion,
  onRequestDeploy,
  onOpenDrawer,
}: Props) {
  const isActive =
    lastDeploy?.status === "running" || lastDeploy?.status === "requested";
  const visible = history.slice(0, VISIBLE_HISTORY_CAP);
  const overflow = Math.max(0, history.length - VISIBLE_HISTORY_CAP);

  return (
    <aside className="flex flex-col gap-3 min-h-0">
      <ProdSnapshotSubheader
        prod={prodSnapshot}
        sbxForDrift={sbxSnapshot}
      />

      {isActive && lastDeploy && (
        <ActiveDeployBanner
          deploy={lastDeploy}
          onOpenDrawer={onOpenDrawer}
        />
      )}

      <section
        aria-labelledby="be-prod-history-heading"
        className="space-y-1.5"
      >
        <h3
          id="be-prod-history-heading"
          className="text-[11px] font-semibold text-default-700 uppercase tracking-wide"
        >
          Historial deploys ({history.length})
        </h3>
        {visible.length === 0 ? (
          <p className="text-[11px] text-default-500 border border-dashed border-divider rounded-md p-3 text-center">
            Sin deploys registrados.
          </p>
        ) : (
          <div className="border border-default-200 rounded-md overflow-hidden">
            <ul className="divide-y divide-default-200">
              {visible.map((d) => (
                <DeployRow
                  key={d.id}
                  serviceSlug={serviceSlug}
                  deploy={d}
                  isCurrent={d.version === currentVersion && d.status === "success"}
                  canPromoteProd={canPromoteProd}
                  onRequestDeploy={onRequestDeploy}
                  onOpenDrawer={onOpenDrawer}
                />
              ))}
            </ul>
          </div>
        )}
        {overflow > 0 && (
          <p className="text-[11px] text-default-400 text-right">
            +{overflow} deploys anteriores no listados
          </p>
        )}
      </section>
    </aside>
  );
}

// ---- Deploy activo banner --------------------------------------

function ActiveDeployBanner({
  deploy,
  onOpenDrawer,
}: {
  deploy: BeDeployRequest;
  onOpenDrawer: (key: string) => void;
}) {
  return (
    <div className="rounded-md border border-primary-200 bg-primary-50 p-2.5 space-y-1.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-primary-700 uppercase tracking-wide text-[10px]">
          Deploy activo
        </span>
        <Chip
          size="sm"
          color={DEPLOY_STATUS_COLOR[deploy.status]}
          variant="flat"
        >
          {deploy.status}
        </Chip>
      </div>
      <p className="text-default-700 truncate">
        <code className="font-mono">{deploy.version}</code>
        <span className="text-default-500"> por </span>
        {deploy.requested_by.name}
      </p>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-default-500">
          iniciado {formatRelative(deploy.created_at)}
        </span>
        <Button
          size="sm"
          variant="light"
          color="primary"
          onPress={() => onOpenDrawer(`deploy:${deploy.id}`)}
        >
          Ver steps
        </Button>
      </div>
    </div>
  );
}

// ---- Deploy row (con chevron + rollback) -----------------------

function DeployRow({
  serviceSlug,
  deploy,
  isCurrent,
  canPromoteProd,
  onRequestDeploy,
  onOpenDrawer,
}: {
  serviceSlug: string;
  deploy: BeDeployRequest;
  isCurrent: boolean;
  canPromoteProd: boolean;
  onRequestDeploy: (version: string) => void;
  onOpenDrawer: (key: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const canRollback =
    !isCurrent && deploy.status === "success" && canPromoteProd;

  return (
    <Fragment>
      <li
        className={[
          "relative p-2 flex items-start gap-1.5 transition-colors",
          isCurrent
            ? "bg-warning-50/60 hover:bg-warning-100/60"
            : "hover:bg-default-50",
        ].join(" ")}
      >
        {isCurrent && (
          <span className="absolute top-0.5 left-1 z-10">
            <AppTooltip
              variant="action"
              title="Deploy actualmente corriendo en Producción"
              placement="right"
            >
              <span className="inline-flex items-center justify-center rounded-full bg-warning-100 text-warning-700 w-4 h-4 cursor-help">
                <Rocket size={10} />
              </span>
            </AppTooltip>
          </span>
        )}
        <Button
          size="sm"
          isIconOnly
          variant="light"
          aria-label={expanded ? "Ocultar steps" : "Ver steps"}
          aria-expanded={expanded}
          onPress={() => setExpanded((v) => !v)}
          className="min-w-6 h-6 mt-0.5"
        >
          {expanded ? (
            <ChevronDown size={12} />
          ) : (
            <ChevronRight size={12} />
          )}
        </Button>
        <div
          className="min-w-0 flex-1 cursor-pointer"
          onClick={() => onOpenDrawer(`deploy:${deploy.id}`)}
        >
          <div className="flex items-center gap-1 flex-wrap">
            <code className="text-[11px] text-default-700 font-mono truncate">
              {deploy.version}
            </code>
            {deploy.detail && (
              <AppTooltip variant="action" title={deploy.detail}>
                <Info
                  size={11}
                  className="text-danger-500 cursor-help"
                  aria-label="con detalle"
                />
              </AppTooltip>
            )}
            <div className="ml-auto flex items-center gap-1">
              <Chip
                size="sm"
                color={DEPLOY_STATUS_COLOR[deploy.status]}
                variant="flat"
              >
                {deploy.status}
              </Chip>
              <ConfirmationChip lastEventId={deploy.last_event_id} />
            </div>
          </div>
          <p className="text-[10px] text-default-500 mt-0.5">
            {deploy.requested_by.name} ·{" "}
            <AppTooltip
              variant="action"
              title={formatDateTime(deploy.created_at)}
              placement="top"
            >
              <span className="cursor-help">
                hace {formatRelative(deploy.created_at)}
              </span>
            </AppTooltip>
          </p>
        </div>
        <AppTooltip
          variant="dense"
          title={`Volver a ${deploy.version}`}
          footer={
            !canPromoteProd
              ? "Requiere capability promote_prod sobre este service"
              : isCurrent
                ? "Esta es la version actual"
                : deploy.status !== "success"
                  ? "Solo se puede rollback a deploys success"
                  : "Vuelve a promover esta version"
          }
          placement="top"
        >
          <span className="inline-flex">
            <Button
              size="sm"
              isIconOnly
              variant="light"
              color="primary"
              aria-label={`Rollback a ${deploy.version}`}
              isDisabled={!canRollback}
              onPress={() => onRequestDeploy(deploy.version)}
              className="min-w-6 h-6"
            >
              <RotateCcw size={12} />
            </Button>
          </span>
        </AppTooltip>
      </li>
      {expanded && (
        <li className="border-t border-default-200 bg-default-50 p-2">
          <DeploySteps
            serviceSlug={serviceSlug}
            remoteDeployId={deploy.remote_deploy_id}
          />
        </li>
      )}
    </Fragment>
  );
}

// ---- Steps sub-row (fetch on-demand) ---------------------------

function DeploySteps({
  serviceSlug,
  remoteDeployId,
}: {
  serviceSlug: string;
  remoteDeployId: number | null;
}) {
  const detailQuery = useQuery({
    queryKey: [
      "infra",
      "prod",
      "be",
      "deploy-detail",
      serviceSlug,
      remoteDeployId,
    ],
    queryFn: () =>
      remoteDeployId != null
        ? getBeDeploy(serviceSlug, remoteDeployId)
        : Promise.reject(new Error("Sin remote_deploy_id")),
    enabled: remoteDeployId != null,
    staleTime: 30_000,
  });

  if (remoteDeployId == null) {
    return (
      <p className="text-[11px] text-default-500">
        Sin remote_deploy_id — el pedido nunca llegó a `.1` (o el registro
        local es previo a directive #2091).
      </p>
    );
  }

  if (detailQuery.isLoading) {
    return (
      <div className="flex items-center gap-2 text-default-500">
        <Spinner size="sm" />
        <span className="text-[11px]">Consultando steps…</span>
      </div>
    );
  }

  if (detailQuery.error) {
    return <ApiErrorMessage error={detailQuery.error} />;
  }

  const steps = detailQuery.data?.steps ?? [];
  if (steps.length === 0) {
    return (
      <p className="text-[11px] text-default-500">
        Sin steps registrados por `.1`.
      </p>
    );
  }

  return (
    <ol className="space-y-1.5">
      {steps.map((step, idx) => (
        <StepRow key={`${step.name}-${idx}`} step={step} />
      ))}
    </ol>
  );
}

function StepRow({ step }: { step: BeDeployStep }) {
  const color =
    step.status === "success"
      ? "success"
      : step.status === "failed"
        ? "danger"
        : step.status === "running"
          ? "primary"
          : "default";
  return (
    <li className="border border-default-200 rounded p-1.5 space-y-1 bg-content1">
      <div className="flex items-center justify-between gap-2">
        <code className="text-[11px] font-mono text-foreground truncate">
          {step.name}
        </code>
        <Chip size="sm" color={color} variant="flat">
          {step.status}
          {step.exit_code != null && ` (${step.exit_code})`}
        </Chip>
      </div>
      {step.output && (
        <pre className="text-[10px] font-mono text-default-500 bg-default-50 border border-default-200 rounded p-1.5 overflow-x-auto whitespace-pre-wrap max-h-32">
          {step.output}
        </pre>
      )}
    </li>
  );
}
