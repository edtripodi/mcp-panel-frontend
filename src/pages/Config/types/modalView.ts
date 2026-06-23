import type { TeamKind } from "../../../api/types";

/** Discriminated union del modal de Config / team_kinds. */
export type ConfigModalView =
  | { kind: "create-team-kind" }
  | { kind: "edit-team-kind"; teamKind: TeamKind }
  | { kind: "delete-team-kind"; teamKind: TeamKind }
  | null;
