import type { ProdStatusItem } from "../../../api/types";

// Discriminated union de modales que abre DeploymentsPage. Un único
// modal renderiza el contenido correspondiente (CLAUDE.md regla 6).
//
// Flow:
//   row "Promover" o chip "volver a <tag>" → { kind: "confirm-promote" }
//   confirm modal .onConfirmed(remoteMountId) → { kind: "mount-progress" }
//   progress modal .success → auto-close 2s + invalidate ["getProdStatus"]
//   progress modal .failed  → cierre manual del user
//   row "Detalles" → { kind: "details" } (read-only, cierre manual)
export type DeploymentsModalView =
  | {
      kind: "confirm-promote";
      fpSlug: string;
      /** Se lee de `ProdRemote.image_repo` (no derivar `<fp>_web`). */
      imageRepo: string;
      /** Tag corriendo AHORA en prod. null si `remote_reachable=false` o
       *  container inexistente. Se muestra como origen del from→to. */
      currentTag: string | null;
      /** Tag al que se quiere promover (o rollback). */
      targetTag: string;
      /** true sólo cuando el target es más viejo que el current (comparando
       *  `pushed_at` en el registry). El caller lo computa — el modal no
       *  tiene contexto de ordering. */
      isRollback: boolean;
    }
  | {
      kind: "mount-progress";
      /** Id del mount en el server REMOTO — se pollea con GET /prod-mount/{id}. */
      remoteMountId: number;
      fpSlug: string;
      tag: string;
    }
  | {
      kind: "details";
      /** Snapshot completo del FP para render read-only. */
      item: ProdStatusItem;
    }
  | null;
