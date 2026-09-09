import { Button } from "@heroui/button";
import { Input } from "@heroui/input";
import {
  Modal, ModalBody, ModalContent, ModalFooter, ModalHeader,
} from "@heroui/modal";
import type { UseMutationResult } from "@tanstack/react-query";
import { AlertTriangle, GitBranch } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type {
  PostServiceBuildBody, PostServiceBuildResponse,
} from "../../../../api/types";
import { extractApiError } from "../../../../api/extractApiError";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { BranchSelector } from "./BranchSelector";
import { SelectorCommit } from "./SelectorCommit";
import { useServiceBranches } from "./hooks/useServiceBranches";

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
    hint: "Elegí una rama y buscá un commit puntual para buildear ese SHA exacto.",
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
 *  - `commit`: `SelectorCommit` autocompleta commits recientes de la rama
 *    elegida (SHA elegido → `git_ref`).
 *  - `manual`: input libre para branch/tag/SHA no cubiertos por el picker
 *    (ej. tag `v1.2.3`, branch remota sin worktree local).
 *
 *  Este modal es el flujo **avanzado**: se abre desde el icon-only Hammer
 *  del banner git de la matriz BE (o desde el ServiceBuildsTab del sandbox).
 *  El 🔨 de una fila de commit **no** pasa por acá — dispara el build
 *  directo contra ese SHA.
 *
 *  `isDismissable={!mutation.isPending}` para no cerrar mientras dispara.
 *  El caller monta condicionalmente. */
export function BuildConfirmModal({
  serviceSlug,
  onClose,
  mutation,
}: BuildConfirmModalProps) {
  const [refMode, setRefMode] = useState<RefMode>("latest");
  /** Nombre de la rama del REPO — tal cual va al `?branch=` del BE. Se
   *  siembra con el canonical HEAD cuando `/branches` carga (effect abajo). */
  const [selectedBranch, setSelectedBranch] = useState<string | null>(null);
  const [selectedSha, setSelectedSha] = useState<string | null>(null);
  const [manualRef, setManualRef] = useState("");

  // `/branches` sólo cuando el modo `commit` está activo.
  const branchesQuery = useServiceBranches(serviceSlug, {
    enabled: refMode === "commit",
  });

  // Default de rama: canonical current. Se aplica al llegar la query si el
  // user aún no eligió nada — respeta las elecciones manuales.
  const canonicalBranch = branchesQuery.data?.branches.find((b) => b.is_current);
  useEffect(() => {
    if (selectedBranch == null && canonicalBranch) {
      setSelectedBranch(canonicalBranch.name);
    }
  }, [selectedBranch, canonicalBranch]);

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
            <div className="space-y-3">
              <BranchSelector
                branches={branchesQuery.data?.branches ?? []}
                totals={branchesQuery.data?.totals ?? null}
                value={selectedBranch}
                onChange={(name) => {
                  setSelectedBranch(name);
                  setSelectedSha(null);
                }}
                isLoading={branchesQuery.isPending}
                error={branchesQuery.error}
              />
              <SelectorCommit
                serviceSlug={serviceSlug}
                branch={selectedBranch}
                selectedSha={selectedSha}
                onSelectSha={setSelectedSha}
              />
            </div>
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
            <div className="space-y-1.5">
              <ApiErrorMessage error={mutation.error} />
              {extractApiError(mutation.error).code === "ref_not_in_remote"
                && refMode !== "latest" && (
                <button
                  type="button"
                  onClick={() => setRefMode("latest")}
                  className="text-xs text-primary hover:underline px-1"
                >
                  Volver al modo &quot;latest&quot;
                </button>
              )}
            </div>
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
