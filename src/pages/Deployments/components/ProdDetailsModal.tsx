import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import {
  Modal, ModalBody, ModalContent, ModalFooter, ModalHeader,
} from "@heroui/modal";
import { Tooltip } from "@heroui/tooltip";
import type { ProdStatusItem, RemoteMount } from "../../../api/types";
import { useWorkspace } from "../../../contexts/WorkspaceContext";
import { formatDateTime } from "../../Plans/utils/formatDateTime";
import { formatRelative } from "../../Sandbox/utils/formatRelative";
import { ConfirmationChip, StatusChip } from "./ProdFpTable";

export interface ProdDetailsModalProps {
  item: ProdStatusItem;
  remoteReachable: boolean;
  /** Dispara rollback a un tag histórico. El parent cierra este modal y
   *  abre `confirm-promote` con `targetTag` pre-cargado. */
  onRollback: (input: {
    fpSlug: string;
    imageRepo: string;
    currentTag: string | null;
    targetTag: string;
  }) => void;
  onClose: () => void;
}

/** Modal con TODOS los campos de `remote.*` + `last_mount` + historial
 *  completo. En la tabla del historial cada fila (excepto la del tag actual)
 *  tiene un botón "volver a X" que dispara `onRollback` — el parent cierra
 *  este modal y abre `confirm-promote` con el targetTag pre-cargado. */
