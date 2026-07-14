import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { useMemo, useState } from "react";
import { AUTO_FIXER_DEV_ID } from "../../../../api/constants";
import { mcp } from "../../../../api/managementClient";
import type {
  FrontendProjectLite,
  LocalDev,
  PlanPipelineState,
  ProgressEntry,
  ScopeType,
} from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { CopyButton } from "../../../../components/CopyButton";
import { DevName, resolveDevLabel } from "../../../../components/DevName";
import { MarkdownView } from "../../../../components/MarkdownView";
import { formatDateTime } from "../../utils/formatDateTime";
import { buildGitRepoUrls, type GitRepoUrls } from "../../utils/gitRepoUrl";
import { PlanResolutionActions } from "./PlanResolutionActions";

/** Shape mínimo del detail de service (`GET /api/management/services/{slug}`).
 *  Del payload completo solo consumimos `provisioning.git_remote_url` para
 *  resolver el URL del repo (FR #1591). Tipar la respuesta entera sería
 *  ruido (127KB con endpoints inline). */
interface ServiceDetailForRepoUrl {
  provisioning?: { git_remote_url?: string | null } | null;
}

export interface PlanProgressTabProps {
  /** Array crudo del `PlanFull.progress` — puede llegar `undefined` si el
   *  backend todavía no expone el campo (rollout aditivo). */
  progress: ProgressEntry[] | undefined;
  /** Scope del plan padre — usado para resolver el repo git donde viven los
   *  commits atribuidos (FR #1591). Backends `service` bajan a
   *  `provisioning.git_remote_url`; FEs a `list_frontend_projects.repo_path`.
   *  `cross`/`global` no resuelven — los chips quedan sin link. */
  scopeType: ScopeType | string;
  scopeId: string;
  /** Estado del pipeline del plan. Si está presente, la tab arranca con el
   *  bloque de acciones humanas arriba del histórico narrativo. */
  pipeline?: PlanPipelineState | null;
  /** Callback opcional del contenedor (típicamente PlansModal) para cerrar
   *  el modal cuando el usuario termina una acción. */
  onClose?: () => void;
}

