import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from "@heroui/modal";
import { AlertTriangle, KeyRound } from "lucide-react";
import type { HostTokenMintResponse } from "../../../../api/types";
import { CopyButton } from "../../../../components/CopyButton";
import { formatDate } from "./formatHostToken";

export interface RevealHostTokenModalProps {
  isOpen: boolean;
  response: HostTokenMintResponse | null;
  onClose: () => void;
}

/** Muestra el plano recién emitido — UNA sola vez. `isDismissable={false}`
 *  + `hideCloseButton` evita que un escape/click afuera cierre el modal y
 *  el dev pierda el token (regla dura del contrato BE: no se persiste, no
 *  vuelve a mostrarse). Copia lista + comando `mcp_login --token <T>`,
 *  ambos con CopyButton independientes. */
export function RevealHostTokenModal({
  isOpen,
  response,
  onClose,
}: RevealHostTokenModalProps) {
  const token = response?.token ?? "";
  const name = response?.meta.name ?? "";
  const expiresAt = response?.meta.expires_at ?? null;
  // Comando exacto que el sub-plan #3429 dejó como CLI del host — Claude
  // Code + hooks del host lo comparten después de `mcp_login`.
  const loginCmd = token ? `mcp_login --token ${token}` : "";

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      isDismissable={false}
      hideCloseButton
    >
      <ModalContent>
        <ModalHeader className="flex items-center gap-2">
          <KeyRound size={18} />
          Token emitido
        </ModalHeader>
        <ModalBody className="gap-3">
          <div className="rounded-md border border-warning-200 bg-warning-50 p-3 flex gap-2">
            <AlertTriangle
              size={16}
              className="text-warning shrink-0 mt-0.5"
            />
            <div className="space-y-1">
              <p className="text-sm text-warning-700 font-medium">
                Copialo ahora — el plano no se vuelve a mostrar
              </p>
              <p className="text-xs text-default-600">
                Si lo perdés, no hay forma de recuperarlo: revocá este y
                emití otro con el mismo nombre.
              </p>
            </div>
          </div>

          {name && (
            <p className="text-xs text-default-500">
              Nombre:{" "}
              <Chip size="sm" variant="flat">
                {name}
              </Chip>
              {expiresAt && (
                <span className="ml-2">
                  Vence el{" "}
                  <span className="text-foreground">
                    {formatDate(expiresAt)}
                  </span>
                </span>
              )}
            </p>
          )}

          <section className="space-y-1">
            <p className="text-xs text-default-500">Token</p>
            <div className="flex items-center gap-2 rounded bg-content1 border border-divider px-2 py-1.5">
              <code className="text-xs text-foreground flex-1 break-all">
                {token || "Token no disponible"}
              </code>
              <CopyButton
                text={token}
                ariaLabel="Copiar token"
                variant="light"
              />
            </div>
          </section>

          <section className="space-y-1">
            <p className="text-xs text-default-500">
              Comando listo para pegar en la máquina
            </p>
            <div className="flex items-center gap-2 rounded bg-content1 border border-divider px-2 py-1.5">
              <code className="text-xs text-foreground flex-1 break-all">
                {loginCmd || "Comando no disponible"}
              </code>
              <CopyButton
                text={loginCmd}
                ariaLabel="Copiar comando"
                variant="light"
              />
            </div>
            <p className="text-xs text-default-400 border-l-2 border-default-200 pl-2 leading-relaxed mt-1">
              Ese comando deja el credencial en{" "}
              <code className="text-foreground">~/.claude.json</code> y{" "}
              <code className="text-foreground">credentials.json</code>.
              Claude Code y los hooks del host lo comparten.
            </p>
          </section>
        </ModalBody>
        <ModalFooter>
          <Button size="sm" color="primary" variant="flat" onPress={onClose}>
            Listo
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
