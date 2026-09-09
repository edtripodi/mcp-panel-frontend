import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { AxiosError } from "axios";
import {
  AlertTriangle, CheckCircle2, ChevronDown, Copy, GitMerge, User,
} from "lucide-react";
import { useState } from "react";
import { mcp } from "../../../api/managementClient";
import { extractApiError } from "../../../api/extractApiError";
import type {
  MountCommitAttributionSource,
  MountCommitDetailResponse,
  PlanKind,
} from "../../../api/types";
import { PlanChip } from "../../Pipeline/components/PlanChip";
import { formatDateTime } from "../../Plans/utils/formatDateTime";
import { isGitHostUnavailable } from "../utils/gitHostError";

const DETAIL_STALE_MS = 60_000;

const SOURCE_LABEL: Record<Exclude<MountCommitAttributionSource, null>, string> = {
  feature_job: "Feature job",
  plan_event_fixed: "Bug marcado como resuelto",
  progress_entry: "Cierre manual (progress)",
  fix_job: "Fix job (bot)",
};

const SOURCE_COLOR: Record<
  Exclude<MountCommitAttributionSource, null>,
  "primary" | "success" | "warning" | "default"
> = {
  feature_job: "primary",
  plan_event_fixed: "success",
  progress_entry: "default",
  fix_job: "warning",
};

interface UseCommitDetailArgs {
  serviceSlug: string;
  sha: string;
  worktree: string;
  enabled: boolean;
}

function useCommitDetail({
  serviceSlug, sha, worktree, enabled,
}: UseCommitDetailArgs): UseQueryResult<MountCommitDetailResponse> {
  return useQuery({
    queryKey: ["mountCommitDetail", serviceSlug, worktree, sha],
    queryFn: async () =>
      (
        await mcp.get<MountCommitDetailResponse>(
          `/api/management/services/${serviceSlug}/mount/commits/${sha}`,
          { params: { worktree } },
        )
      ).data,
    enabled,
    staleTime: DETAIL_STALE_MS,
    refetchOnMount: false,
    retry: (failureCount, err) => {
      if (failureCount >= 2) return false;
      const status =
        err instanceof AxiosError ? err.response?.status ?? 0 : 0;
      return status >= 500;
    },
  });
}

export interface CommitAttributionAccordionProps {
  serviceSlug: string;
  /** SHA (7-40 hex). El servidor acepta corto o largo. */
  sha: string;
  /** Worktree del que leer el commit. Default `canonical`. */
  worktree?: string;
  /** Handler para abrir el modal de Plan/FR/Bug/Directive al clickear
   *  el PlanChip de attribution. Sin él el chip queda estático. */
  onOpenPlan?: (planId: number, kind: PlanKind) => void;
  /** Contenido del row siempre visible — actúa como trigger del acordeón.
   *  Típicamente `<code>{short}</code> + subject + meta`. */
  children: React.ReactNode;
  /** Clases extra sobre el container (border, bg — ej. `border-primary-200
   *  bg-primary-50/40` para destacar el "commit actual"). */
  className?: string;
  /** Arranca abierto. Default `false`. */
  defaultOpen?: boolean;
}

/** Row expandible que muestra el detalle rico de UN commit al abrir:
 *  attribution completa (source + plan + approved_by + closed_by) via
 *  `GET /services/{slug}/mount/commits/{sha}`. Fetch **lazy** (solo al
 *  abrir) para no fanoutear en listas largas.
 *
 *  El children se renderiza como trigger — el consumer decide qué mostrar
 *  siempre visible (SHA + subject + meta). Al abrir, el panel de detalle
 *  aparece inline debajo, empujando el flujo del contenedor padre. */
export function CommitAttributionAccordion({
  serviceSlug,
  sha,
  worktree = "canonical",
  onOpenPlan,
  children,
  className,
  defaultOpen = false,
}: CommitAttributionAccordionProps) {
  const [open, setOpen] = useState(defaultOpen);
  const query = useCommitDetail({ serviceSlug, sha, worktree, enabled: open });

  return (
    <div
      className={[
        "rounded-md border overflow-hidden transition-colors",
        className ?? "border-default-200 bg-content1",
      ].join(" ")}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        aria-expanded={open}
        className="w-full text-left flex items-start gap-2 p-2 hover:bg-default-50/60 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
      >
        <div className="flex-1 min-w-0">{children}</div>
        <ChevronDown
          size={14}
          className={[
            "flex-shrink-0 mt-0.5 text-default-400 transition-transform",
            open ? "rotate-180" : "",
          ].join(" ")}
        />
      </button>
      {open && (
        <div className="border-t border-divider bg-default-50/30 p-3">
          <CommitAttributionBody query={query} onOpenPlan={onOpenPlan} sha={sha} />
        </div>
      )}
    </div>
  );
}

