import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { GitCommit } from "lucide-react";
import { mcp } from "../../../api/managementClient";
import type {
  MountCommit,
  MountRecentCommitsResponse,
  PlanKind,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import { CommitAttributionAccordion } from "../../Sandbox/components/CommitAttributionAccordion";
import { PlanChip } from "../../Pipeline/components/PlanChip";
import { formatDateTime } from "../../Plans/utils/formatDateTime";
import { formatRelative } from "../../Sandbox/utils/formatRelative";

const COMMITS_STALE_MS = 30_000;
const DEFAULT_LIMIT = 10;

export interface CommitDetailAccordionProps {
  serviceSlug: string;
  /** Worktree label del que fetchear los últimos commits. `null` cuando la
   *  fila no matchea ningún worktree remoto conocido (ej. build sobre ref
   *  que no está checked-out en el sandbox) — el panel degrada a
   *  `currentCommitFallback` si está y, en última instancia, al mensaje
   *  "sin worktree en el sandbox". */
  worktreeLabel: string | null;
  /** SHA (largo o corto) del commit que corre en este contexto (build
   *  actual, worktree HEAD, deploy activo). Se destaca con border-primary
   *  y chip "commit actual" en el listado. `null` = no hay commit
   *  destacado (ej. la fila representa una acción sin sha resuelto todavía). */
  currentSha: string | null;
  /** Fallback del "commit actual" para cuando el fetch a `recent_commits`
   *  no lo resuelve (worktree ausente o SHA fuera de los últimos 10). El
   *  caller lo compone de las HEADs de los worktrees remotos que ya vienen
   *  en el mount enriquecido (mount.worktrees[].git + appliedGit del bulk).
   *  Cuando está, se renderiza como bloque `commit actual` y se suprime el
   *  mensaje vacío. */
  currentCommitFallback?: MountCommit | null;
  /** Ref textual del contexto (branch/tag) — sólo para el label del vacío
   *  "sin commits en <ref>". Puede omitirse. */
  refLabel?: string | null;
  /** Callback para abrir el modal de Plan/Bug/FR/Directive cuando se
   *  clickea el chip `linked_plan_ref`. Sin él, el chip queda estático
   *  (informativo). Fase 2 hoistea `PlansModal` en el padre y lo provee. */
  onOpenPlan?: (planId: number, kind: PlanKind) => void;
  /** No renderiza el bloque "commit actual" — el caller ya muestra el commit
   *  corriendo por su cuenta (ej. el resumen de la card Canonical). Default
   *  false. */
  hideCurrentCommit?: boolean;
  /** No renderiza el header "Otros commits en la rama" — el caller provee su
   *  propio renglón (ej. un toggle con chevron). Default false. */
  hideHistoryHeader?: boolean;
}

/** Panel expandible con detalle de commits de una rama: commit destacado
 *  (el que corre en el contexto de la fila) + historial reciente.
 *
 *  Fetcha `GET /services/{slug}/mount/recent_commits?worktree=<label>&limit=10`
 *  — dedup automático con `CommitPickerList` y `WorktreeDrawerContent` por
 *  compartir el mismo query key.
 *
 *  El componente sólo renderiza el contenido del panel abierto — el
 *  contenedor (fila `<tr colSpan>`, `<div>` bajo card, etc.) lo controla
 *  el caller. El caller también controla el toggle chevron y la mecánica
 *  de "1 solo abierto por tabla". */
export function CommitDetailAccordion({
  serviceSlug,
  worktreeLabel,
  currentSha,
  currentCommitFallback = null,
  refLabel,
  onOpenPlan,
  hideCurrentCommit = false,
  hideHistoryHeader = false,
}: CommitDetailAccordionProps) {
  const enabled = !!worktreeLabel;
  const query = useQuery({
    queryKey: [
      "mountRecentCommits",
      serviceSlug,
      worktreeLabel,
      DEFAULT_LIMIT,
    ],
    queryFn: async () =>
      (
        await mcp.get<MountRecentCommitsResponse>(
          `/api/management/services/${serviceSlug}/mount/recent_commits`,
          { params: { worktree: worktreeLabel, limit: DEFAULT_LIMIT } },
        )
      ).data,
    staleTime: COMMITS_STALE_MS,
    enabled,
    // El daemon `git_read` del sandbox tira 502/503 transitorios cuando el
    // host no responde (bug #2217). Reintentamos con backoff en 5xx; el resto
    // (401/403/404) se propaga inmediato.
    retry: (failureCount, err) => {
      if (failureCount >= 3) return false;
      const status =
        err instanceof AxiosError ? err.response?.status ?? 0 : 0;
      return status >= 500;
    },
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 30_000),
  });

  const isGitHostDown =
    query.error instanceof AxiosError &&
    (query.error.response?.status ?? 0) >= 500;

  const commits = query.data?.commits ?? [];
  const currentIdx = currentSha
    ? commits.findIndex(
        (c) => c.sha === currentSha || c.sha.startsWith(currentSha),
      )
    : -1;
  const currentFromQuery = currentIdx >= 0 ? commits[currentIdx] : null;
  const currentCommit = currentFromQuery ?? currentCommitFallback;
  const history = commits.filter((_, i) => i !== currentIdx);

  return (
    <div className="space-y-2 text-xs">
      {!hideCurrentCommit && currentCommit && (
        <CommitBlock
          commit={currentCommit}
          isCurrent
          onOpenPlan={onOpenPlan}
          serviceSlug={serviceSlug}
          worktreeLabel={worktreeLabel}
        />
      )}

      {enabled && query.isLoading && (
        <div className="flex items-center gap-2 text-default-500 py-1">
          <Spinner size="sm" />
          <span>Cargando commits…</span>
        </div>
      )}

      {query.error != null &&
        (isGitHostDown ? (
          <p className="text-default-500 italic py-1">
            Host git ↯ — sin historial disponible.
          </p>
        ) : (
          <ApiErrorMessage error={query.error} />
        ))}

      {enabled && query.isSuccess && commits.length === 0 && (
        <p className="text-default-500 italic py-1">
          Sin commits en{" "}
          {refLabel ? (
            <code className="font-mono">{refLabel}</code>
          ) : (
            "esta rama"
          )}
          .
        </p>
      )}

      {!enabled && !currentCommit && (
        <p className="text-default-500 italic py-1">
          Sin worktree en el sandbox para
          {refLabel ? (
            <>
              {" "}<code className="font-mono">{refLabel}</code>
            </>
          ) : (
            " esta ref"
          )}
          {" "}— no hay historial disponible.
        </p>
      )}

      {history.length > 0 && (
        <div>
          {!hideHistoryHeader && (
            <p className="text-[10px] font-semibold text-default-500 uppercase tracking-wide mb-1.5">
              Otros commits en la rama
            </p>
          )}
          <ul className="space-y-1">
            {history.map((c) => (
              <li key={c.sha}>
                <CommitBlock
                  commit={c}
                  onOpenPlan={onOpenPlan}
                  serviceSlug={serviceSlug}
                  worktreeLabel={worktreeLabel}
                />
              </li>
            ))}
          </ul>
        </div>
      )}

      {hideCurrentCommit &&
        enabled &&
        query.isSuccess &&
        commits.length > 0 &&
        history.length === 0 && (
          <p className="text-default-500 italic py-1">
            Sin otros commits en la rama.
          </p>
        )}
    </div>
  );
}

