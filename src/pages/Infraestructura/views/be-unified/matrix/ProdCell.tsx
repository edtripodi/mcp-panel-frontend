import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { Hammer } from "lucide-react";
import { getBeDeploy } from "../../../../../api/managementClient";
import type {
  BeDeployRequest,
  BeDeployStep,
  RecreateKind,
} from "../../../../../api/types";
import { ApiErrorMessage } from "../../../../../components/ApiErrorMessage";
import { AppTooltip } from "../../../../../components/ChartTooltipCard";
import { ErrorDetailBlock } from "../../../../../components/ErrorDetailBlock";
import { DeployActionButton } from "./DeployActionButton";
import { ConfirmationChip } from "../../../../Deployments/components/ProdFpTable";
import { BuildStatusChip } from "../../../../Sandbox/components/builds/BuildStatusChip";
import { formatDateTime } from "../../../../Plans/utils/formatDateTime";
import { formatRelative } from "../../../../Sandbox/utils/formatRelative";
import type {
  MatrixCommitTarget,
  MatrixRow,
} from "../../../types/beCommitMatrix";
import { DEPLOY_STATUS_COLOR } from "../../../types/beStatusColors";

export type ProdCellProps =
  | {
    variant: "detail";
    serviceSlug: string;
    row: MatrixRow;
  }
  | {
    variant?: "cell";
    serviceSlug: string;
    row: MatrixRow;
    canPromoteProd: boolean;
    canBuildPush: boolean;
    /** `true` cuando esta fila es el candidato natural de deploy (su imagen
     *  corre en el sandbox y todavía no está en prod) → el botón pasa a
     *  `solid`. */
    isDeployCandidate: boolean;
    /** `true` cuando el sandbox corre este commit y todavía no hay imagen —
     *  el 🔨 pasa a `solid` con label y la celda explica por qué todavía no
     *  hay deploy que ofrecer. */
    isBuildCandidate: boolean;
    /** `true` cuando el commit sólo existe en el checkout local
     *  (`commit.inRemote === false`) — la fila **no ofrece el botón 🔨**
     *  (regla del user: sólo se puede construir a partir de commits en el
     *  remoto). En su lugar aparece una leyenda warning. `null` (backend
     *  viejo, commit sintetizado desde `wt.git.head_*`) NO cuenta como
     *  local-only — el flag tiene que llegar `false` explícito. */
    isLocalOnly: boolean;
    /** Commit a buildear, con su worktree y rama. Null en tail rows sin SHA. */
    buildTarget: MatrixCommitTarget | null;
    /** Dispara el `BuildConfirmModal` **preseteado** a ese commit. */
    onRequestBuild: (target: MatrixCommitTarget) => void;
    /** Dispara el confirm de deploy con la `version` de esta imagen. */
    onRequestDeploy: (version: string) => void;
  };

/** Regla del 🔨: es para commits **sin imagen en el registry**. Una imagen ya
 *  construida se promueve con el 🚀 en la misma columna. Casos que SÍ lo
 *  llevan aunque exista un `BuildRequest`: `failed` (no dejó imagen — es
 *  reintento) y `built` sin `version` (imagen no deployable). `pending`/
 *  `running` no: ya hay un build en vuelo. */
function canBuildRow(sbx: MatrixRow["sbx"]): boolean {
  if (sbx.state === "pending" || sbx.state === "running") return false;
  return sbx.version == null;
}

/** Columna Producción de una fila de la matriz — subdividida en dos
 *  sub-columnas visuales (mismo `<td>`):
 *
 *  | sub-col   | contenido                                            |
 *  |-----------|------------------------------------------------------|
 *  | Registry  | 🔨 Construir | version en mono | (row tint si corre) |
 *  | VPS       | vacío        | 🚀 Deployar    | (row tint si corre) |
 *
 *  El row tint success cuando `prod.isCurrent` lo dibuja `MatrixCommitRow`
 *  (aplica a toda la fila, no sólo a este `<td>`). Local-only cae en Registry
 *  como 🔨 disabled con warning en el tooltip. La prose extensa ("estuvo en
 *  prod hace X", "corriendo desde X", "falta construir") migró a los tooltips
 *  de las acciones — a 10% de ancho no hay lugar para renglones auxiliares. */