export interface CommitAttributionBlockProps {
  serviceSlug: string;
  sha: string;
  worktree?: string;
  onOpenPlan?: (planId: number, kind: PlanKind) => void;
  /** Clases extra sobre el container. Default = borde neutro + content1. */
  className?: string;
  /** Renderiza el header del commit (SHA + subject + autor + fecha + parents).
   *  Default `true`. Poner en `false` cuando el caller ya muestra ese meta
   *  por otra vía (ej. `<dl>` del `CommitDrawerContent`) y solo se quiere el
   *  bloque de attribution para evitar duplicación. */
  showCommitMeta?: boolean;
}

/** Variante siempre-expandida del acordeón. No renderiza trigger ni chrome
 *  clickeable — sirve para embeber el detalle en drawers/paneles donde el
 *  commit ya está fijado por el contexto (ej. `CommitDrawerContent`). */
export function CommitAttributionBlock({
  serviceSlug,
  sha,
  worktree = "canonical",
  onOpenPlan,
  className,
  showCommitMeta = true,
}: CommitAttributionBlockProps) {
  const query = useCommitDetail({
    serviceSlug, sha, worktree, enabled: true,
  });
  return (
    <div
      className={[
        "rounded-md border p-3",
        className ?? "border-default-200 bg-content1",
      ].join(" ")}
    >
      <CommitAttributionBody
        query={query}
        onOpenPlan={onOpenPlan}
        sha={sha}
        showCommitMeta={showCommitMeta}
      />
    </div>
  );
}

function CommitAttributionBody({
  query,
  onOpenPlan,
  sha,
  showCommitMeta = true,
}: {
  query: UseQueryResult<MountCommitDetailResponse>;
  onOpenPlan?: (planId: number, kind: PlanKind) => void;
  sha: string;
  showCommitMeta?: boolean;
}) {
  if (query.isPending) {
    return (
      <div className="flex items-center justify-center py-4">
        <Spinner size="sm" />
      </div>
    );
  }
  if (query.isError) {
    return <CommitDetailError error={query.error} />;
  }
  if (!query.data) return null;
  return (
    <CommitDetailContent
      data={query.data}
      onOpenPlan={onOpenPlan}
      sha={sha}
      showCommitMeta={showCommitMeta}
    />
  );
}

function CommitDetailContent({
  data,
  onOpenPlan,
  sha,
  showCommitMeta,
}: {
  data: MountCommitDetailResponse;
  onOpenPlan?: (planId: number, kind: PlanKind) => void;
  sha: string;
  showCommitMeta: boolean;
}) {
  const { commit, attribution } = data;
  return (
    <div className="space-y-2 text-xs">
      {/* Tres renglones y no seis. Los tres consumers (fila de la matriz,
          acordeón del mount, picker de commits) ya muestran short SHA +
          subject + autor + "hace X" en el trigger que está justo arriba; lo
          que este bloque agrega es el SHA completo, el mail, la fecha
          absoluta y los parents. Repetir el resto estiraba la columna a 290px
          contra 76px de la de al lado — y la altura de la fila la fija la más
          alta. */}
      {showCommitMeta && (
        <div className="space-y-1 pb-2 border-b border-divider">
          <div className="flex items-center gap-x-2 gap-y-1 flex-wrap">
            <code className="text-[11px] font-mono text-default-700 break-all">
              {commit.sha}
            </code>
            <CopyButton value={commit.sha} />
            {commit.parents.length > 0 && (
              <span className="inline-flex items-center gap-1 flex-wrap">
                <GitMerge size={10} className="text-default-400" />
                <span className="text-[10px] uppercase font-semibold text-default-500 tracking-wide">
                  Parents
                </span>
                {commit.parents.map((p) => (
                  <code
                    key={p}
                    className="text-[10px] font-mono text-default-500 bg-default-100 px-1.5 py-0.5 rounded"
                    title={p}
                  >
                    {p.slice(0, 7)}
                  </code>
                ))}
              </span>
            )}
          </div>
          {/* El subject sí se repite: arriba va truncado a una línea y acá es
              el único lugar donde se lee entero. */}
          <p className="text-sm text-foreground break-words">
            {commit.subject}
          </p>
          <p className="flex items-center gap-1.5 flex-wrap text-[11px] text-default-500">
            <User size={10} className="flex-shrink-0" />
            <span>{commit.author_name}</span>
            <span className="text-default-400">
              &lt;{commit.author_email}&gt;
            </span>
            <span className="text-default-400">·</span>
            <span>{formatDateTime(commit.at)}</span>
          </p>
        </div>
      )}

      <AttributionSection
        attribution={attribution}
        onOpenPlan={onOpenPlan}
      />

      {sha && commit.short && !commit.sha.startsWith(sha) && (
        <p className="text-[10px] text-default-400 italic">
          Resuelto desde <code>{sha}</code>
        </p>
      )}
    </div>
  );
}

