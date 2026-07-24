import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Info } from "lucide-react";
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
import { ConfirmationChip } from "../../../Deployments/components/ProdFpTable";
import { RowStatusBadges } from "../../components/RowStatusBadge";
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
 *  historial de promociones.
 *
 *  Sin header propio: el banner Producción + slug + `StatusChip` vive
 *  arriba en `FeUnifiedDetailPanel` (unificado con el banner Sandbox
 *  para paridad de altura y drift icon en el divisor).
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
      <div className="flex-1 overflow-auto p-4 space-y-6">
        <RemoteSnapshotSection remote={item.remote} />

        <ProdTablesTabsSection
          images={images}
          history={item.promotions.history}
          currentTag={currentTag}
          canAct={canAct}
          onPromote={handlePromoteTo}
          onOpenImageDrawer={(tag) => onOpenDrawer(`img:${tag}`)}
          onOpenPromoDrawer={(id) => onOpenDrawer(`promo:${id}`)}
        />
      </div>
    </div>
  );
}

type ProdTablesTab = "images" | "history";

function ProdTablesTabsSection({
  images,
  history,
  currentTag,
  canAct,
  onPromote,
  onOpenImageDrawer,
  onOpenPromoDrawer,
}: {
  images: RegistryImage[];
  history: Promotion[];
  currentTag: string | null;
  canAct: boolean;
  onPromote: (tag: string) => void;
  onOpenImageDrawer: (tag: string) => void;
  onOpenPromoDrawer: (id: number) => void;
}) {
  const [tab, setTab] = useState<ProdTablesTab>("images");

  return (
    <section>
      <nav
        role="tablist"
        aria-label="Tablas de producción"
        className="flex gap-1 mb-2"
      >
        <SnapshotMiniTab
          active={tab === "images"}
          onClick={() => setTab("images")}
        >
          Imágenes disponibles ({images.length})
        </SnapshotMiniTab>
        <SnapshotMiniTab
          active={tab === "history"}
          onClick={() => setTab("history")}
        >
          Historial de promociones ({history.length})
        </SnapshotMiniTab>
      </nav>
      {tab === "images" ? (
        <AvailableImagesSection
          images={images}
          currentTag={currentTag}
          canPromote={canAct}
          onPromote={onPromote}
          onOpenDrawer={onOpenImageDrawer}
          hideTitle
        />
      ) : (
        <HistorySection
          history={history}
          currentTag={currentTag}
          canRollback={canAct}
          onRollback={onPromote}
          onOpenDrawer={onOpenPromoDrawer}
          hideTitle
        />
      )}
    </section>
  );
}

// ---- Sub-secciones -------------------------------------------------

type RemoteSnapshotTab = "current" | "last-mount";

function RemoteSnapshotSection({
  remote,
}: {
  remote: ProdStatusItem["remote"];
}) {
  const lastMount = remote?.last_mount ?? null;
  const [tab, setTab] = useState<RemoteSnapshotTab>("current");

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

  const activeTab: RemoteSnapshotTab =
    tab === "last-mount" && !lastMount ? "current" : tab;

  return (
    <section>
      <nav
        role="tablist"
        aria-label="Snapshot de producción"
        className="flex gap-1 mb-2"
      >
        <SnapshotMiniTab
          active={activeTab === "current"}
          onClick={() => setTab("current")}
        >
          Tag corriendo ahora
        </SnapshotMiniTab>
        {lastMount && (
          <SnapshotMiniTab
            active={activeTab === "last-mount"}
            onClick={() => setTab("last-mount")}
          >
            Último mount
          </SnapshotMiniTab>
        )}
      </nav>
      {activeTab === "current" ? (
        <CurrentTagPanel remote={remote} />
      ) : (
        lastMount && <LastMountPanel mount={lastMount} />
      )}
    </section>
  );
}

function SnapshotMiniTab({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={[
        "px-2.5 py-1 rounded-md text-[11px] font-semibold uppercase tracking-wide transition-colors",
        active
          ? "bg-success-100 text-success-700"
          : "text-default-500 hover:text-foreground hover:bg-default-100",
      ].join(" ")}
    >
      {children}
    </button>
  );
}

function CurrentTagPanel({
  remote,
}: {
  remote: NonNullable<ProdStatusItem["remote"]>;
}) {
  return (
    <div className="border border-default-200 rounded-md p-3 grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-2 text-xs">
      <Field label="Tag">
        <Chip size="sm" color="success" variant="flat" className="font-mono">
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
  );
}

