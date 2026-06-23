import type { Grant } from "../../../api/types";

/** Discriminated union del modal de Grants. Un único `<Modal>` switchea
 *  contenido entre crear y confirmar revocación (CLAUDE.md regla 6). */
export type GrantsModalView =
  | { kind: "create" }
  | { kind: "revoke"; grant: Grant }
  | null;