function AttributionSection({
  attribution,
  onOpenPlan,
}: {
  attribution: MountCommitDetailResponse["attribution"];
  onOpenPlan?: (planId: number, kind: PlanKind) => void;
}) {
  if (attribution.source == null) {
    return (
      <div className="rounded-md border border-default-200 bg-default-50 p-2 text-xs text-default-500 italic flex items-start gap-1.5">
        <AlertTriangle size={12} className="mt-0.5 flex-shrink-0" />
        <span>
          Commit fuera del pipeline (push manual). Sin Plan/FR/Bug asociado.
        </span>
      </div>
    );
  }

  const sourceLabel = SOURCE_LABEL[attribution.source];
  const sourceColor = SOURCE_COLOR[attribution.source];

  return (
    <div className="space-y-1.5">
      {/* Origen y Plan comparten renglón: son dos pares label-chip cortos y en
          líneas separadas dejaban media columna vacía a la derecha de cada uno.
          `flex-wrap` los baja solo si el título del plan no entra. */}
      <div className="flex items-center gap-x-2 gap-y-1 flex-wrap">
        <MetaLabel>Origen</MetaLabel>
        <Chip size="sm" color={sourceColor} variant="flat">
          {sourceLabel}
        </Chip>
        {attribution.feature_job_id != null && (
          <code className="text-[10px] text-default-500">
            #{attribution.feature_job_id}
          </code>
        )}
        {attribution.fix_job_id != null && (
          <code className="text-[10px] text-default-500">
            #{attribution.fix_job_id}
          </code>
        )}
        {attribution.plan && (
          <>
            <MetaLabel className="ml-1">Plan</MetaLabel>
            <PlanChip
              planId={attribution.plan.id}
              planKindHint={attribution.plan.kind}
              onOpen={
                onOpenPlan
                  ? (id) => onOpenPlan(id, attribution.plan!.kind)
                  : undefined
              }
            />
            <span className="text-[11px] text-default-500 truncate min-w-0">
              {attribution.plan.title}
            </span>
          </>
        )}
      </div>

      {/* Quién aprobó / quién cerró iban en una tarjeta con borde propio: 20px
          de padding y un renglón suelto para la fecha, por dos nombres. Es
          meta del bloque que ya está encuadrado, no una entidad aparte. */}
      {(attribution.approved_by || attribution.closed_by) && (
        <div className="flex items-center gap-x-3 gap-y-0.5 flex-wrap text-[11px]">
          {attribution.approved_by && (
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 size={11} className="text-success-600" />
              <span className="text-default-500">Aprobó merge:</span>
              <span className="text-foreground font-medium">
                {attribution.approved_by.name}
              </span>
            </span>
          )}
          {attribution.closed_by && (
            <span className="inline-flex items-center gap-1.5">
              <User size={11} className="text-default-500" />
              <span className="text-default-500">Cerró:</span>
              <span className="text-foreground font-medium">
                {attribution.closed_by.name}
              </span>
            </span>
          )}
          {attribution.event_at && (
            <span className="text-[10px] text-default-400">
              {formatDateTime(attribution.event_at)}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

function MetaLabel({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`text-[10px] uppercase font-semibold text-default-500 tracking-wide ${className}`}
    >
      {children}
    </span>
  );
}

function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        navigator.clipboard.writeText(value).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        });
      }}
      className="text-default-500 hover:text-foreground transition-colors flex-shrink-0"
      aria-label="Copiar SHA completo"
      title={copied ? "Copiado" : "Copiar SHA"}
    >
      {copied ? <CheckCircle2 size={12} /> : <Copy size={12} />}
    </button>
  );
}

function CommitDetailError({ error }: { error: unknown }) {
  if (isGitHostUnavailable(error)) {
    return (
      <div className="flex items-start gap-2 text-warning-700">
        <AlertTriangle size={14} className="mt-0.5 flex-shrink-0" />
        <p className="text-xs">Host git no responde — sin detalle disponible.</p>
      </div>
    );
  }
  const status =
    error instanceof AxiosError ? error.response?.status ?? 0 : 0;
  if (status === 404) {
    return (
      <p className="text-xs text-default-500 italic">
        Commit no encontrado en el worktree.
      </p>
    );
  }
  return (
    <p className="text-xs text-danger">{extractApiError(error).message}</p>
  );
}
