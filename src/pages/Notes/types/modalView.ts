// Discriminated union de modales de Notas. Un único `<Modal>` switchea
// contenido (CLAUDE.md regla 6).

export type NotesModalView =
  | { kind: "detail"; noteId: number }
  | { kind: "create" }
  | null;
