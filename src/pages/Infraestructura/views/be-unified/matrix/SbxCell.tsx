import { Chip } from "@heroui/chip";
import { Server } from "lucide-react";
import type {
  BuildComponentResult,
  BuildRequest,
} from "../../../../../api/types";
import { AppTooltip } from "../../../../../components/ChartTooltipCard";
import { ErrorDetailBlock } from "../../../../../components/ErrorDetailBlock";
import { looksLikeSha } from "../../../../../lib/shaMatch";
import { BuildStatusChip } from "../../../../Sandbox/components/builds/BuildStatusChip";
import { formatDateTime } from "../../../../Plans/utils/formatDateTime";
import { formatRelative } from "../../../../Sandbox/utils/formatRelative";
import type {
  MatrixCommitTarget,
  MatrixRow,
} from "../../../types/beCommitMatrix";
import { MountCommitButton } from "./MountCommitButton";

/** La variante `detail` (fila expandida) **no** lleva acciones: la fila que
 *  está justo arriba ya las tiene. Por eso es una union discriminada y no
 *  props opcionales — así el detalle ni siquiera puede recibir handlers. */
export type SbxCellProps =
  | {
      variant: "detail";
      row: MatrixRow;
    }
  | {
      variant?: "cell";
      row: MatrixRow;
      serviceSlug: string;
      /** Commit de la fila con su contexto de grupo. Null en tail rows sin
       *  SHA — ahí no se puede montar nada. */
      target: MatrixCommitTarget | null;
    };

/** Columna 2 de una fila de la matriz — la acción de sandbox del commit.
 *
 *  La col 2 es la columna del sandbox, así que correr un commit en él vive
 *  acá (**Probar**). Construir y deployar viven ambos en la col 3
 *  (Producción) — son las dos formas de llevar algo a prod.
 *
 *  **La celda colapsada es el chip `Corriendo` + el botón** (pedido del user).
 *  Tenía un ladder de estado a la izquierda (`version` de la imagen, chip de
 *  status + cronómetro, chip danger del fallido) y se retiró entero: era el
 *  tercer lugar que contaba lo mismo. Dónde quedó cada cosa:
 *  | dato                    | dónde vive ahora                          |
 *  |-------------------------|-------------------------------------------|
 *  | `version` + components  | fila expandida (`variant="detail"`)       |
 *  | build en vuelo + timer  | banner del Sandbox (una vez por backend)  |
 *  | build fallido           | tint rojo de la fila (`MatrixCommitRow`)  |
 *  | imágenes en el registry | badge del sub-label `Registry` (col 3)    |
 *  | qué rama está aplicada  | riel + nombre del header de grupo         | */
