import { Button } from "@heroui/button";
import { Input } from "@heroui/input";
import {
  Modal, ModalBody, ModalContent, ModalFooter, ModalHeader,
} from "@heroui/modal";
import type { UseMutationResult } from "@tanstack/react-query";
import { AlertTriangle, ChevronDown, ChevronRight, GitBranch } from "lucide-react";
import { useState } from "react";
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

/** Confirm modal del `POST /services/{slug}/build`. Bloque warning arriba,
 *  luego `CommitPickerList` (selector de worktree + últimos 10 commits del
 *  worktree elegido) que prellena el `git_ref` con el SHA completo del
 *  commit seleccionado. Como fallback para tags/branches sin commit
 *  explícito hay un bloque colapsable "Ref manual (avanzado)" con el
 *  `Input` de git_ref. `isDismissable={!mutation.isPending}` para no cerrar
 *  mientras se dispara. El caller monta condicionalmente. */
export function BuildConfirmModal(
  { serviceSlug, onClose, mutation }: BuildConfirmModalProps,
) {
  const [gitRef, setGitRef] = useState("");
  const [selectedWorktree, setSelectedWorktree] = useState<string>(
    CANONICAL_WORKTREE_LABEL,
  );
  const [selectedSha, setSelectedSha] = useState<string | null>(null);
  const [manualOpen, setManualOpen] = useState(false);

  const handleSelectSha = (sha: string) => {
    setSelectedSha(sha);
    setGitRef(sha);
  };

  const submit = () => {
    const body: PostServiceBuildBody = {};
    if (gitRef.trim()) body.git_ref = gitRef.trim();
    mutation.mutate(body);
  };

  const effectiveRefPreview = gitRef.trim() || "latest";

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

          <section aria-labelledby="commit-picker-heading" className="space-y-2">
            <h3
              id="commit-picker-heading"
              className="text-xs font-semibold text-default-700 uppercase tracking-wide"
            >
              Elegí un commit
            </h3>
            <CommitPickerList
              serviceSlug={serviceSlug}
              selectedWorktree={selectedWorktree}
              onSelectWorktree={setSelectedWorktree}
              selectedSha={selectedSha}
              onSelectSha={handleSelectSha}
            />
          </section>

          <section aria-labelledby="manual-ref-heading" className="space-y-2">
            <button
              type="button"
              onClick={() => setManualOpen((v) => !v)}
              className="flex items-center gap-1 text-xs font-semibold text-default-700 uppercase tracking-wide hover:text-foreground"
              aria-expanded={manualOpen}
              aria-controls="manual-ref-body"
            >
              {manualOpen ? (
                <ChevronDown size={14} />
              ) : (
                <ChevronRight size={14} />
              )}
              <span id="manual-ref-heading">Ref manual (avanzado)</span>
            </button>
            {manualOpen && (
              <div id="manual-ref-body">
                <Input
                  size="sm"
                  label="git_ref"
                  placeholder="latest"
                  value={gitRef}
                  onValueChange={(v) => {
                    setGitRef(v);
                    if (selectedSha && v !== selectedSha) {
                      setSelectedSha(null);
                    }
                  }}
                  description={
                    'Default "latest" (HEAD del branch principal). Podés '
                    + "pasar tag / branch / commit SHA. Si elegiste un commit "
                    + "arriba se prellena acá."
                  }
                  startContent={
                    <GitBranch size={14} className="text-default-400" />
                  }
                />
              </div>
            )}
          </section>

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
            onPress={submit}
          >
            Buildear ahora
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