export function ProdDetailsModal({
  item, remoteReachable, onRollback, onClose,
}: ProdDetailsModalProps) {
  const { has } = useWorkspace();
  const canPromote = has("promote_prod", {
    type: "frontend_project",
    id: item.fp_slug,
  });
  const canRollback =
    canPromote && remoteReachable && !!item.remote?.image_repo;

  return (
    <Modal
      isOpen
      size="3xl"
      scrollBehavior="inside"
      onClose={onClose}
    >
      <ModalContent className="max-h-[90vh] flex flex-col overflow-hidden">
        <ModalHeader className="flex flex-col gap-1">
          <span>Detalles — {item.fp_slug}</span>
          {item.remote?.domain && (
            <span className="text-xs text-default-500 font-normal">
              {item.remote.domain}
            </span>
          )}
        </ModalHeader>

        <ModalBody className="space-y-5">
          <RemoteStateSection remote={item.remote} />
          {item.remote?.last_mount && (
            <LastMountSection mount={item.remote.last_mount} />
          )}
          <FullHistorySection
            history={item.promotions.history}
            currentTag={item.remote?.current_tag ?? null}
            canRollback={canRollback}
            onRollback={(targetTag) => {
              const imageRepo = item.remote?.image_repo;
              if (!imageRepo) return;
              onRollback({
                fpSlug: item.fp_slug,
                imageRepo,
                currentTag: item.remote?.current_tag ?? null,
                targetTag,
              });
            }}
          />
        </ModalBody>

        <ModalFooter>
          <Button size="sm" variant="light" onPress={onClose}>
            Cerrar
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

// ---- Secciones internas ---------------------------------------------

function RemoteStateSection({
  remote,
}: {
  remote: ProdStatusItem["remote"];
}) {
  return (
    <section className="space-y-2">
      <h3 className="text-xs font-semibold text-default-700 uppercase tracking-wide">
        Estado remoto
      </h3>
      {!remote ? (
        <div className="rounded-md border border-warning-200 bg-warning-50 p-3 text-xs text-warning-800">
          El host de producción no respondió — sin datos en vivo del container.
        </div>
      ) : (
        <div className="border border-default-200 rounded-md p-3 grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-2 text-xs">
          <Field label="Status">
            <StatusChip remote={remote} />
          </Field>
          <Field label="Tag corriendo">
            <Chip size="sm" color="primary" variant="flat">
              {remote.current_tag}
            </Chip>
          </Field>
          <Field label="Container">
            <code className="text-default-700">{remote.container_name}</code>
          </Field>
          <Field label="Host port">
            <code className="text-default-700">{remote.host_port}</code>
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
      )}
    </section>
  );
}

function LastMountSection({ mount }: { mount: RemoteMount }) {
  const sbxBool = mount.sbx === "true";
  const statusColor: "success" | "danger" | "primary" | "default" =
    mount.status === "success" ? "success"
      : mount.status === "failed" ? "danger"
      : mount.status === "running" ? "primary"
      : "default";

  return (
    <section className="space-y-2">
      <h3 className="text-xs font-semibold text-default-700 uppercase tracking-wide">
        Último mount (mount-server remoto)
      </h3>
      <div className="border border-default-200 rounded-md p-3 grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-2 text-xs">
        <Field label="ID remoto">
          <code className="text-default-700">{mount.id}</code>
        </Field>
        <Field label="Status">
          <Chip size="sm" color={statusColor} variant="flat">
            {mount.status}
          </Chip>
        </Field>
        <Field label="Image ref" className="md:col-span-2">
          <code className="text-default-700 break-all">{mount.image_ref}</code>
        </Field>
        <Field label="Tag">
          <code className="text-default-700">{mount.tag}</code>
        </Field>
        <Field label="Sandbox">
          <Chip
            size="sm"
            color={sbxBool ? "warning" : "primary"}
            variant="flat"
          >
            {sbxBool ? "sí" : "no"}
          </Chip>
        </Field>
        <Field label="Requested by">
          <code className="text-default-700">{mount.requested_by}</code>
        </Field>
        <Field label="Source IP">
          <code className="text-default-700">{mount.source_ip}</code>
        </Field>
        <Field label="Started at">
          <TimestampWithTooltip iso={mount.started_at} />
        </Field>
        <Field label="Finished at">
          <TimestampWithTooltip iso={mount.finished_at} />
        </Field>
        <Field label="Created at">
          <TimestampWithTooltip iso={mount.created_at} />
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

function FullHistorySection({
  history, currentTag, canRollback, onRollback,
}: {
  history: ProdStatusItem["promotions"]["history"];
  currentTag: string | null;
  canRollback: boolean;
  onRollback: (targetTag: string) => void;
}) {
  return (
    <section className="space-y-2">
      <h3 className="text-xs font-semibold text-default-700 uppercase tracking-wide">
        Historial completo ({history.length})
      </h3>
      {history.length === 0 && (
        <p className="text-xs text-default-500">Sin promociones registradas.</p>
      )}
      {history.length > 0 && (
        <div className="overflow-x-auto border border-default-200 rounded-md">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-default-100 text-default-700 uppercase tracking-wide">
                <th className="text-left px-3 py-2 font-semibold">Tag</th>
                <th className="text-left px-3 py-2 font-semibold">Status</th>
                <th className="text-left px-3 py-2 font-semibold">Requester</th>
                <th className="text-left px-3 py-2 font-semibold">Cuándo</th>
                <th className="text-left px-3 py-2 font-semibold">Webhook</th>
                <th className="text-left px-3 py-2 font-semibold">Detalle</th>
                <th className="text-right px-3 py-2 font-semibold">Rollback</th>
              </tr>
            </thead>
            <tbody>
              {history.map((p) => {
                const isCurrent = p.tag === currentTag;
                const promoColor: "success" | "danger" | "primary" | "default" =
                  p.status === "success" ? "success"
                    : p.status === "failed" || p.status === "request_failed" ? "danger"
                    : p.status === "requested" ? "primary"
                    : "default";
                return (
                  <tr key={p.id} className="border-t border-default-200">
                    <td className="px-3 py-2 align-top">
                      <div className="flex items-center gap-1">
                        <code className="font-mono text-default-700">{p.tag}</code>
                        {isCurrent && (
                          <Chip size="sm" color="default" variant="flat">
                            actual
                          </Chip>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2 align-top">
                      <Chip size="sm" color={promoColor} variant="flat">
                        {p.status}
                      </Chip>
                    </td>
                    <td className="px-3 py-2 align-top">
                      <div className="text-default-700 truncate max-w-[160px]">
                        {p.requested_by.name}
                      </div>
                      <div className="text-default-500 text-[10px] truncate max-w-[160px]">
                        {p.requested_by.email}
                      </div>
                    </td>
                    <td className="px-3 py-2 align-top">
                      <TimestampWithTooltip iso={p.created_at} />
                    </td>
                    <td className="px-3 py-2 align-top">
                      <ConfirmationChip lastEventId={p.last_event_id} />
                    </td>
                    <td className="px-3 py-2 align-top">
                      {p.detail ? (
                        <span className="text-danger-700">{p.detail}</span>
                      ) : (
                        <span className="text-default-400">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2 align-top text-right">
                      {isCurrent ? (
                        <span className="text-default-400">—</span>
                      ) : (
                        <Button
                          size="sm"
                          variant="light"
                          color="primary"
                          isDisabled={!canRollback}
                          onPress={() => onRollback(p.tag)}
                        >
                          volver a {p.tag}
                        </Button>
                      )}
                    </td>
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

// ---- Helpers de presentación ----------------------------------------

function Field({
  label, children, className = "",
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
    <Tooltip content={formatDateTime(iso)} placement="top">
      <span className="text-default-700 cursor-help">
        {formatRelative(iso)}
      </span>
    </Tooltip>
  );
}
