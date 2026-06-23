/** Discriminated union del modal de Sprints (CLAUDE.md regla 6). */
export type SprintsModalView =
  | { kind: "create" }
  | { kind: "detail"; sprintId: number }
  | null;