interface CommitBlockProps {
  commit: MountCommit;
  isCurrent?: boolean;
  onOpenPlan?: (planId: number, kind: PlanKind) => void;
  serviceSlug: string;
  worktreeLabel: string | null;
}

function CommitBlock({
  commit,
  isCurrent,
  onOpenPlan,
  serviceSlug,
  worktreeLabel,
}: CommitBlockProps) {
  const containerClass = isCurrent
    ? "border-primary-200 bg-primary-50/40"
    : "border-default-200 bg-content1";
  const linked = commit.linked_plan_ref ?? null;
  return (
    <CommitAttributionAccordion
      serviceSlug={serviceSlug}
      sha={commit.sha}
      worktree={worktreeLabel ?? undefined}
      onOpenPlan={onOpenPlan}
      className={containerClass}
    >
      <div className="space-y-1">
        <div className="flex items-baseline gap-2 flex-wrap">
          <code className="text-[11px] text-default-500">{commit.short}</code>
          <span className="text-foreground truncate flex-1 min-w-0">
            {commit.subject}
          </span>
          {isCurrent && (
            <Chip size="sm" color="primary" variant="flat">
              commit actual
            </Chip>
          )}
          {linked && (
            <PlanChip
              planId={linked.id}
              planKindHint={linked.kind}
              onOpen={onOpenPlan ? (id) => onOpenPlan(id, linked.kind) : undefined}
            />
          )}
        </div>
        <div className="text-[11px] text-default-400 flex items-center gap-1.5 flex-wrap">
          <GitCommit size={10} />
          <span>{commit.author_name}</span>
          <span>·</span>
          <AppTooltip
            variant="action"
            title={formatDateTime(commit.at)}
            placement="top"
          >
            <span className="cursor-help">{formatRelative(commit.at)}</span>
          </AppTooltip>
        </div>
      </div>
    </CommitAttributionAccordion>
  );
}
