import { Button } from "@heroui/button";
import { Input } from "@heroui/input";
import {
  Modal, ModalBody, ModalContent, ModalFooter, ModalHeader,
} from "@heroui/modal";
import type { UseMutationResult } from "@tanstack/react-query";
import { AlertTriangle, GitBranch } from "lucide-react";
import { useState } from "react";
import type {
  PostServiceBuildBody, PostServiceBuildResponse,
} from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";

export interface BuildConfirmModalProps {
  serviceSlug: string;
  onClose: () => void;
  mutation: UseMutationResult<
    PostServiceBuildResponse,
    unknown,
    PostServiceBuildBody
  >;
}

/** Confirm modal del `POST /services/{slug}/build`. Bloque warning arriba,
 *  input `git_ref` opcional (default `"latest"`), footer con Cancelar +
 *  Buildear ahora. `isDismissable={!mutation.isPending}` para no cerrar
 *  mientras se dispara. El caller monta condicionalmente. */
export function BuildConfirmModal(
  { serviceSlug, onClose, mutation }: BuildConfirmModalProps,
) {
  const [gitRef, setGitRef] = useState("");

  const submit = () => {
    const body: PostServiceBuildBody = {};
    if (gitRef.trim()) body.git_ref = gitRef.trim();
    mutation.mutate(body);
  };

  return (
    <Modal
      isOpen
      size="md"
      onClose={onClose}
      isDismissable={!mutation.isPending}
    >
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          <span>
            Build + push de <code className="text-sm">{serviceSlug}</code>
          </span>
          <span className="text-xs text-default-500 font-normal">
            El build puede tardar varios minutos. Podés seguir usando el panel.
          </span>
        </ModalHeader>
        <ModalBody className="space-y-3">
          <div className="flex items-start gap-3 p-3 bg-warning-50 border border-warning-200 rounded-lg">
            <AlertTriangle
              size={16}
              className="text-warning-600 shrink-0 mt-0.5"
            />
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-foreground">
                Acción real en el registry de producción
              </p>
              <p className="text-xs text-default-600">
                Este botón dispara un build+push real — pesado, no reversible
                sin re-buildear. El registry conserva el historial completo;
                solo se limpia el almacenamiento local del worker.
              </p>
            </div>
          </div>
          <Input
            size="sm"
            label="git_ref"
            placeholder="latest"
            value={gitRef}
            onValueChange={setGitRef}
            description={
              'Default "latest" (HEAD del branch principal). Podés pasar '
              + "tag/branch/commit específico."
            }
            startContent={
              <GitBranch size={14} className="text-default-400" />
            }
            autoFocus
          />
          {mutation.error != null && (
            <ApiErrorMessage error={mutation.error} />
          )}
        </ModalBody>
        <ModalFooter>
          <Button
            size="sm"
            variant="light"
            onPress={onClose}
            isDisabled={mutation.isPending}
          >
            Cancelar
          </Button>
          <Button
            size="sm"
            color="primary"
            isLoading={mutation.isPending}
            onPress={submit}
          >
            Buildear ahora
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
