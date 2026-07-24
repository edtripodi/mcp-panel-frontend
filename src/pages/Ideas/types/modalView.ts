// Discriminated union de modales de Ideas. Un único `<Modal>` switchea
// contenido según `view.kind` (CLAUDE.md regla 6 — modales con state en un
// solo useState, nunca dos flags booleans).

export type IdeaModalView =
  | { kind: "detail"; ideaId: number }
  | { kind: "edit"; ideaId: number }
  | { kind: "promote"; ideaId: number }
  | { kind: "discard"; ideaId: number }
  | { kind: "duplicate"; ideaId: number }
  | null;
