import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Info, Rocket } from "lucide-react";
import { useEffect, useState } from "react";
import type {
  ProdStatusItem,
  Promotion,
  RegistryImage,
  RemoteMount,
} from "../../../../api/types";
import { AppTooltip } from "../../../../components/ChartTooltipCard";
import { TableColumnsMenu } from "../../../../components/TableColumnsMenu";
import { useWorkspace } from "../../../../contexts/WorkspaceContext";
import {
  getStoredVisibility,
  setStoredVisibility,
  type TableColumnSpec,
  type TableColumnVisibility,
} from "../../../../lib/tableColumns";
import {
  ConfirmationChip,
  StatusChip,
} from "../../../Deployments/components/ProdFpTable";
import { formatDateTime } from "../../../Plans/utils/formatDateTime";
import { formatRelative } from "../../../Sandbox/utils/formatRelative";

interface Props {
  item: ProdStatusItem;
  images: RegistryImage[];
  remoteReachable: boolean;
  onPromote: (input: {
    fpSlug: string;
    imageRepo: string;
    currentTag: string | null;
    targetTag: string;
  }) => void;
  /** Click en una imagen o promoción abre el drawer del padre con la ficha
   *  extendida. La `drawerKey` es una string tag-eada:
   *   - `img:<tag>`  → detalle de una imagen del registry
   *   - `promo:<id>` → detalle de una promoción histórica */
  onOpenDrawer: (drawerKey: string) => void;
}

/** Col 2 (2/3) del layout Prod/FE. Reemplaza a `ProdDetailsModal` (que era
 *  read-only) — acá las acciones de promover/rollback se disparan inline
 *  desde las filas. 3 secciones: estado remoto, imágenes del registry,
 *  historial de promociones. Header sticky con quick actions.
 *
 *  Peculiaridad #11: `<thead>` sticky en ambas tablas (patrón canónico
 *  `sticky top-0 z-10 bg-default-100`). */
export function ProdFeDetailPanel({
  item,
  images,
  remoteReachable,
  onPromote,
  onOpenDrawer,
}: Props) {
  const { has } = useWorkspace();
  const canPromote = has("promote_prod", {
    type: "frontend_project",
    id: item.fp_slug,
  });
  const canAct = canPromote && remoteReachable && !!item.remote?.image_repo;
  const currentTag = item.remote?.current_tag ?? null;
  const imageRepo = item.remote?.image_repo ?? null;

  const handlePromoteTo = (targetTag: string) => {
    if (!imageRepo) return;
    onPromote({
      fpSlug: item.fp_slug,
      imageRepo,
      currentTag,
      targetTag,
    });
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      <header className="flex items-start justify-between gap-3 p-4 border-b border-divider flex-shrink-0">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-foreground truncate">
            {item.fp_slug}
          </h2>
          {item.remote?.domain && (
            <p className="text-xs text-default-500 truncate mt-0.5">
              {item.remote.domain} · puerto {item.remote.host_port}
            </p>
          )}
        </div>
        {item.remote && <StatusChip remote={item.remote} />}
      </header>

      <div className="flex-1 overflow-auto p-4 space-y-6">
        <RemoteStateSection remote={item.remote} />

        {item.remote?.last_mount && (
          <LastMountSection mount={item.remote.last_mount} />
        )}

        <AvailableImagesSection
          images={images}
          currentTag={currentTag}
          canPromote={canAct}
          onPromote={handlePromoteTo}
          onOpenDrawer={(tag) => onOpenDrawer(`img:${tag}`)}
        />

        <HistorySection
          history={item.promotions.history}
          currentTag={currentTag}
          canRollback={canAct}
          onRollback={handlePromoteTo}
          onOpenDrawer={(promotionId) => onOpenDrawer(`promo:${promotionId}`)}
        />
      </div>
    </div>
  );
}

// ---- Sub-secciones -------------------------------------------------

