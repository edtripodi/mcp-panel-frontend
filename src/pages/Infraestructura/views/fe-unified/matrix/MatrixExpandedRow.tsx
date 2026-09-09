import { Chip } from "@heroui/chip";
import { Container, History, Rocket, Server } from "lucide-react";
import type { Promotion } from "../../../../../api/types";
import { AppTooltip } from "../../../../../components/ChartTooltipCard";
import { ConfirmationChip } from "../../../../Deployments/components/ProdFpTable";
import { formatDateTime } from "../../../../Plans/utils/formatDateTime";
import { formatRelative } from "../../../../Sandbox/utils/formatRelative";
import type { FeImageRow } from "../../../types/feImageMatrix";
import {
  FE_MATRIX_COLS,
  FE_MATRIX_COL_DIVIDER_CLASS,
  FE_MATRIX_GRID_TEMPLATE,
} from "./feMatrixCols";

export interface MatrixExpandedRowProps {
  row: FeImageRow;
  /** Promociones del FP filtradas por `repo === row.repo && tag === row.tag`
   *  — se cierra en el orquestador (`FeImageMatrix`) para no re-recorrer el
   *  historial completo por cada fila expandida. */
  promotionsForTag: readonly Promotion[];
  /** Abrir el drawer del FP con el historial completo de promociones (útil
   *  cuando el user quiere ver promociones de OTROS tags). */
  onOpenHistoryDrawer: () => void;
}

/** Detalle de la fila expandida FE — colSpan=3 con 3 bloques que espejan
 *  las columnas (imagen / sbx / prod), igual que el BE (`MatrixExpandedRow`).
 *
 *  Bloque 1 (imagen): metadata full — digest completo, size, media_type,
 *    image_ref, tracked, pusher full.
 *  Bloque 2 (sbx): último pedido de mount que apunta a este tag (si existe).
 *  Bloque 3 (prod): tabla compacta de promociones de este tag + link al
 *    historial completo. */
