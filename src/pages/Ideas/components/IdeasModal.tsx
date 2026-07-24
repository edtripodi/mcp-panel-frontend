import { Modal, ModalContent } from "@heroui/modal";
import type { IdeaModalView } from "../types/modalView";
import { IdeaDetailModal } from "./IdeaDetailModal";
import { IdeaDiscardModal } from "./IdeaDiscardModal";
import { IdeaDuplicateModal } from "./IdeaDuplicateModal";
import { IdeaEditModal } from "./IdeaEditModal";
import { IdeaPromoteModal } from "./IdeaPromoteModal";

export interface IdeasModalProps {
  view: IdeaModalView;
  onClose: () => void;
  /** Cambia la vista sin cerrar el modal — útil para pasar de `detail` a
   *  `promote`/`discard`/`duplicate` en un solo click desde el footer. */
  onSwitchView: (next: IdeaModalView) => void;
}

function getSize(view: IdeaModalView): "md" | "lg" | "2xl" | "3xl" {
  if (!view) return "lg";
  switch (view.kind) {
    case "detail":    return "2xl";
    case "edit":      return "2xl";
    case "promote":   return "3xl";
    case "discard":   return "md";
    case "duplicate": return "md";
  }
}

function getContentClass(view: IdeaModalView): string {
  const base = "flex flex-col overflow-hidden";
  if (view?.kind === "detail" || view?.kind === "edit" || view?.kind === "promote") {
    return `h-[80vh] ${base}`;
  }
  return `max-h-[90vh] ${base}`;
}

/** Dispatcher de los modales de Ideas. Un único `<Modal>` switchea contenido
 *  según `view.kind` (regla 6 del CLAUDE.md — modales con state en un solo
 *  useState). El intake de ideas NO vive acá: se hace por chat IA con la
 *  skill `mcp-capture-idea` (ver `IdeasPage` — botón "Cargar idea con IA"). */
export function IdeasModal({
  view, onClose, onSwitchView,
}: IdeasModalProps) {
  return (
    <Modal
      isOpen={view !== null}
      onClose={onClose}
      size={getSize(view)}
      scrollBehavior="inside"
    >
      <ModalContent className={getContentClass(view)}>
        {view?.kind === "detail" && (
          <IdeaDetailModal
            ideaId={view.ideaId}
            onClose={onClose}
            onSwitchView={onSwitchView}
          />
        )}
        {view?.kind === "edit" && (
          <IdeaEditModal
            ideaId={view.ideaId}
            onClose={onClose}
            onSwitchView={onSwitchView}
          />
        )}
        {view?.kind === "promote" && (
          <IdeaPromoteModal
            ideaId={view.ideaId}
            onClose={onClose}
            onSwitchView={onSwitchView}
          />
        )}
        {view?.kind === "discard" && (
          <IdeaDiscardModal ideaId={view.ideaId} onClose={onClose} />
        )}
        {view?.kind === "duplicate" && (
          <IdeaDuplicateModal ideaId={view.ideaId} onClose={onClose} />
        )}
      </ModalContent>
    </Modal>
  );
}