function RemoteStateSection({ remote }: { remote: ProdStatusItem["remote"] }) {
  if (!remote) {
    return (
      <section>
        <SectionHeading>Estado remoto</SectionHeading>
        <div className="rounded-md border border-warning-200 bg-warning-50 p-3 text-xs text-warning-800">
          El host de producción no respondió — sin datos en vivo del container.
        </div>
      </section>
    );
  }
  return (
    <section>
      <SectionHeading>Tag corriendo ahora</SectionHeading>
      <div className="border border-default-200 rounded-md p-3 grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-2 text-xs">
        <Field label="Tag">
          <Chip size="sm" color="primary" variant="flat" className="font-mono">
            {remote.current_tag}
          </Chip>
        </Field>
        <Field label="Container">
          <code className="text-default-700">{remote.container_name}</code>
        </Field>
        <Field label="Image ref" className="md:col-span-2">
          <code className="text-default-700 break-all">
            {remote.current_image}
          </code>
        </Field>
        <Field label="Started at">
          <TimestampWithTooltip iso={remote.started_at} />
        </Field>
        <Field label="Health">
          <span className="text-default-700">{remote.health ?? "—"}</span>
        </Field>
      </div>
    </section>
  );
}

function LastMountSection({ mount }: { mount: RemoteMount }) {
  const statusColor: "success" | "danger" | "primary" | "default" =
    mount.status === "success"
      ? "success"
      : mount.status === "failed"
        ? "danger"
        : mount.status === "running"
          ? "primary"
          : "default";
  return (
    <section>
      <SectionHeading>Último mount</SectionHeading>
      <div className="border border-default-200 rounded-md p-3 grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-2 text-xs">
        <Field label="Status">
          <Chip size="sm" color={statusColor} variant="flat">
            {mount.status}
          </Chip>
        </Field>
        <Field label="Requested by">
          <code className="text-default-700">{mount.requested_by}</code>
        </Field>
        <Field label="Finished at">
          <TimestampWithTooltip iso={mount.finished_at} />
        </Field>
        <Field label="Source IP">
          <code className="text-default-700">{mount.source_ip}</code>
        </Field>
        {mount.error_message && (
          <Field label="Error" className="md:col-span-2">
            <span className="text-danger-700">{mount.error_message}</span>
          </Field>
        )}
      </div>
    </section>
  );
}

type AvailableImagesColumnKey =
  | "tag"
  | "pushedBy"
  | "when"
  | "digest"
  | "actions";

const AVAILABLE_IMAGES_COLUMNS: ReadonlyArray<
  TableColumnSpec<AvailableImagesColumnKey>
> = [
  { key: "tag", label: "Tag", alwaysVisible: true },
  { key: "pushedBy", label: "Pusheado por" },
  { key: "when", label: "Cuándo" },
  { key: "digest", label: "Digest" },
  { key: "actions", label: "Acciones", alwaysVisible: true },
];

const AVAILABLE_IMAGES_TABLE_ID = "infra-fe-prod-available-images";

