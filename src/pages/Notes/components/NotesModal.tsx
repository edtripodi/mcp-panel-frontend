import { Button } from "@heroui/button";
import { Modal, ModalContent } from "@heroui/modal";
import type { NotesModalView } from "../types/modalView";
import { NoteActions } from "./NoteActions";
import { NoteCreateForm } from "./NoteCreateForm";
import { NoteDetail } from "./NoteDetail";

export interface NotesModalProps {
  view: NotesModalView;
  onClose: () => void;
}

function getSize(view: NotesModalView): "lg" | "2xl" | "3xl" {
  if (!view) return "lg";
  if (view.kind === "detail") return "2xl";
  return "2xl";
}

function getContentClass(view: NotesModalView): string {
  const base = "flex flex-col overflow-hidden";
  if (view?.kind === "detail") return `h-[80vh] ${base}`;
  return `max-h-[90vh] ${base}`;
}

export function NotesModal({ view, onClose }: NotesModalProps) {
  return (
    <Modal
      isOpen={view !== null}
      onClose={onClose}
      size={getSize(view)}
      scrollBehavior="inside"
    >
      <ModalContent className={getContentClass(view)}>
        {view?.kind === "detail" && (
          <NoteDetail
            noteId={view.noteId}
            footerSlot={(note) => (
              <>
                <NoteActions note={note} onAfterAction={onClose} />
                <Button size="sm" variant="light" onPress={onClose}>
                  Cerrar
                </Button>
              </>
            )}
          />
        )}
        {view?.kind === "create" && (
          <NoteCreateForm onSuccess={onClose} onCancel={onClose} />
        )}
      </ModalContent>
    </Modal>
  );
}