export function MatrixExpandedRow({
  row,
  promotionsForTag,
  onOpenHistoryDrawer,
}: MatrixExpandedRowProps) {
  const { image, sbx } = row;

  return (
    <tr className="border-t border-default-200 bg-default-50/60">
      <td colSpan={FE_MATRIX_COLS.length} className="py-3">
        <div
          className="grid grid-cols-1 xl:grid-cols-[var(--fe-matrix-cols)]"
          style={{
            ["--fe-matrix-cols" as string]: FE_MATRIX_GRID_TEMPLATE,
          }}
        >
          <section
            aria-label="Detalle de la imagen"
            className={`min-w-0 space-y-1.5 px-3 ${FE_MATRIX_COL_DIVIDER_CLASS}`}
          >
            <BlockHeading icon={<Container size={11} />}>imagen</BlockHeading>
            <dl className="grid grid-cols-[max-content_1fr] gap-x-3 gap-y-1 text-[11px]">
              <DrawerTerm>Digest</DrawerTerm>
              <DrawerDesc mono breakAll>
                {image.digest ?? "—"}
              </DrawerDesc>
              <DrawerTerm>Size</DrawerTerm>
              <DrawerDesc>{formatBytes(image.size_bytes)}</DrawerDesc>
              <DrawerTerm>Media type</DrawerTerm>
              <DrawerDesc mono>{image.media_type}</DrawerDesc>
              <DrawerTerm>Image ref</DrawerTerm>
              <DrawerDesc mono breakAll>
                {row.repo}:{row.tag}
              </DrawerDesc>
              <DrawerTerm>Pusheado por</DrawerTerm>
              <DrawerDesc>
                {image.pushed_by
                  ? image.pushed_by.username
                    ? `@${image.pushed_by.username} (${image.pushed_by.email})`
                    : `${image.pushed_by.name} (${image.pushed_by.email})`
                  : "—"}
              </DrawerDesc>
              <DrawerTerm>Pusheado en</DrawerTerm>
              <DrawerDesc>
                {image.pushed_at ? formatDateTime(image.pushed_at) : "—"}
              </DrawerDesc>
              <DrawerTerm>Tracked</DrawerTerm>
              <DrawerDesc>
                {image.tracked ? "sí" : "no (pre-atribución)"}
              </DrawerDesc>
            </dl>
          </section>

          <section
            aria-label="Detalle del sandbox"
            className={`min-w-0 space-y-1.5 px-3 ${FE_MATRIX_COL_DIVIDER_CLASS}`}
          >
            <BlockHeading icon={<Server size={11} />}>sandbox</BlockHeading>
            {sbx.isMounted ? (
              <p className="text-[11px] text-secondary-700">
                Esta imagen corre AHORA en el contenedor del sandbox.
              </p>
            ) : sbx.activeRequest ? (
              <div className="rounded-md border border-warning-200 bg-warning-50 p-2 text-[11px] text-warning-800">
                Pedido de mount{" "}
                <Chip size="sm" color="warning" variant="flat">
                  {sbx.activeRequest.status}
                </Chip>{" "}
                — #{sbx.activeRequest.id} por{" "}
                {sbx.activeRequest.requested_by.name} ·{" "}
                {formatRelative(sbx.activeRequest.created_at)}
              </div>
            ) : (
              <p className="text-[11px] text-default-500 italic">
                No hay pedidos de mount en vuelo apuntando a esta imagen.
              </p>
            )}
          </section>

          <section
            aria-label="Detalle de producción"
            className={`min-w-0 space-y-1.5 px-3 ${FE_MATRIX_COL_DIVIDER_CLASS}`}
          >
            <BlockHeading icon={<Rocket size={11} />}>producción</BlockHeading>
            {promotionsForTag.length === 0 ? (
              <p className="text-[11px] text-default-500 italic">
                Este tag aún no fue promovido a producción.
              </p>
            ) : (
              <ul className="space-y-1">
                {promotionsForTag.map((p) => (
                  <li key={p.id}>
                    <PromotionCompactRow promotion={p} />
                  </li>
                ))}
              </ul>
            )}
            <button
              type="button"
              className="mt-1 inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
              onClick={onOpenHistoryDrawer}
            >
              <History size={11} />
              Ver historial completo del FP
            </button>
          </section>
        </div>
      </td>
    </tr>
  );
}

function PromotionCompactRow({ promotion }: { promotion: Promotion }) {
  const color: "success" | "danger" | "primary" | "default" =
    promotion.status === "success"
      ? "success"
      : promotion.status === "failed" || promotion.status === "request_failed"
        ? "danger"
        : promotion.status === "requested"
          ? "primary"
          : "default";
  return (
    <div className="rounded border border-default-200 bg-content1 p-1.5 flex items-center gap-1.5 flex-wrap text-[11px]">
      <code className="text-default-500">#{promotion.id}</code>
      <Chip size="sm" color={color} variant="flat">
        {promotion.status}
      </Chip>
      <ConfirmationChip lastEventId={promotion.last_event_id} />
      <span className="text-default-500">·</span>
      <span className="text-default-700">{promotion.requested_by.name}</span>
      <span className="text-default-400">·</span>
      <AppTooltip
        variant="action"
        title={formatDateTime(promotion.created_at)}
        placement="top"
      >
        <span className="text-default-500 cursor-help">
          {formatRelative(promotion.created_at)}
        </span>
      </AppTooltip>
      {promotion.detail && (
        <p className="w-full text-[10px] text-danger-700 mt-1">
          {promotion.detail}
        </p>
      )}
    </div>
  );
}

function BlockHeading({
  icon,
  children,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <h4 className="flex items-center gap-1 text-[10px] font-semibold text-default-500 uppercase tracking-wide">
      {icon}
      {children}
    </h4>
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