export function ProdCell(props: ProdCellProps) {
  const { serviceSlug, row } = props;
  const { prod, sbx } = row;

  if (props.variant === "detail") {
    return (
      <div className="space-y-1.5">
        {prod.deploys.length === 0 ? (
          <p className="text-[11px] text-default-500 italic">
            {sbx.version
              ? "Esta imagen nunca se deployó a producción."
              : "Sin imagen, no hay deploy posible."}
          </p>
        ) : (
          <ul className="space-y-1">
            {prod.deploys.map((d) => (
              <li key={d.id}>
                <DeployDetailRow serviceSlug={serviceSlug} deploy={d} />
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  const showBuild = canBuildRow(sbx);
  // Sólo mostramos el botón cuando el BE nos dice que hay algo que promover
  // (`deploy` = nunca deployada / `revert` = ya estuvo antes). `none` cubre
  // dos casos: no hay imagen, o esta version ya es la que corre — en ambos
  // no ofrecemos "Deployar nuevamente" (decisión del user: la señal "esto
  // corre" ya la lleva el row tint success; el botón de redeploy sólo agrega
  // ruido y riesgo). El único caso donde se ofrece re-deploy es `revert`, que
  // es una version DISTINTA que ya estuvo y se quiere volver a ella.
  const deployAction = prod.action !== "none" ? prod.action : null;

  return (
    // `grid-cols-2` espeja los sub-labels "Registry | VPS" del banner. Divider
    // vertical entre las dos con la misma `border-default-300` que separa las
    // columnas top-level (única fuente: `MATRIX_COL_DIVIDER_CLASS`). Aplicado
    // al hijo con `[&>*:first-child]:*` para no meter un wrapper extra por
    // sub-cell: `border-r` + `pr-1` a Registry, `pl-1` a VPS. Con eso las
    // celdas del `<td>` se leen como una mini-grilla de dos columnas
    // separada por la misma línea que la grilla mayor. `min-w-0` en el
    // contenedor y `items-center` para que icon-only y version code queden
    // alineados verticalmente.
    <div className="min-w-0 grid grid-cols-2 items-center [&>*:first-child]:pr-1 [&>*:first-child]:border-r [&>*:first-child]:border-default-300 [&>*:last-child]:pl-1">
      <RegistrySubCell
        sbx={sbx}
        showBuild={showBuild}
        buildTarget={props.buildTarget}
        isLocalOnly={props.isLocalOnly}
        isBuildCandidate={props.isBuildCandidate}
        canBuildPush={props.canBuildPush}
        onRequestBuild={props.onRequestBuild}
      />
      <VpsSubCell
        version={sbx.version}
        deployAction={deployAction}
        canPromoteProd={props.canPromoteProd}
        isDeployCandidate={props.isDeployCandidate}
        lastDeploy={prod.deploys[0] ?? null}
        onRequestDeploy={props.onRequestDeploy}
      />
    </div>
  );
}

function RegistrySubCell({
  sbx,
  showBuild,
  buildTarget,
  isLocalOnly,
  isBuildCandidate,
  canBuildPush,
  onRequestBuild,
}: {
  sbx: MatrixRow["sbx"];
  showBuild: boolean;
  buildTarget: MatrixCommitTarget | null;
  isLocalOnly: boolean;
  isBuildCandidate: boolean;
  canBuildPush: boolean;
  onRequestBuild: (target: MatrixCommitTarget) => void;
}) {
  // Imagen construida → mostrar version (código mono). El row tint se encarga
  // de decir "y esta es la que corre" cuando aplica. Si el build está en
  // vuelo pero no dejó version todavía, va el mismo placeholder que "sin
  // imagen" para no dar señal falsa de que hay imagen.
  if (sbx.version != null) {
    return (
      <div className="min-w-0">
        <AppTooltip
          variant="action"
          title={sbx.version}
          placement="top"
        >
          <code className="text-[11px] font-mono text-default-700 truncate block cursor-help">
            {sbx.version}
          </code>
        </AppTooltip>
      </div>
    );
  }

  if (isLocalOnly) {
    // Regla del user: local-only NO se puede buildear (BE lo rechaza con
    // 400 `ref_not_in_remote`). Botón disabled con tooltip explicativo en vez
    // de la leyenda larga que teníamos antes — el tint del tooltip lleva el
    // "por qué".
    return (
      <div className="min-w-0">
        <AppTooltip
          variant="dense"
          title="Este commit sólo existe en local"
          footer="Pusheálo al remoto para poder construir su imagen — el build clona desde origin."
          placement="top"
        >
          <span className="inline-flex flex-shrink-0">
            <Button
              isIconOnly
              size="sm"
              variant="flat"
              color="warning"
              className="h-6 w-6 min-w-6"
              isDisabled
              aria-label="No se puede construir: commit local-only"
            >
              <Hammer size={12} />
            </Button>
          </span>
        </AppTooltip>
      </div>
    );
  }

  if (showBuild && buildTarget) {
    return (
      <div className="min-w-0">
        <BuildButton
          target={buildTarget}
          canBuildPush={canBuildPush}
          isRetry={sbx.state === "failed"}
          emphasize={isBuildCandidate}
          onRequestBuild={onRequestBuild}
        />
      </div>
    );
  }

  // Build en vuelo de ESTE commit: el chip "Construyendo" sale acá — mismo
  // slot donde estaba el 🔨 que se clickeó — para que se lea "esta es la
  // imagen que se está construyendo". Antes vivía sólo en el banner del
  // sandbox y no ataba build a fila.
  if (
    (sbx.state === "pending" || sbx.state === "running") &&
    sbx.latest
  ) {
    return (
      <div className="min-w-0">
        <AppTooltip
          variant="dense"
          title={
            sbx.state === "pending"
              ? "Build encolado para este commit"
              : "Construyendo la imagen de este commit"
          }
          footer={`#${sbx.latest.id}`}
          placement="top"
        >
          <span className="inline-flex cursor-help">
            <BuildStatusChip status={sbx.latest.status} />
          </span>
        </AppTooltip>
      </div>
    );
  }

  // Tail row sin buildTarget.
  return <span className="text-[11px] text-default-400">—</span>;
}

function VpsSubCell({
  version,
  deployAction,
  canPromoteProd,
  isDeployCandidate,
  lastDeploy,
  onRequestDeploy,
}: {
  version: string | null;
  deployAction: "deploy" | "revert" | null;
  canPromoteProd: boolean;
  isDeployCandidate: boolean;
  /** Deploy más reciente asociado al commit — usado para renderizar los
   *  chips `recreate` (migrate/restart) y `migrations` cuando aplican
   *  (sprint 128, plan #2528). `null` en filas sin deploy. */
  lastDeploy: BeDeployRequest | null;
  onRequestDeploy: (version: string) => void;
}) {
  // Sin imagen construida → nada. El row tint tampoco aplica en este caso
  // (no puede correr algo que no existe). Placeholder mínimo para no dejar la
  // celda inclinada — mantiene el rail de la sub-columna.
  if (version == null || deployAction == null) {
    return <span className="text-[11px] text-default-400">—</span>;
  }
  // Chips sólo si el deploy más reciente NO es un simple `deploy` — es la
  // señal de que pasó algo distinto de una promoción estándar (migrate
  // stand-alone o restart) y hay que explicarlo. `recreate === undefined`
  // en filas viejas pre-sprint-128 → no chip (no confundir "sin datos" con
  // "no aplica").
  const showRecreateChip =
    lastDeploy?.recreate != null && lastDeploy.recreate !== "deploy";
  const showMigrationsChip = lastDeploy?.migrations?.ran === true;
  return (
    <div className="min-w-0 space-y-0.5">
      <DeployActionButton
        action={deployAction}
        version={version}
        canPromoteProd={canPromoteProd}
        emphasize={isDeployCandidate}
        onRequestDeploy={onRequestDeploy}
      />
      {(showRecreateChip || showMigrationsChip) && (
        <div className="flex flex-wrap gap-0.5">
          {showRecreateChip && lastDeploy?.recreate && (
            <RecreateChip kind={lastDeploy.recreate} />
          )}
          {showMigrationsChip && lastDeploy?.migrations && (
            <MigrationsChip
              ran={lastDeploy.migrations.ran}
              ok={lastDeploy.migrations.ok}
              applied={lastDeploy.migrations.applied_apps}
            />
          )}
        </div>
      )}
    </div>
  );
}

function recreateColor(k: RecreateKind): "primary" | "warning" | "secondary" {
  if (k === "migrate") return "warning";
  if (k === "restart") return "secondary";
  return "primary";
}

function RecreateChip({ kind }: { kind: RecreateKind }) {
  return (
    <Chip
      size="sm"
      variant="flat"
      color={recreateColor(kind)}
      className="text-[10px] h-4 px-1"
    >
      {kind}
    </Chip>
  );
}

function MigrationsChip({
  ran,
  ok,
  applied,
}: {
  ran: boolean;
  ok: boolean;
  applied: string[];
}) {
  if (!ran) return null;
  const title = applied.length > 0 ? applied.join(", ") : "sin apps aplicadas";
  return (
    <Chip
      size="sm"
      variant="flat"
      color={ok ? "success" : "danger"}
      className="text-[10px] h-4 px-1"
      title={title}
    >
      migr: {applied.length}
    </Chip>
  );
}

function BuildButton({
  target,
  canBuildPush,
  isRetry,
  emphasize = false,
  onRequestBuild,
}: {
  target: MatrixCommitTarget;
  canBuildPush: boolean;
  isRetry: boolean;
  /** Candidato natural: el commit que corre en el sandbox sin imagen. */
  emphasize?: boolean;
  onRequestBuild: (target: MatrixCommitTarget) => void;
}) {
  const short = target.sha.slice(0, 7);
  const label = isRetry ? "Reintentar" : "Construir";
  const footer = !canBuildPush
    ? "Requiere capability build_push_be sobre este service"
    : emphasize
      ? "Es el commit que corre en el sandbox — construí su imagen para poder deployarla a Producción"
      : `Abre el confirm ya cargado con ${short}`;
  return (
    // Icon-only (post-#2436-follow): a 10% de ancho la col Producción se
    // subdivide en Registry+VPS, cada una ~5%. El verbo queda en el tooltip
    // + `aria-label`; el ícono 🔨 con color primary lleva la lectura visual.
    <AppTooltip
      variant="dense"
      title={isRetry ? "Reintentar el build" : "Construir este commit"}
      footer={footer}
      placement="top"
    >
      <span className="inline-flex flex-shrink-0">
        <Button
          isIconOnly
          size="sm"
          variant={emphasize ? "solid" : isRetry ? "flat" : "light"}
          color="primary"
          className="h-6 w-6 min-w-6"
          isDisabled={!canBuildPush}
          aria-label={`${label} ${short}`}
          onPress={() => onRequestBuild(target)}
        >
          <Hammer size={12} />
        </Button>
      </span>
    </AppTooltip>
  );
}

function DeployDetailRow({
  serviceSlug,
  deploy,
}: {
  serviceSlug: string;
  deploy: BeDeployRequest;
}) {
  return (
    <div className="rounded border border-default-200 bg-content1 p-1.5 space-y-1">
      <div className="flex items-center gap-1.5 flex-wrap">
        <code className="text-[11px] text-default-500">#{deploy.id}</code>
        <Chip
          size="sm"
          variant="flat"
          color={DEPLOY_STATUS_COLOR[deploy.status]}
        >
          {deploy.status}
        </Chip>
        {deploy.recreate && deploy.recreate !== "deploy" && (
          <RecreateChip kind={deploy.recreate} />
        )}
        {deploy.migrations?.ran && (
          <MigrationsChip
            ran={deploy.migrations.ran}
            ok={deploy.migrations.ok}
            applied={deploy.migrations.applied_apps}
          />
        )}
        <ConfirmationChip lastEventId={deploy.last_event_id} />
      </div>
      {/* El detalle del deploy estaba escondido detrás de un icono con
          tooltip: el texto quedaba a un hover de distancia, sin poder
          copiarse y recortado por el ancho del tooltip. Es el mensaje que
          explica por qué falló un deploy — va inline y completo. */}
      {deploy.detail && <ErrorDetailBlock text={deploy.detail} /> }
      <p className="text-[10px] text-default-500">
        {deploy.requested_by.name}
        {" · "}
        <AppTooltip
          variant="action"
          title={formatDateTime(deploy.created_at)}
          placement="top"
        >
          <span className="cursor-help">
            {formatRelative(deploy.created_at)}
          </span>
        </AppTooltip>
      </p>
      <DeploySteps
        serviceSlug={serviceSlug}
        remoteDeployId={deploy.remote_deploy_id}
      />
    </div>
  );
}

/** Steps del compose remoto. Fetch on-demand con la misma key que usaba el
 *  ex-`BeUnifiedProdColumn` — dedup automático si algo más los pide. */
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
      <p className="text-[10px] text-default-500 italic">
        Sin remote_deploy_id — el pedido nunca llegó al mount-server.
      </p>
    );
  }
  if (detailQuery.isLoading) {
    return (
      <div className="flex items-center gap-1.5 text-default-500">
        <Spinner size="sm" />
        <span className="text-[10px]">Consultando steps…</span>
      </div>
    );
  }
  if (detailQuery.error) {
    return <ApiErrorMessage error={detailQuery.error} />;
  }
  const steps = detailQuery.data?.steps ?? [];
  if (steps.length === 0) {
    return (
      <p className="text-[10px] text-default-500 italic">
        Sin steps registrados.
      </p>
    );
  }
  return (
    <ol className="space-y-0.5">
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
    <li className="flex items-center justify-between gap-2">
      <code className="text-[10px] font-mono text-default-600 truncate">
        {step.name}
      </code>
      <Chip size="sm" variant="flat" color={color}>
        {step.status}
        {step.exit_code != null && ` (${step.exit_code})`}
      </Chip>
    </li>
  );
}
