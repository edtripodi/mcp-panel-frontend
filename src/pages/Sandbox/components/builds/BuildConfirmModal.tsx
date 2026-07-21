import { Button } from "@heroui/button";
import { Input } from "@heroui/input";
import {
  Modal, ModalBody, ModalContent, ModalFooter, ModalHeader,
} from "@heroui/modal";
import type { UseMutationResult } from "@tanstack/react-query";
import { AlertTriangle, GitBranch } from "lucide-react";
import { useMemo, useState } from "react";
import type {
  PostServiceBuildBody, PostServiceBuildResponse,
} from "../../../../api/types";
import { CANONICAL_WORKTREE_LABEL } from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { CommitPickerList } from "./CommitPickerList";

export interface BuildConfirmModalProps {
  serviceSlug: string;
  onClose: () => void;
  mutation: UseMutationResult<
    PostServiceBuildResponse,
    unknown,
    PostServiceBuildBody
  >;
}

type RefMode = "latest" | "commit" | "manual";

const MODES: ReadonlyArray<{ mode: RefMode; label: string; hint: string }> = [
  {
    mode: "latest",
    label: "Rama principal (latest)",
    hint: "HEAD del default_branch del service (típicamente main). El BE lo resuelve.",
  },
  {
    mode: "commit",
    label: "Commit específico",
    hint: "Elegí una rama y un commit puntual para buildear ese SHA exacto.",
  },
  {
    mode: "manual",
    label: "Ref manual",
    hint: "Escribí un branch, tag o SHA arbitrario (fallback avanzado).",
  },
];

/** Confirm modal del `POST /services/{slug}/build`. El BE espera UN input:
 *  `git_ref` (branch / tag / SHA, default `"latest"` = HEAD del
 *  `default_branch`). El modal expone 3 modos coherentes con eso:
 *
 *  - `latest` (default): submit sin body → el BE resuelve HEAD de la rama
 *    principal.
 *  - `commit`: `CommitPickerList` navega commits recientes de cada rama
 *    (backend usa worktrees del sandbox como fuente de datos, pero al
 *    usuario se le muestran nombres de rama). SHA elegido → `git_ref`.
 *  - `manual`: input libre para branch/tag/SHA no cubiertos por el picker
 *    (ej. tag `v1.2.3`, branch remota sin worktree local).
 *
 *  `isDismissable={!mutation.isPending}` para no cerrar mientras dispara.
 *  El caller monta condicionalmente. */
export function BuildConfirmModal(
  { serviceSlug, onClose, mutation }: BuildConfirmModalProps,
) {
  const [refMode, setRefMode] = useState<RefMode>("latest");
  const [selectedWorktree, setSelectedWorktree] = useState<string>(
    CANONICAL_WORKTREE_LABEL,
  );
  const [selectedSha, setSelectedSha] = useState<string | null>(null);
  const [manualRef, setManualRef] = useState("");

  const activeMode = MODES.find((m) => m.mode === refMode)!;

  const gitRefToSend = useMemo<string | undefined>(() => {
    if (refMode === "latest") return undefined;
    if (refMode === "commit") return selectedSha ?? undefined;
    return manualRef.trim() || undefined;
  }, [refMode, selectedSha, manualRef]);

  const canSubmit =
    refMode === "latest"
    || (refMode === "commit" && !!selectedSha)
    || (refMode === "manual" && !!manualRef.trim());

  const effectiveRefPreview =
    refMode === "latest"
      ? "latest (HEAD del branch principal)"
      : refMode === "commit"
        ? selectedSha
          ? selectedSha.slice(0, 7)
          : "elegí un commit abajo"
        : manualRef.trim() || "escribí un ref abajo";

  const submit = () => {
    const body: PostServiceBuildBody = {};
    if (gitRefToSend) body.git_ref = gitRefToSend;
    mutation.mutate(body);
  };

  return (
    <Modal
      isOpen
      size="lg"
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

          <section
            aria-labelledby="ref-mode-heading"
            className="space-y-2"
          >
            <h3
              id="ref-mode-heading"
              className="text-xs font-semibold text-default-700 uppercase tracking-wide"
            >
              Qué buildear
            </h3>
            <div
              role="radiogroup"
              aria-labelledby="ref-mode-heading"
              className="flex flex-wrap gap-1 border-b border-divider"
            >
              {MODES.map((m) => (
                <ModeTab
                  key={m.mode}
                  label={m.label}
                  active={refMode === m.mode}
                  onSelect={() => setRefMode(m.mode)}
                />
              ))}
            </div>
            <p className="text-xs text-default-500 px-1">{activeMode.hint}</p>
          </section>

          {refMode === "commit" && (
            <CommitPickerList
              serviceSlug={serviceSlug}
              selectedWorktree={selectedWorktree}
              onSelectWorktree={(label) => {
                setSelectedWorktree(label);
                setSelectedSha(null);
              }}
              selectedSha={selectedSha}
              onSelectSha={setSelectedSha}
            />
          )}

          {refMode === "manual" && (
            <Input
              size="sm"
              label="git_ref"
              placeholder="main"
              value={manualRef}
              onValueChange={setManualRef}
              description="Branch, tag o SHA. Ej. main, v1.2.3, a1b2c3d."
              startContent={
                <GitBranch size={14} className="text-default-400" />
              }
            />
          )}

          <div className="text-xs text-default-500 border-l-2 border-default-200 pl-2">
            Se va a buildear{" "}
            <code className="text-foreground">{effectiveRefPreview}</code>.
          </div>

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
            isDisabled={!canSubmit}
            onPress={submit}
          >
            Buildear ahora
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

function ModeTab({
  label, active, onSelect,
}: {
  label: string;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onSelect}
      className={
        "min-h-9 px-3 text-sm transition border-b-2 -mb-px " + (
          active
            ? "border-primary text-primary font-medium"
            : "border-transparent text-default-500 hover:text-foreground"
        )
      }
    >
      {label}
    </button>
  );
}
