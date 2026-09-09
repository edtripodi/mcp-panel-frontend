import { Button } from "@heroui/button";
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from "@heroui/modal";
import { Lock, Rocket } from "lucide-react";
import { useState } from "react";
import { ApiErrorMessage } from "../../../../../components/ApiErrorMessage";
import { AppTooltip } from "../../../../../components/ChartTooltipCard";
import { useWorkspace } from "../../../../../contexts/WorkspaceContext";
import {
  useMountCommit,
  type MountCommitInput,
} from "../../../../Sandbox/hooks/useMountCommit";
import { canMount, canPreempt } from "../../../../Sandbox/utils/mountCaps";
import type { MatrixCommitTarget } from "../../../types/beCommitMatrix";

export interface MountCommitButtonProps {
  serviceSlug: string;
  target: MatrixCommitTarget;
}

/** "Probar en Sandbox" **de la fila** — la acción de la columna 1.
 *
 *  Se llamaba "Subir" (#2387) y el nombre no decía ni qué subía ni a dónde:
 *  se confundía con pushear a git y con promover a producción, que son las dos
 *  cosas que NO hace. "Probar en Sandbox" nombra el para-qué (poner ese commit
 *  a correr para probarlo) y el destino.
 *
 *  **Toma el lease del sandbox.** `useSwitchWorktree` hace `POST /mount`, que
 *  es el pedido de lease: el sandbox es del equipo y sólo un dev lo tiene a la
 *  vez. Eso ya pasaba, pero el botón no lo decía en ningún lado — el user
 *  descubría el lease recién cuando otro se lo robaba. Ahora está en el
 *  tooltip y en el confirm.
 *
 *  El sandbox monta worktrees, no commits, así que un commit que no es el HEAD
 *  de ninguno se materializa creando `commit-<short>` sobre ese SHA antes de
 *  montarlo (ver `useMountCommit`). Por eso confirma: deja un worktree en el
 *  host que después alguien tiene que borrar. */
export function MountCommitButton({
  serviceSlug,
  target,
}: MountCommitButtonProps) {
  const { has } = useWorkspace();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const {
    mutation,
    phase,
    labelFor,
    needsNewWorktree,
    requiresPreempt,
    isLeaseFree,
    isLeaseHeldByMe,
  } = useMountCommit(serviceSlug);

  const mountAllowed = canMount(has, serviceSlug);
  const preemptAllowed = canPreempt(has, serviceSlug);
  const blockedByPreempt = requiresPreempt && !preemptAllowed;
  const isDisabled =
    target.isRunningInSbx || !mountAllowed || blockedByPreempt;

  const input: MountCommitInput = {
    sha: target.sha,
    short: target.short,
    worktreeLabel: target.worktreeLabel,
    isWorktreeHead: target.isWorktreeHead,
  };
  const label = labelFor(input);
  const willCreate = needsNewWorktree(input);

  const close = () => {
    setConfirmOpen(false);
    mutation.reset();
  };

  return (
    <>
      <AppTooltip
        variant="dense"
        title="Probar en Sandbox"
        subtitle="Toma el lease del sandbox de este backend"
        footer={
          target.isRunningInSbx
            ? "El sandbox ya corre este commit"
            : !mountAllowed
              ? "Requiere capability mount_sandbox sobre este service"
              : blockedByPreempt
                ? "Otro dev tiene el lease — requiere override_mount para preemptar"
                : willCreate
                  ? `Crea el worktree ${label} en este commit y lo deja corriendo`
                  : `Deja ${label} corriendo en el sandbox`
        }
        placement="top"
      >
        {/* El <span> es imprescindible: HeroUI Button con isDisabled aplica
            pointer-events:none y el tooltip queda mudo.
            **Icon-only violeta con el cohete** (pedido del user): la celda ya
            no lleva nada más, así que el botón ES la columna y no necesita
            label para encontrarse — que fue el motivo por el que en #2387 se
            le puso texto. `secondary` es el color del Sandbox en todo el panel
            (header, tint de celda, banner), así que el botón hereda la
            semántica de la columna en vez de competir con el `primary` de las
            acciones neutras. El nombre y el destino los sigue dando el
            tooltip. */}
        <span className="inline-flex flex-shrink-0">
          <Button
            size="sm"
            isIconOnly
            variant="flat"
            color="secondary"
            className="h-6 w-6 min-w-0"
            aria-label={`Probar ${target.short} en el sandbox`}
            isDisabled={isDisabled}
            isLoading={mutation.isPending}
            onPress={() => setConfirmOpen(true)}
          >
            <Rocket size={12} />
          </Button>
        </span>
      </AppTooltip>

      {confirmOpen && (
        <Modal
          isOpen
          size="md"
          onClose={close}
          isDismissable={!mutation.isPending}
        >
          <ModalContent>
            <ModalHeader className="flex flex-col gap-1">
              <span>
                Probar <code className="text-sm">{target.short}</code> en el
                sandbox de <code className="text-sm">{serviceSlug}</code>
              </span>
              {target.commit?.subject && (
                <span className="text-xs text-default-500 font-normal">
                  {target.commit.subject}
                </span>
              )}
            </ModalHeader>
            <ModalBody className="space-y-3 text-sm">
              {/* El lease es lo que el user no veía: el sandbox es del equipo
                  y montar lo reclama para él. Decirlo acá evita la sorpresa
                  de "¿por qué figuro yo como holder?". */}
              <div className="flex items-start gap-2 rounded-lg border border-secondary-200 bg-secondary-50 p-3">
                <Lock
                  size={14}
                  className="text-secondary-700 flex-shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <p className="text-xs text-default-700">
                  {isLeaseHeldByMe
                    ? "Ya tenés el lease del sandbox de este backend — seguís siendo el holder."
                    : isLeaseFree
                      ? "El sandbox está libre: esta acción toma el lease a tu nombre hasta que lo liberes o venza."
                      : "Otro dev tiene el lease del sandbox de este backend."}
                </p>
              </div>

              {willCreate ? (
                <div className="rounded-lg border border-warning-200 bg-warning-50 p-3 space-y-1">
                  <p className="font-semibold text-foreground">
                    Se crea un worktree nuevo
                  </p>
                  <p className="text-xs text-default-600">
                    El sandbox monta worktrees, no commits sueltos. Se va a
                    crear <code>{label}</code> sobre este SHA y montarlo. El
                    worktree queda en el host hasta que lo borres.
                  </p>
                </div>
              ) : (
                <p className="text-default-600">
                  Se monta el worktree <code>{label}</code>, que ya está
                  parado en este commit.
                </p>
              )}

              {requiresPreempt && (
                <p className="text-xs text-warning-700">
                  Otro dev tiene el lease del sandbox — esta acción se lo
                  quita.
                </p>
              )}

              {mutation.isPending && (
                <p className="text-xs text-default-500">
                  {phase === "mounting"
                    ? "Montando en el sandbox…"
                    : "Esperando al ops_worker (crea el worktree en el host)…"}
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
                  mutation.mutate(input, { onSuccess: () => close() })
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
