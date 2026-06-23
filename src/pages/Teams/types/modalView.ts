/** Discriminated union del modal de Teams. Un único `<Modal>` switchea
 *  contenido entre crear y detalle (CLAUDE.md regla 6). */
export type TeamsModalView =
  | { kind: "create" }
  | { kind: "detail"; slug: string }
  | null;
