import { Button } from "@heroui/button";
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from "@heroui/modal";
import { Lock, Server } from "lucide-react";
import { useState } from "react";
import { ApiErrorMessage } from "../../../../../components/ApiErrorMessage";
import { AppTooltip } from "../../../../../components/ChartTooltipCard";
import { useWorkspace } from "../../../../../contexts/WorkspaceContext";
import { useSwitchWorktree } from "../../../../Sandbox/hooks/useSwitchWorktree";
import { canMount, canPreempt } from "../../../../Sandbox/utils/mountCaps";

export interface MountBranchButtonProps {
  serviceSlug: string;
  /** Label del worktree a montar — la rama, en el vocabulario del panel. */
  label: string;
  /** Rama git del worktree, para el copy del confirm. */
  branch: string | null;
  /** Esta rama ya es la que corre en el sandbox. */
  isApplied: boolean;
  onMounted?: () => void;
}

/** "Probar en Sandbox" **a nivel rama** — la acción del header de cada rama.
 *
 *  Existía por commit (`MountCommitButton`) pero no por rama: para cambiar de
 *  rama había que bajar a su primera fila y montar ese commit, lo que además
 *  creaba un worktree `commit-<sha>` innecesario cuando el HEAD de la rama ya
 *  era exactamente eso. Pedido del user: *"debo poder cambiar entre ellas
 *  pidiendo el lease"*.
 *
 *  Montar una rama es montar su HEAD, así que acá no se crea nada: es un
 *  `POST /mount { label }` directo vía `useSwitchWorktree` — el mismo camino
 *  que usa el botón por commit, así la regla release/preempt vive en un solo
 *  lugar. `canonical` con lease propio se resuelve como `release`, que es lo
 *  correcto: devuelve el sandbox en vez de consumir un lease para nada. */
export function MountBranchButton({
  serviceSlug,
  label,
  branch,
  isApplied,
  onMounted,
}: MountBranchButtonProps) {
  const { has } = useWorkspace();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const { mutation, requiresPreempt, isFree, isHeldByMe } =
    useSwitchWorktree(serviceSlug);

  const mountAllowed = canMount(has, serviceSlug);
  const preemptAllowed = canPreempt(has, serviceSlug);
  const blockedByPreempt = requiresPreempt && !preemptAllowed;
  const isDisabled = isApplied || !mountAllowed || blockedByPreempt;

  const close = () => {
    setConfirmOpen(false);
    mutation.reset();
  };

  return (
    <>
      <AppTooltip
        variant="dense"
        title={`Probar ${label} en el Sandbox`}
        subtitle="Toma el lease del sandbox de este backend"
        footer={
          isApplied
            ? "Esta rama ya es la que corre en el sandbox"
            : !mountAllowed
              ? "Requiere capability mount_sandbox sobre este service"
              : blockedByPreempt
                ? "Otro dev tiene el lease — requiere override_mount para preemptar"
                : `Deja el HEAD de ${label} corriendo en el sandbox`
        }
        placement="top"
      >
        {/* El <span> es imprescindible: HeroUI Button con isDisabled aplica
            pointer-events:none y el tooltip queda mudo. */}
        <span className="inline-flex flex-shrink-0">
          <Button
            size="sm"
            variant="flat"
            color="primary"
            className="h-6 min-w-0 px-2 text-[11px]"
            startContent={<Server size={12} />}
            aria-label={`Probar la rama ${label} en el sandbox`}
            isDisabled={isDisabled}
            isLoading={mutation.isPending}
            onPress={() => setConfirmOpen(true)}
          >
            Probar en Sandbox
          </Button>
        </span>
      </AppTooltip>

      {confirmOpen && (
        <Modal isOpen size="md" onClose={close} isDismissable={!mutation.isPending}>
          <ModalContent>
            <ModalHeader className="flex flex-col gap-1">
              <span>
                Probar <code className="text-sm">{label}</code> en el sandbox de{" "}
                <code className="text-sm">{serviceSlug}</code>
              </span>
              {branch && branch !== label && (
                <span className="text-xs text-default-500 font-normal font-mono">
                  rama {branch}
                </span>
              )}
            </ModalHeader>
            <ModalBody className="space-y-3 text-sm">
              <div className="flex items-start gap-2 rounded-lg border border-secondary-200 bg-secondary-50 p-3">
                <Lock
                  size={14}
                  className="text-secondary-700 flex-shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <p className="text-xs text-default-700">
                  {isHeldByMe
                    ? "Ya tenés el lease del sandbox de este backend — seguís siendo el holder."
                    : isFree
                      ? "El sandbox está libre: esta acción toma el lease a tu nombre hasta que lo liberes o venza."
                      : "Otro dev tiene el lease del sandbox de este backend."}
                </p>
              </div>

              <p className="text-default-600">
                El sandbox pasa a correr el HEAD de <code>{label}</code>. No se
                crea ningún worktree nuevo — la rama ya existe en el host.
              </p>

              {requiresPreempt && (
                <p className="text-xs text-warning-700">
                  Otro dev tiene el lease del sandbox — esta acción se lo quita.
                </p>
              )}

              {mutation.error != null && (
                <ApiErrorMessage error={mutation.error} />
              )}
            </ModalBody>
            <ModalFooter>
              <Button
                size="sm"
                variant="light"
                onPress={close}
                isDisabled={mutation.isPending}
              >
                Cancelar
              </Button>
              <Button
                size="sm"
                color="primary"
                isLoading={mutation.isPending}
                onPress={() =>
                  mutation.mutate(label, {
                    onSuccess: () => {
                      close();
                      onMounted?.();
                    },
                  })
                }
              >
                Probar en Sandbox
              </Button>
            </ModalFooter>
          </ModalContent>
        </Modal>
      )}
    </>
  );
}
