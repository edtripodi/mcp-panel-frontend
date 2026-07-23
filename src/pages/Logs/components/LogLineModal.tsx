import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import {
  Modal, ModalBody, ModalContent, ModalFooter, ModalHeader,
} from "@heroui/modal";
import { CopyButton } from "../../../components/CopyButton";
import type { LogLineVM } from "../types/logLine";
import { formatLogTimestamp } from "../utils/formatLogTime";
import { levelMeta } from "../utils/levelMeta";

export interface LogLineModalProps {
  line: LogLineVM | null;
  onClose: () => void;
}

function safeJsonStringify(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

/** Detalle de una línea. Modal centrado, no drawer: los drawers laterales de
 *  este panel son la excepción documentada de `/infraestructura`, no el
 *  patrón general. */
export function LogLineModal({ line, onClose }: LogLineModalProps) {
  const meta = line ? levelMeta(line.level) : null;
  const raw = line ? safeJsonStringify(stripViewFields(line)) : "";

  return (
    <Modal
      isOpen={line !== null}
      onClose={onClose}
      size="lg"
      scrollBehavior="inside"
    >
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          <span>Detalle de la línea</span>
          <span className="text-xs text-default-500 font-normal">
            {line ? formatLogTimestamp(line.ts) : ""}
            {line ? " · horario de Argentina" : ""}
          </span>
        </ModalHeader>
        <ModalBody className="space-y-3">
          {line && meta && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Chip size="sm" variant="flat" color={meta.chip}>
                  {meta.label}
                </Chip>
                <Chip size="sm" variant="flat" color="default">
                  {line.env}
                </Chip>
                <code className="text-xs text-default-500">
                  {line.service}/{line.component}
                </code>
                <Chip
                  size="sm"
                  variant="flat"
                  color={line.origin === "live" ? "primary" : "default"}
                >
                  {line.origin === "live" ? "en vivo" : "histórico"}
                </Chip>
              </div>

              <dl className="grid grid-cols-3 gap-x-3 gap-y-1 text-xs">
                <dt className="text-default-500">Logger</dt>
                <dd className="col-span-2 font-mono break-all">
                  {line.logger || "La línea no trae logger"}
                </dd>
                <dt className="text-default-500">Línea del fuente</dt>
                <dd className="col-span-2 font-mono">
                  {line.lineno ?? "No informada"}
                </dd>
                <dt className="text-default-500">Container</dt>
                <dd className="col-span-2 font-mono break-all">
                  {line.container_name || "Sólo llega por el tail en vivo"}
                </dd>
                <dt className="text-default-500">Stream</dt>
                <dd className="col-span-2 font-mono">
                  {line.stream || "Sólo llega por el tail en vivo"}
                </dd>
              </dl>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-default-500">Mensaje</span>
                  <CopyButton
                    text={line.msg}
                    ariaLabel="Copiar el mensaje"
                    variant="light"
                  />
                </div>
                <pre className="bg-default-100 rounded-md p-3 text-xs whitespace-pre-wrap break-words">
                  {line.msg}
                </pre>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-default-500">
                    Registro completo
                  </span>
                  <CopyButton
                    text={raw}
                    ariaLabel="Copiar el registro completo en JSON"
                    variant="light"
                  />
                </div>
                <pre className="bg-default-100 rounded-md p-3 text-xs overflow-x-auto whitespace-pre">
                  {raw}
                </pre>
              </div>
            </>
          )}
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

/** Saca los campos que agrega el cliente (`id`, `origin`) para que el JSON
 *  copiado sea el registro tal cual lo devolvió el server. */
function stripViewFields(line: LogLineVM): Record<string, unknown> {
  const { id: _id, origin: _origin, ...rest } = line;
  return rest;
}
