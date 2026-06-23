import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import {
  Modal, ModalBody, ModalContent, ModalFooter, ModalHeader,
} from "@heroui/modal";
import { auditActionColor, auditActionLabel } from "../../../api/labels";
import type { AuditEntry } from "../../../api/types";
import { formatDateTime } from "../../Plans/utils/formatDateTime";

export interface AuditPayloadModalProps {
  entry: AuditEntry | null;
  onClose: () => void;
}

function safeJsonStringify(value: unknown): string {
  try { return JSON.stringify(value, null, 2); }
  catch { return String(value); }
}

export function AuditPayloadModal({
  entry, onClose,
}: AuditPayloadModalProps) {
  const pretty = entry ? safeJsonStringify(entry.payload_json) : "";

  return (
    <Modal
      isOpen={entry !== null}
      onClose={onClose}
      size="3xl"
      scrollBehavior="inside"
    >
      <ModalContent className="max-h-[90vh] flex flex-col overflow-hidden">
        <ModalHeader className="flex flex-col gap-1 flex-shrink-0">
          <span>Payload del audit entry</span>
          <span className="text-xs text-default-500 font-normal">
            Schema libre per-action — no construir contratos sobre estos
            campos.
          </span>
        </ModalHeader>
        <ModalBody className="space-y-3 overflow-y-auto">
          {entry && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Chip
                  size="sm"
                  variant="flat"
                  color={auditActionColor(entry.action)}
                >
                  {auditActionLabel(entry.action)}
                </Chip>
                <code className="text-xs text-default-500">
                  {entry.target_type} #{entry.target_id}
                </code>
                <span className="text-xs text-default-500">
                  {formatDateTime(entry.created_at)}
                </span>
              </div>
              <pre className="bg-default-100 rounded-md p-3 text-xs overflow-x-auto whitespace-pre">
                {pretty}
              </pre>
            </>
          )}
        </ModalBody>
        <ModalFooter className="flex-shrink-0">
          <Button size="sm" variant="light" onPress={onClose}>
            Cerrar
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