function AvailableImagesSection({
  images,
  currentTag,
  canPromote,
  onPromote,
  onOpenDrawer,
}: {
  images: RegistryImage[];
  currentTag: string | null;
  canPromote: boolean;
  onPromote: (tag: string) => void;
  onOpenDrawer: (tag: string) => void;
}) {
  const [cols, setCols] = useColumnVisibility(
    AVAILABLE_IMAGES_TABLE_ID,
    AVAILABLE_IMAGES_COLUMNS,
  );

  return (
    <section>
      <div className="flex items-center justify-between gap-2 mb-2">
        <h3 className="text-xs font-semibold text-default-700 uppercase tracking-wide">
          Imágenes disponibles ({images.length})
        </h3>
        <TableColumnsMenu
          columns={AVAILABLE_IMAGES_COLUMNS}
          value={cols}
          onChange={setCols}
        />
      </div>
      {images.length === 0 ? (
        <p className="text-xs text-default-500">
          Sin imágenes en el registry.
        </p>
      ) : (
        <div className="border border-default-200 rounded-md overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-default-700 uppercase tracking-wide">
                {cols.tag && <ThSticky>Tag</ThSticky>}
                {cols.pushedBy && <ThSticky>Pusheado por</ThSticky>}
                {cols.when && <ThSticky>Cuándo</ThSticky>}
                {cols.digest && <ThSticky>Digest</ThSticky>}
                {cols.actions && <ThSticky align="right">Acciones</ThSticky>}
              </tr>
            </thead>
            <tbody>
              {images.map((img) => {
                const isCurrent = img.tag === currentTag;
                return (
                  <tr
                    key={img.tag}
                    className={[
                      "relative border-t border-default-200 cursor-pointer",
                      isCurrent
                        ? "bg-primary-50/60 hover:bg-primary-100/60"
                        : "hover:bg-default-50",
                    ].join(" ")}
                    onClick={() => onOpenDrawer(img.tag)}
                  >
                    {cols.tag && (
                      <td className="px-3 py-2 align-middle whitespace-nowrap">
                        {isCurrent && (
                          <span className="absolute top-0.5 left-1 z-10">
                            <AppTooltip
                              variant="action"
                              title="Corre en Producción (tag actual)"
                              placement="right"
                            >
                              <span className="inline-flex items-center justify-center rounded-full bg-primary-100 text-primary-700 w-4 h-4 cursor-help">
                                <Rocket size={10} />
                              </span>
                            </AppTooltip>
                          </span>
                        )}
                        <div className="flex items-center gap-1.5">
                          <code className="font-mono text-default-700">
                            {img.tag}
                          </code>
                          {!img.tracked && (
                            <AppTooltip
                              variant="action"
                              title="Imagen pre-atribución (sin datos de pusher)"
                            >
                              <Info
                                size={12}
                                className="text-default-400"
                                aria-label="pre-atribución"
                              />
                            </AppTooltip>
                          )}
                        </div>
                      </td>
                    )}
                    {cols.pushedBy && (
                      <td className="px-3 py-2 align-middle whitespace-nowrap">
                        <span className="text-default-700">
                          {img.pushed_by?.name ?? "—"}
                        </span>
                      </td>
                    )}
                    {cols.when && (
                      <td className="px-3 py-2 align-middle whitespace-nowrap">
                        <TimestampWithTooltip iso={img.pushed_at} />
                      </td>
                    )}
                    {cols.digest && (
                      <td className="px-3 py-2 align-middle whitespace-nowrap">
                        <code className="text-default-500 text-[11px]">
                          {img.digest ? img.digest.slice(7, 19) : "—"}
                        </code>
                      </td>
                    )}
                    {cols.actions && (
                      <td
                        className="px-3 py-2 align-middle text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {isCurrent ? (
                          <span className="text-default-400">—</span>
                        ) : (
                          <AppTooltip
                            variant="dense"
                            title="Promover"
                            footer={
                              canPromote
                                ? "Apunta el tag corriendo a esta version"
                                : "Requiere capability promote_prod sobre este frontend_project (y remote alcanzable)"
                            }
                          >
                            <span className="inline-flex">
                              <Button
                                size="sm"
                                variant="light"
                                color="primary"
                                isDisabled={!canPromote}
                                onPress={() => onPromote(img.tag)}
                              >
                                Promover
                              </Button>
                            </span>
                          </AppTooltip>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

type HistoryColumnKey =
  | "tag"
  | "status"
  | "dev"
  | "when"
  | "webhook"
  | "actions";

const HISTORY_COLUMNS: ReadonlyArray<TableColumnSpec<HistoryColumnKey>> = [
  { key: "tag", label: "Tag", alwaysVisible: true },
  { key: "status", label: "Status" },
  { key: "dev", label: "Dev" },
  { key: "when", label: "Cuándo" },
  { key: "webhook", label: "Webhook" },
  { key: "actions", label: "Acción", alwaysVisible: true },
];

const HISTORY_TABLE_ID = "infra-fe-prod-history";

function HistorySection({
  history,
  currentTag,
  canRollback,
  onRollback,
  onOpenDrawer,
}: {
  history: Promotion[];
  currentTag: string | null;
  canRollback: boolean;
  onRollback: (targetTag: string) => void;
  onOpenDrawer: (promotionId: number) => void;
}) {
  const [cols, setCols] = useColumnVisibility(
    HISTORY_TABLE_ID,
    HISTORY_COLUMNS,
  );

  return (
    <section>
      <div className="flex items-center justify-between gap-2 mb-2">
        <h3 className="text-xs font-semibold text-default-700 uppercase tracking-wide">
          Historial de promociones ({history.length})
        </h3>
        <TableColumnsMenu
          columns={HISTORY_COLUMNS}
          value={cols}
          onChange={setCols}
        />
      </div>
      {history.length === 0 ? (
        <p className="text-xs text-default-500">
          Sin promociones registradas.
        </p>
      ) : (
        <div className="border border-default-200 rounded-md overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-default-700 uppercase tracking-wide">
                {cols.tag && <ThSticky>Tag</ThSticky>}
                {cols.status && <ThSticky>Status</ThSticky>}
                {cols.dev && <ThSticky>Dev</ThSticky>}
                {cols.when && <ThSticky>Cuándo</ThSticky>}
                {cols.webhook && <ThSticky>Webhook</ThSticky>}
                {cols.actions && <ThSticky align="right">Acción</ThSticky>}
              </tr>
            </thead>
            <tbody>
              {history.map((p) => {
                const isCurrent = p.tag === currentTag;
                const promoColor: "success" | "danger" | "primary" | "default" =
                  p.status === "success"
                    ? "success"
                    : p.status === "failed" || p.status === "request_failed"
                      ? "danger"
                      : p.status === "requested"
                        ? "primary"
                        : "default";
                return (
                  <tr
                    key={p.id}
                    className={[
                      "relative border-t border-default-200 cursor-pointer",
                      isCurrent
                        ? "bg-primary-50/60 hover:bg-primary-100/60"
                        : "hover:bg-default-50",
                    ].join(" ")}
                    onClick={() => onOpenDrawer(p.id)}
                  >
                    {cols.tag && (
                      <td className="px-3 py-2 align-middle whitespace-nowrap">
                        {isCurrent && (
                          <span className="absolute top-0.5 left-1 z-10">
                            <AppTooltip
                              variant="action"
                              title="Corre en Producción (tag actual)"
                              placement="right"
                            >
                              <span className="inline-flex items-center justify-center rounded-full bg-primary-100 text-primary-700 w-4 h-4 cursor-help">
                                <Rocket size={10} />
                              </span>
                            </AppTooltip>
                          </span>
                        )}
                        <div className="flex items-center gap-1.5">
                          <code className="font-mono text-default-700">
                            {p.tag}
                          </code>
                        </div>
                      </td>
                    )}
                    {cols.status && (
                      <td className="px-3 py-2 align-middle whitespace-nowrap">
                        <Chip size="sm" color={promoColor} variant="flat">
                          {p.status}
                        </Chip>
                      </td>
                    )}
                    {cols.dev && (
                      <td className="px-3 py-2 align-middle whitespace-nowrap">
                        <span className="text-default-700">
                          {p.requested_by.name}
                        </span>
                      </td>
                    )}
                    {cols.when && (
                      <td className="px-3 py-2 align-middle whitespace-nowrap">
                        <TimestampWithTooltip iso={p.created_at} />
                      </td>
                    )}
                    {cols.webhook && (
                      <td className="px-3 py-2 align-middle whitespace-nowrap">
                        <ConfirmationChip lastEventId={p.last_event_id} />
                      </td>
                    )}
                    {cols.actions && (
                      <td
                        className="px-3 py-2 align-middle text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {isCurrent ? (
                          <span className="text-default-400">—</span>
                        ) : (
                          <AppTooltip
                            variant="dense"
                            title={`Volver a ${p.tag}`}
                            footer={
                              canRollback
                                ? "Vuelve a apuntar el tag corriendo a esta version"
                                : "Requiere capability promote_prod sobre este frontend_project (y remote alcanzable)"
                            }
                          >
                            <span className="inline-flex">
                              <Button
                                size="sm"
                                variant="light"
                                color="primary"
                                isDisabled={!canRollback}
                                onPress={() => onRollback(p.tag)}
                              >
                                volver a {p.tag}
                              </Button>
                            </span>
                          </AppTooltip>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

// ---- Helpers de presentación --------------------------------------

function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-xs font-semibold text-default-700 uppercase tracking-wide mb-2">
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
        "sticky top-0 z-10 bg-default-100 px-3 py-2 font-semibold whitespace-nowrap",
        align === "right" ? "text-right" : "text-left",
      ].join(" ")}
    >
      {children}
    </th>
  );
}

/** Hook local: state + persistencia localStorage de visibilidad de columnas
 *  para las tablas de este panel. Sigue la peculiaridad de MEMORY del user
 *  (aplicar `TableColumnsMenu` con TABLE_ID único por tabla). */
function useColumnVisibility<K extends string>(
  tableId: string,
  columns: ReadonlyArray<TableColumnSpec<K>>,
) {
  const [visibility, setVisibility] = useState<TableColumnVisibility<K>>(() =>
    getStoredVisibility(tableId, columns),
  );
  useEffect(() => {
    setVisibility(getStoredVisibility(tableId, columns));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tableId]);
  const handleChange = (next: TableColumnVisibility<K>) => {
    setVisibility(next);
    setStoredVisibility(tableId, next);
  };
  return [visibility, handleChange] as const;
}

function Field({
  label,
  children,
  className = "",
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-col gap-0.5 ${className}`}>
      <span className="text-[10px] uppercase tracking-wide text-default-500">
        {label}
      </span>
      <div>{children}</div>
    </div>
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