export function SbxCell(props: SbxCellProps) {
  const { sbx } = props.row;

  if (props.variant === "detail") {
    return (
      <div className="space-y-1.5">
        {sbx.builds.length === 0 ? (
          <p className="text-[11px] text-default-500 italic">
            Este commit nunca se buildeó.
          </p>
        ) : (
          <ul className="space-y-1">
            {sbx.builds.map((b) => (
              <li key={b.id}>
                <BuildDetailRow build={b} />
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  const { row, serviceSlug, target } = props;

  return (
    // La celda colapsada es el chip `Corriendo` + la acción (pedido del user).
    // Dejó de mostrar el `version` de la imagen y el estado del build; ninguno
    // se perdió, sólo dejaron de repetirse por fila:
    //  · `version` y desglose de components → fila expandida (`variant`
    //    `detail`, acá abajo).
    //  · build en vuelo + cronómetro → banner del Sandbox, que lo muestra una
    //    vez para todo el backend en vez de una por commit.
    //  · build fallido → el tint rojo de la fila entera (`MatrixCommitRow`).
    // `justify-between`: chip a la izquierda, botón flush a la derecha.
    <div className="min-w-0 flex items-start justify-between gap-2">
      {row.sbx.isRunningInSbx ? <RunningChip /> : <span />}
      {target && (
        <MountCommitButton serviceSlug={serviceSlug} target={target} />
      )}
    </div>
  );
}

/** "El sandbox corre ESTE commit". Bajó del header de rama (donde decía cuál
 *  rama está aplicada, no cuál de sus N commits) a la fila que efectivamente
 *  corre, y vive en la col 2 porque es la columna del Sandbox.
 *
 *  Leyenda `Corriendo` a secas: la columna ya se llama Sandbox — el
 *  `Corriendo en Sandbox` que traía del header repetía el destino en cada
 *  fila. La señal a nivel rama no se perdió: el riel izquierdo del header, el
 *  nombre en `secondary-700` y el ícono siguen marcando la rama aplicada. */
function RunningChip() {
  return (
    <AppTooltip
      variant="action"
      title="El sandbox está corriendo este commit ahora mismo"
      placement="top"
    >
      <Chip
        size="sm"
        variant="flat"
        color="secondary"
        className="cursor-help flex-shrink-0"
        startContent={<Server size={11} className="ml-1" />}
      >
        Corriendo
      </Chip>
    </AppTooltip>
  );
}

function BuildDetailRow({ build }: { build: BuildRequest }) {
  const components = build.result?.components ?? [];
  return (
    <div className="rounded border border-default-200 bg-content1 p-1.5 space-y-1">
      <div className="flex items-center gap-1.5 flex-wrap">
        <code className="text-[11px] text-default-500">#{build.id}</code>
        <BuildStatusChip status={build.status} />
        {build.result?.version && (
          <code className="text-[11px] font-mono text-default-700">
            {build.result.version}
          </code>
        )}
      </div>
      <p className="text-[10px] text-default-500">
        ref{" "}
        <code className="font-mono" title={build.git_ref}>
          {refLabel(build.git_ref)}
        </code>
        {" · "}
        {build.requested_by?.name ?? "sin dev"}
        {" · "}
        <AppTooltip
          variant="action"
          title={formatDateTime(build.created_at)}
          placement="top"
        >
          <span className="cursor-help">
            {formatRelative(build.created_at)}
          </span>
        </AppTooltip>
        {build.picked_at && build.finished_at && (
          <> · duró {durationLabel(build.picked_at, build.finished_at)}</>
        )}
      </p>
      {build.detail && <ErrorDetailBlock text={build.detail} />}
      {components.length > 0 && (
        <ul className="space-y-0.5">
          {components.map((c) => (
            <li key={c.service}>
              <BuildComponentRow component={c} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** `git_ref` puede ser un SHA de 40 o una rama/tag. Cuando es SHA se muestra
 *  corto: el completo ya lo da la columna 1 del mismo detalle, y a 40 chars
 *  esta línea de meta se partía en tres renglones apenas se angostaba la
 *  columna. El valor íntegro queda en el `title`. */
function refLabel(ref: string): string {
  return looksLikeSha(ref) ? ref.slice(0, 7) : ref;
}

const COMPONENT_STATUS_COLOR: Record<
  BuildComponentResult["status"],
  "success" | "danger" | "default"
> = {
  pushed: "success",
  failed: "danger",
  skipped: "default",
};

/** Un componente del build (`gunicorn`, `daphne`, `celery_worker`, … — sale
 *  del `docker-compose.build.yml` del repo).
 *
 *  Antes sólo se renderizaban los que traían `error`, así que un build exitoso
 *  no decía **qué** había pusheado: la celda quedaba en dos renglones contra
 *  los cinco de la columna Deploy de al lado, que sí lista sus steps. Son la
 *  misma clase de dato — el desglose de la operación — y se muestran igual
 *  (`StepRow` de `ProdCell`). El tag completo (host del registry + imagen +
 *  version) va en el `title`: el nombre del componente es lo que se lee. */
function BuildComponentRow({ component }: { component: BuildComponentResult }) {
  return (
    <div className="space-y-0.5">
      <div className="flex items-center justify-between gap-2">
        <code
          className="text-[10px] font-mono text-default-600 truncate"
          title={component.tag ?? component.service}
        >
          {component.service}
        </code>
        <Chip
          size="sm"
          variant="flat"
          color={COMPONENT_STATUS_COLOR[component.status]}
        >
          {component.status}
        </Chip>
      </div>
      {component.error && <ErrorDetailBlock text={component.error} />}
    </div>
  );
}

/** `mm:ss` cuando es corto, `Xm` cuando pasa del minuto. No hay logs de
 *  build en el BE, así que la duración es la única señal de "cuánto tardó". */
function durationLabel(from: string, to: string): string {
  const ms = new Date(to).getTime() - new Date(from).getTime();
  if (!Number.isFinite(ms) || ms < 0) return "—";
  const sec = Math.round(ms / 1000);
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  const rem = sec % 60;
  return rem === 0 ? `${min}m` : `${min}m ${rem}s`;
}
