import { useMutation, type UseMutationResult } from "@tanstack/react-query";
import { getOpsJob, mcp } from "../../../api/managementClient";
import {
  normalizeMountWorktrees,
  type CreateWorktreeBody,
  type MountState,
  type WorktreeOpResponse,
} from "../../../api/types";
import { useSwitchWorktree } from "./useSwitchWorktree";

export interface MountCommitInput {
  /** SHA completo del commit a montar. */
  sha: string;
  /** Short (7) — sólo para derivar el label y los mensajes. */
  short: string;
  /** Worktree del que salió el commit, si lo hay. */
  worktreeLabel: string | null;
  /** El commit ES el HEAD de ese worktree ⇒ alcanza con montarlo, sin crear
   *  nada nuevo. */
  isWorktreeHead: boolean;
}

/** Paso en curso, para que el botón diga qué está pasando: la secuencia
 *  completa tarda varios segundos (el ops_worker drena el job async). */
export type MountCommitPhase =
  | "idle"
  | "creating-worktree"
  | "waiting-worker"
  | "mounting";

export interface MountCommitState {
  mutation: UseMutationResult<string, unknown, MountCommitInput>;
  phase: MountCommitPhase;
  /** Label que va a usar (o usó) la operación, para el texto del confirm. */
  labelFor: (input: MountCommitInput) => string;
  /** `true` cuando ese commit ya es el HEAD de un worktree existente ⇒ no se
   *  crea nada, sólo se monta. Lo usa el confirm para no prometer de más. */
  needsNewWorktree: (input: MountCommitInput) => boolean;
  requiresPreempt: boolean;
  /** Nadie tiene el lease del sandbox ⇒ montar lo toma sin desalojar a nadie.
   *  Lo consume el confirm para decir qué va a pasar con el lease en vez de
   *  dejarlo implícito. */
  isLeaseFree: boolean;
  /** El lease ya es del caller ⇒ montar no cambia de dueño. */
  isLeaseHeldByMe: boolean;
  mount: MountState | null;
}

const POLL_MS = 1000;
const POLL_TIMEOUT_MS = 90_000;

/** Label del worktree efímero que materializa un commit suelto. Prefijo fijo
 *  para que se reconozca de un vistazo en `mount.worktrees[]` y en el
 *  historial, y short SHA para que sea idempotente: pedir dos veces el mismo
 *  commit reusa el worktree en vez de acumular basura en el host. */
export function commitWorktreeLabel(short: string): string {
  return `commit-${short.slice(0, 7)}`;
}

/** "Subir a Sandbox" **de un commit puntual**.
 *
 *  El BE no tiene un endpoint que aplique un SHA: `POST /mount` monta un
 *  worktree por `label`. Pero `POST /worktrees` acepta **cualquier ref git**
 *  como base, así que un commit se materializa creando un worktree sobre ese
 *  SHA y montándolo. La secuencia:
 *
 *  1. El commit ya es el HEAD de un worktree → se saltea todo y se monta ese.
 *  2. Ya existe `commit-<short>` → se saltea la creación (idempotente).
 *  3. Si no → `POST /worktrees { ref: <sha>, label: commit-<short> }`, se
 *     espera el `ops_job` (async, lo drena el ops_worker) y recién ahí se
 *     monta.
 *
 *  El mount reusa `useSwitchWorktree`, así la regla release/preempt vive en un
 *  solo lugar. */
export function useMountCommit(serviceSlug: string): MountCommitState {
  const {
    mutation: switchMutation,
    mount,
    requiresPreempt,
    isFree,
    isHeldByMe,
  } = useSwitchWorktree(serviceSlug);

  const existingLabels = new Set(
    normalizeMountWorktrees(mount).map((wt) => wt.label),
  );

  const labelFor = (input: MountCommitInput): string =>
    input.isWorktreeHead && input.worktreeLabel
      ? input.worktreeLabel
      : commitWorktreeLabel(input.short);

  const needsNewWorktree = (input: MountCommitInput): boolean =>
    !(input.isWorktreeHead && input.worktreeLabel) &&
    !existingLabels.has(commitWorktreeLabel(input.short));

  const mutation = useMutation<string, unknown, MountCommitInput>({
    mutationFn: async (input) => {
      const label = labelFor(input);

      if (needsNewWorktree(input)) {
        const body: CreateWorktreeBody = { ref: input.sha, label };
        const res = await mcp.post<WorktreeOpResponse>(
          `/api/management/services/${serviceSlug}/worktrees`,
          body,
        );
        await waitForOpsJob(res.data.ops_job_id);
      }

      await switchMutation.mutateAsync(label);
      return label;
    },
  });

  return {
    mutation,
    phase: derivePhase(mutation.isPending, switchMutation.isPending),
    labelFor,
    needsNewWorktree,
    requiresPreempt,
    isLeaseFree: isFree,
    isLeaseHeldByMe: isHeldByMe,
    mount,
  };
}

function derivePhase(
  isPending: boolean,
  isMounting: boolean,
): MountCommitPhase {
  if (!isPending) return "idle";
  return isMounting ? "mounting" : "waiting-worker";
}

/** Polling del ops_job hasta `done`. `failed` y timeout tiran para que el
 *  error caiga en el `ApiErrorMessage` del botón — sin esto, el mount de la
 *  línea siguiente fallaría con un 404 de label inexistente y el user vería
 *  el síntoma en vez de la causa. */
async function waitForOpsJob(jobId: number): Promise<void> {
  const deadline = Date.now() + POLL_TIMEOUT_MS;
  for (;;) {
    const job = await getOpsJob(jobId);
    if (job.status === "done") return;
    if (job.status === "failed") {
      throw new Error(
        job.error ??
        `El ops_job #${jobId} falló al crear el worktree.`,
      );
    }
    if (Date.now() > deadline) {
      throw new Error(
        `El ops_job #${jobId} sigue ${job.status} después de 90s. El worktree ` +
        "puede crearse más tarde: revisá el historial del mount.",
      );
    }
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
}