function LastMountPanel({ mount }: { mount: RemoteMount }) {
  const statusColor: "success" | "danger" | "primary" | "default" =
    mount.status === "success"
      ? "success"
      : mount.status === "failed"
        ? "danger"
        : mount.status === "running"
          ? "primary"
          : "default";
  return (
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
  hideTitle = false,
}: {
  images: RegistryImage[];
  currentTag: string | null;
  canPromote: boolean;
  onPromote: (tag: string) => void;
  onOpenDrawer: (tag: string) => void;
  /** Cuando la sección vive dentro de un tab-panel el título ya lo da
   *  la mini-tab activa; el `<h3>` interno se omite. */
  hideTitle?: boolean;
}) {
  const [cols, setCols] = useColumnVisibility(
    AVAILABLE_IMAGES_TABLE_ID,
    AVAILABLE_IMAGES_COLUMNS,
  );
  const newestTag = newestTagByPushedAt(images);

  return (
    <section>
      <div
        className={`flex items-center gap-2 mb-2 ${
          hideTitle ? "justify-end" : "justify-between"
        }`}
      >
        {!hideTitle && (
          <h3 className="text-xs font-semibold text-default-700 uppercase tracking-wide">
            Imágenes disponibles ({images.length})
          </h3>
        )}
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
        <div className="border border-default-200 rounded-md">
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
                const isNewest = img.tag === newestTag;
                return (
                  <tr
                    key={img.tag}
                    className={[
                      "relative border-t border-default-200 cursor-pointer",
                      isCurrent
                        ? "bg-success-50/60 hover:bg-success-100/60"
                        : isNewest
                          ? "bg-warning-50/60 hover:bg-warning-100/60"
                          : "hover:bg-default-50",
                    ].join(" ")}
                    onClick={() => onOpenDrawer(img.tag)}
                  >
                    {cols.tag && (
                      <td className="px-3 py-2 align-middle whitespace-nowrap">
                        <RowStatusBadges
                          badges={
                            isCurrent
                              ? [
                                  {
                                    icon: "prod",
                                    title: "Corre en Producción (tag actual)",
                                  },
                                ]
                              : []
                          }
                        />
                        <div className="flex items-center gap-1.5">
                          <code
                            className={`font-mono ${
                              isCurrent
                                ? "text-success-700 font-semibold"
                                : "text-default-700"
                            }`}
                          >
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
                          {isNewest && !isCurrent && (
                            <AppTooltip
                              variant="action"
                              title="Imagen más reciente del registry — todavía no está en Producción"
                            >
                              <Chip
                                size="sm"
                                color="warning"
                                variant="flat"
                                className="cursor-help"
                              >
                                más nueva
                              </Chip>
                            </AppTooltip>
                          )}
                        </div>
                      </td>
                    )}
                    {cols.pushedBy && (
                      <td className="px-3 py-2 align-middle whitespace-nowrap">
                        <span className="text-default-700">
                          {img.pushed_by
                            ? img.pushed_by.username
                              ? `@${img.pushed_by.username}`
                              : img.pushed_by.name
                            : "—"}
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
                        <code
                          className={`text-[11px] ${
                            isCurrent
                              ? "text-success-700 font-semibold"
                              : "text-default-500"
                          }`}
                        >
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
                                color="success"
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
  hideTitle = false,
}: {
  history: Promotion[];
  currentTag: string | null;
  canRollback: boolean;
  onRollback: (targetTag: string) => void;
  onOpenDrawer: (promotionId: number) => void;
  /** Ídem `AvailableImagesSection.hideTitle`. */
  hideTitle?: boolean;
}) {
  const [cols, setCols] = useColumnVisibility(
    HISTORY_TABLE_ID,
    HISTORY_COLUMNS,
  );

  return (
    <section>
      <div
        className={`flex items-center gap-2 mb-2 ${
          hideTitle ? "justify-end" : "justify-between"
        }`}
      >
        {!hideTitle && (
          <h3 className="text-xs font-semibold text-default-700 uppercase tracking-wide">
            Historial de promociones ({history.length})
          </h3>
        )}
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
        <div className="border border-default-200 rounded-md">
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
                        ? "bg-success-50/60 hover:bg-success-100/60"
                        : "hover:bg-default-50",
                    ].join(" ")}
                    onClick={() => onOpenDrawer(p.id)}
                  >
                    {cols.tag && (
                      <td className="px-3 py-2 align-middle whitespace-nowrap">
                        <RowStatusBadges
                          badges={
                            isCurrent
                              ? [
                                  {
                                    icon: "prod",
                                    title: "Corre en Producción (tag actual)",
                                  },
                                ]
                              : []
                          }
                        />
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
                                color="success"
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

/** Tag de la imagen más reciente por `pushed_at` (ignora las sin fecha). */
function newestTagByPushedAt(images: RegistryImage[]): string | null {
  let best: RegistryImage | null = null;
  for (const img of images) {
    if (!img.pushed_at) continue;
    if (!best || (best.pushed_at && img.pushed_at > best.pushed_at)) best = img;
  }
  return best?.tag ?? null;
}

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