export function PlanProgressTab(
  { progress, scopeType, scopeId, pipeline, onClose }: PlanProgressTabProps,
) {
  const { data: devsList, isLoading: devsLoading, error: devsError } = useQuery({
    queryKey: ["getListarDevsResolver"],
    queryFn: async () => (
      await mcp.get<LocalDev[]>("/api/management/devs")
    ).data,
    staleTime: 5 * 60 * 1000,
  });

  const devsById = useMemo(() => {
    const map = new Map<number, LocalDev>();
    for (const d of devsList ?? []) {
      if (d) map.set(d.id, d);
    }
    return map;
  }, [devsList]);

  const sorted = useMemo(() => {
    if (!progress || progress.length === 0) return [];
    return [...progress].sort((a, b) => a.id - b.id);
  }, [progress]);

  const hasGitEntries = useMemo(
    () => sorted.some((e) => e.git_branch != null || e.git_head_sha != null),
    [sorted],
  );
  const isFrontendProjectScope = scopeType === "frontend_project";
  const isServiceScope = scopeType === "service";

  // FE case: lite endpoint, ~cientos de bytes. Cacheado largo — el catálogo
  // FE cambia raro.
  const { data: fpList } = useQuery({
    queryKey: ["getListarFrontendProjectsForRepoUrl"],
    queryFn: async () => (
      await mcp.get<FrontendProjectLite[]>(
        "/api/management/frontend_projects",
      )
    ).data,
    staleTime: 30 * 60 * 1000,
    enabled: hasGitEntries && isFrontendProjectScope,
  });

  // Service case: detail heavy (dumps endpoints inline) porque `list_services`
  // no expone `provisioning.git_remote_url`. Cacheado 30min y sólo se dispara
  // cuando efectivamente hay entries con git para linkear.
  const { data: serviceDetail } = useQuery({
    queryKey: ["getServiceForRepoUrl", scopeId],
    queryFn: async () => (
      await mcp.get<ServiceDetailForRepoUrl>(
        `/api/management/services/${scopeId}`,
      )
    ).data,
    staleTime: 30 * 60 * 1000,
    enabled: hasGitEntries && isServiceScope,
  });

  const repoUrls: GitRepoUrls | null = useMemo(() => {
    if (!hasGitEntries) return null;
    if (isFrontendProjectScope) {
      const fp = (fpList ?? []).filter(Boolean).find((f) => f.slug === scopeId);
      return buildGitRepoUrls(fp?.repo_path);
    }
    if (isServiceScope) {
      return buildGitRepoUrls(
        serviceDetail?.provisioning?.git_remote_url,
      );
    }
    return null;
  }, [
    hasGitEntries, isFrontendProjectScope, isServiceScope,
    fpList, serviceDetail, scopeId,
  ]);

  // Trackeamos ids COLAPSADOS (invertido) para que las entradas nuevas
  // aparezcan expandidas por default sin necesidad de sincronizar el set
  // cuando el array crece.
  const [collapsedIds, setCollapsedIds] = useState<Set<number>>(new Set());

  const toggle = (id: number) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  if (devsLoading) return <Spinner size="sm" label="Cargando resoluciones…" />;
  if (devsError) return <ApiErrorMessage error={devsError} />;

  const actionsBlock = pipeline
    ? <PlanResolutionActions pipeline={pipeline} onClose={onClose} />
    : null;

  if (sorted.length === 0) {
    return (
      <div className="space-y-4">
        {actionsBlock}
        <p className="text-default-500">
          Este plan todavía no tiene resoluciones registradas.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {actionsBlock}
      <div className="flex justify-end">
        <CopyButton
          text={buildProgressText(sorted, devsById)}
          label="Copiar resoluciones"
          tooltip="Copiar todas las resoluciones como markdown"
        />
      </div>
      <ol className="space-y-4">
        {sorted.map((entry) => (
          <ProgressEntryItem
            key={entry.id}
            entry={entry}
            devsById={devsById}
            repoUrls={repoUrls}
            isOpen={!collapsedIds.has(entry.id)}
            onToggle={() => toggle(entry.id)}
          />
        ))}
      </ol>
    </div>
  );
}

function buildProgressText(
  entries: ProgressEntry[],
  devsById: Map<number, LocalDev>,
): string {
  return entries.map((e) => {
    const visibility = e.visibility === "internal" ? "Interno" : "Público";
    const { label, isBot } = resolveDevLabel({
      devId: e.author_dev_id,
      devsById,
    });
    const author = isBot ? `🤖 ${label}` : label;
    const date = formatDateTime(e.created_at);
    const blocks: string[] = [
      `### Resolución #${e.id} — ${visibility} — ${author} — ${date}`,
      e.body_md?.trim() || "_(Resolución sin contenido escrito)_",
    ];
    const git: string[] = [];
    if (e.git_branch) git.push(`Rama: ${e.git_branch}`);
    if (e.git_head_sha) git.push(`SHA: ${e.git_head_sha.slice(0, 7)}`);
    if (git.length) blocks.push(git.join(" · "));
    return blocks.join("\n\n");
  }).join("\n\n---\n\n");
}

interface ProgressEntryItemProps {
  entry: ProgressEntry;
  devsById: Map<number, LocalDev>;
  /** Resuelto por el padre. `null` cuando el scope del plan no tiene repo
   *  declarado (cross/global) o el catálogo no lo expone — los chips se
   *  renderizan sin link (regla 14 backward-compat). */
  repoUrls: GitRepoUrls | null;
  isOpen: boolean;
  onToggle: () => void;
}

/** Deriva un título corto del `body_md` mirando la primera línea. Stripea
 *  cualquier prefijo de heading markdown (`#`, `##`, …). Devuelve string
 *  vacío si el body es null/vacío para que el header no renderice el slot. */
function extractTitle(bodyMd: string | null | undefined): string {
  if (!bodyMd) return "";
  const firstLine = bodyMd.split("\n", 1)[0] ?? "";
  return firstLine.replace(/^#+\s*/, "").trim();
}

function ProgressEntryItem({
  entry,
  devsById,
  repoUrls,
  isOpen,
  onToggle,
}: ProgressEntryItemProps) {
  const isInternal = entry.visibility === "internal";
  const isBot = entry.author_dev_id === AUTO_FIXER_DEV_ID;
  const hasGitInfo = entry.git_branch != null || entry.git_head_sha != null;
  const title = extractTitle(entry.body_md);

  const wrapperClass = isInternal
    ? "border-l-2 border-warning-300 bg-warning-50/40 pl-4 py-2 rounded-r"
    : "border-l-2 border-success-300 pl-4 py-2";
  const contentId = `progress-content-${entry.id}`;

  return (
    <li className={wrapperClass}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        aria-controls={contentId}
        className="flex w-full flex-wrap items-center gap-2 text-left"
      >
        <ChevronDown
          size={14}
          className={
            "text-default-500 transition-transform " + (
              isOpen ? "rotate-0" : "-rotate-90"
            )
          }
          aria-hidden
        />
        <Chip
          size="sm"
          variant="flat"
          color={isInternal ? "warning" : "success"}
        >
          {isInternal ? "Interno" : "Público"}
        </Chip>
        {isBot ? (
          <Chip size="sm" variant="flat" color="secondary">
            🤖 Auto-fixer
          </Chip>
        ) : (
          <span className="text-xs text-default-700">
            <DevName devId={entry.author_dev_id} devsById={devsById} />
          </span>
        )}
        {title && (
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
            {title}
          </span>
        )}
        <span className="text-xs text-default-500">
          {formatDateTime(entry.created_at)}
        </span>
      </button>

      {isOpen && (
        <div id={contentId}>
          <div className="mt-2">
            {entry.body_md?.trim() ? (
              <MarkdownView source={entry.body_md} />
            ) : (
              <p className="text-sm text-default-500">
                Resolución sin contenido escrito.
              </p>
            )}
          </div>

          {hasGitInfo && (
            <div className="flex flex-wrap gap-2 mt-2 text-xs">
              {entry.git_branch && (
                <GitRefChip
                  href={repoUrls?.branchUrl(entry.git_branch) ?? null}
                  title={repoUrls
                    ? `Abrir rama en ${repoUrls.base}`
                    : undefined}
                >
                  Rama:{" "}
                  <span className="font-mono">{entry.git_branch}</span>
                </GitRefChip>
              )}
              {entry.git_head_sha && (
                <GitRefChip
                  href={repoUrls?.commitUrl(entry.git_head_sha) ?? null}
                  title={repoUrls
                    ? `Abrir commit en ${repoUrls.base}`
                    : undefined}
                >
                  SHA:{" "}
                  <span className="font-mono">
                    {entry.git_head_sha.slice(0, 7)}
                  </span>
                </GitRefChip>
              )}
            </div>
          )}
        </div>
      )}
    </li>
  );
}

interface GitRefChipProps {
  /** URL destino en el hosting git. `null` renderiza el chip sin link (fallback
   *  cuando el catálogo no tiene URL — regla 14 backward-compat). */
  href: string | null;
  title?: string;
  children: React.ReactNode;
}

/** Chip informativo que se convierte en `<a>` cuando hay URL del repo. Usa la
 *  misma paleta que los chips originales para no romper la lectura visual;
 *  cuando linkea, agrega hover underline como afordancia. */
function GitRefChip({ href, title, children }: GitRefChipProps) {
  if (href) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        title={title}
        className="inline-block hover:underline"
      >
        <Chip size="sm" variant="flat" color="primary">
          {children}
        </Chip>
      </a>
    );
  }
  return (
    <Chip size="sm" variant="flat">
      {children}
    </Chip>
  );
}
