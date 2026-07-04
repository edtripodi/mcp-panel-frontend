import type { MountState } from "../../../api/types";

// Discriminated union de modales que abre SandboxPage. Un único <Modal>
// renderiza el contenido correspondiente (CLAUDE.md regla 6).
export type SandboxModalView =
  | { kind: "request_mount"; service: MountState }
  | {
      kind: "create_worktree";
      serviceSlug: string;
      /** Labels ya existentes en el sandbox para validar duplicados en el form. */
      existingLabels: string[];
    }
  | null;
