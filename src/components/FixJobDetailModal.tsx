import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Modal, ModalContent } from "@heroui/modal";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import {
  ChevronDown, ChevronUp, ExternalLink, GitBranch, GitCommitHorizontal,
  RotateCw, X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { mcp } from "../api/managementClient";
import type {
  FixJob, FixJobOutcome, FixJobPhase, FixJobStatus, PlanEvent, PlanFull,
} from "../api/types";
import { formatUsd } from "../pages/Metrics/utils/formatDuration";
import { formatDateTime } from "../pages/Plans/utils/formatDateTime";
import { ApiErrorMessage } from "./ApiErrorMessage";
import { AppTooltip } from "./ChartTooltipCard";
import { CopyButton } from "./CopyButton";
import { FixJobCostDonut } from "./FixJobCostDonut";
import { FixJobLastErrorBanner } from "./FixJobLastErrorBanner";
import { FixJobDiffChart } from "./FixJobDiffChart";
import { FixJobPhaseMetricsChart } from "./FixJobPhaseMetricsChart";
import { FixJobPhaseDetail, FixJobPipeline, phaseLabel } from "./FixJobPipeline";
import { MarkdownView } from "./MarkdownView";
import { PlanEventPayload } from "./PlanEventPayload";

const TOKEN_FMT = new Intl.NumberFormat("es-AR");

function fmtTokens(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "Tokens no informados";
  return TOKEN_FMT.format(v);
}

function fmtCost(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "Costo no informado";
  return formatUsd(v);
}

function buildPhaseClipboardText(phase: FixJobPhase): string {
  const heading = `# ${phaseLabel(phase.phase)}`;
  const promptBody = phase.input_md?.trim()
    ? phase.input_md
    : "_(prompt no registrado para esta fase)_";
  const resultBody = phase.result_md?.trim()
    ? phase.result_md
    : "_(sin resultado escrito)_";
  return [
    heading,
    "## Prompt",
    promptBody,
    "## Resultado",
    resultBody,
  ].join("\n\n");
}

const OUTCOME_LABEL: Record<FixJobOutcome, string> = {
  fixed: "Resuelto",
  no_fix_needed: "Sin fix necesario",
  needs_human: "Necesita humano",
  merged: "Mergeado",
};

const OUTCOME_COLOR: Record<
  FixJobOutcome,
  "default" | "success" | "warning" | "danger"
> = {
  fixed: "success",
  merged: "success",
  no_fix_needed: "default",
  needs_human: "warning",
};

const STATUS_LABEL: Record<FixJobStatus, string> = {
  queued: "En cola",
  running: "Ejecutando",
  verifying: "Verificando",
  pushed: "Pushed",
  failed: "Falló",
  abandoned: "Abandonado",
};

const STATUS_COLOR: Record<
  FixJobStatus,
  "default" | "primary" | "success" | "warning" | "danger"
> = {
  queued: "default",
  running: "primary",
  verifying: "primary",
  pushed: "success",
  failed: "danger",
  abandoned: "default",
};

const TIMELINE_KIND_LABEL: Record<string, string> = {
  created: "Bug reportado",
  fix_job_queued: "Encolado para el bot",
  autofix_claimed: "Bot tomó el bug",
  started_work: "Bot empezó a trabajar",
  comment: "Avance del bot",
  answered: "Bot respondió",
  need_human: "Bot se trabó",
  ready_review: "Listo para revisar",
  fixed: "Cerrado como fixeado",
  status_changed: "Cambio de estado",
};

const TIMELINE_KIND_COLOR: Record<
  string,
  "default" | "primary" | "secondary" | "success" | "warning" | "danger"
> = {
  created: "default",
  fix_job_queued: "default",
  autofix_claimed: "secondary",
  started_work: "primary",
  comment: "default",
  answered: "warning",
  need_human: "danger",
  ready_review: "warning",
  fixed: "success",
  status_changed: "primary",
};

const TIMELINE_KINDS = new Set<string>(Object.keys(TIMELINE_KIND_LABEL));

interface ChartCardProps {
  title: string;
  children: ReactNode;
}

function ChartCard({ title, children }: ChartCardProps) {
  return (
    <div className="bg-content1 border border-default-200 rounded-md p-3 space-y-2">
      <p className="text-[10px] font-semibold text-default-500 uppercase tracking-wide">
        {title}
      </p>
      {children}
    </div>
  );
}

interface CollapsibleSectionProps {
  title: string;
  isOpen: boolean;
  onToggle: () => void;
  children: ReactNode;
  /** Contenido extra al lado del título (típicamente totales/chips que conviene
   *  ver aún con el body colapsado). */
  headerAside?: ReactNode;
  ariaLabel?: string;
}

function CollapsibleSection({
  title, isOpen, onToggle, children, headerAside, ariaLabel,
}: CollapsibleSectionProps) {
  return (
    <section className="bg-default-50 rounded-md overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        aria-label={ariaLabel ?? `${isOpen ? "Colapsar" : "Expandir"} ${title}`}
        className="w-full flex items-center justify-between gap-3 px-3 py-2 hover:bg-default-100 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
      >
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 min-w-0 flex-1">
          <p className="text-[10px] font-semibold text-default-500 uppercase tracking-wide flex-shrink-0">
            {title}
          </p>
          {headerAside}
        </div>
        {isOpen
          ? <ChevronUp size={14} className="text-default-400 flex-shrink-0" />
          : <ChevronDown size={14} className="text-default-400 flex-shrink-0" />}
      </button>
      {isOpen && (
        <div className="px-3 pb-3 pt-1">
          {children}
        </div>
      )}
    </section>
  );
}

export interface FixJobDetailModalProps {
  job: FixJob | null;
  onClose: () => void;
  /** Opcional: si está, se llama al pedir abrir el bug subyacente desde el
   *  header del modal. La página contenedora decide qué hacer (típicamente
   *  cerrar este modal y abrir el de detail del bug). */
  onOpenBug?: (planId: number) => void;
  /** Opcional: si está, se muestra el CTA "Reencolar" (banner + header). La
   *  página contenedora resuelve el `PlanFull` para abrir el modal de
   *  re-encolado. El gateo por capability `reopen_bug` corre en el caller. */
  onRequeueBug?: (planId: number) => void;
}

/** Modal full-screen del detalle de un FixJob. Layout 2-col en desktop:
 *  contenido textual a la izquierda (scrolleable) + gráficos sticky a la
 *  derecha que cambian con IntersectionObserver según qué section del texto
 *  está visible. En mobile colapsa a single-col con los charts inline. */
export function FixJobDetailModal({
  job, onClose, onOpenBug, onRequeueBug,
}: FixJobDetailModalProps) {
  const isOpen = job !== null;
  const jobId = job?.id ?? null;
  const planId = job?.plan_id ?? null;

  const [bugBodyOpen, setBugBodyOpen] = useState(false);
  const [selectedPhase, setSelectedPhase] = useState<FixJobPhase | null>(null);
  const [hoveredPhase, setHoveredPhase] = useState<string | null>(null);
  const [openSections, setOpenSections] = useState({
    cost: true,
    timeline: true,
    pipeline: true,
  });
  const toggleSection = (key: keyof typeof openSections) =>
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  const scrollRef = useRef<HTMLDivElement>(null);

  const detailQuery = useQuery({
    queryKey: ["getFixJobDetail", jobId],
    queryFn: async () => (
      await mcp.get<FixJob>(`/api/management/fix_jobs/${jobId}`)
    ).data,
    enabled: isOpen && jobId != null,
    staleTime: 60_000,
  });
  const planDetailQuery = useQuery({
    queryKey: ["getPlanDetailForFixJob", planId],
    queryFn: async () => (
      await mcp.get<PlanFull>(`/api/management/plans/${planId}`)
    ).data,
    enabled: isOpen && planId != null,
    staleTime: 60_000,
  });
  const planEventsQuery = useQuery({
    queryKey: ["getListarPlanEvents", planId],
    queryFn: async () => (
      await mcp.get<PlanEvent[]>(`/api/management/plans/${planId}/events`)
    ).data,
    enabled: isOpen && planId != null,
    staleTime: 60_000,
  });

  const enrichedJob = detailQuery.data ?? job;
  const diffStat = enrichedJob?.diff_stat ?? null;
  const costSummary = enrichedJob?.cost_summary ?? null;
  const rounds = enrichedJob?.rounds;
  const phases = enrichedJob?.phases;
  const planTitle = planDetailQuery.data?.title;
  const planBody = planDetailQuery.data?.body_md;

  const timeline = useMemo<PlanEvent[]>(() => {
    const events = (planEventsQuery.data ?? []).filter(Boolean);
    return events
      .filter((e) => TIMELINE_KINDS.has(e.kind))
      .sort((a, b) => (
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      ));
  }, [planEventsQuery.data]);

  const cleanPhases = useMemo(
    () => (phases ?? []).filter((p) => p && typeof p.id === "number"),
    [phases],
  );

  // Reset state cuando cambia de job (evita "flash" del estado anterior).
  useEffect(() => {
    if (!isOpen) return;
    setBugBodyOpen(false);
    setSelectedPhase(null);
    setHoveredPhase(null);
    setOpenSections({ cost: true, timeline: true, pipeline: true });
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [isOpen, jobId]);

  // Mientras el modal esté abierto, congelamos cualquier scroll interno de
  // la app debajo. HeroUI bloquea el scroll de `body`, pero las listas
  // internas (típicamente `.overflow-y-auto` de las tabs/panels) siguen
  // mostrando scrollbar detrás del backdrop semi-transparente y captando
  // wheel events. Walk-eamos los descendientes de `#root`, los marcamos
  // `overflow: hidden` y restauramos al cerrar (sin perder scrollTop).
  useEffect(() => {
    if (!isOpen) return;
    const root = document.getElementById("root");
    if (!root) return;

    const locked: { el: HTMLElement; prev: string }[] = [];
    locked.push({ el: root, prev: root.style.overflow });
    root.style.overflow = "hidden";
    root.querySelectorAll<HTMLElement>(
      ".overflow-y-auto, .overflow-auto, .overflow-y-scroll",
    ).forEach((el) => {
      locked.push({ el, prev: el.style.overflowY });
      el.style.overflowY = "hidden";
    });

    return () => {
      for (const { el, prev } of locked) {
        if (el === root) el.style.overflow = prev;
        else el.style.overflowY = prev;
      }
    };
  }, [isOpen]);

  if (!isOpen || !job) {
    return (
      <Modal isOpen={false} onClose={onClose} size="5xl">
        <ModalContent>{null}</ModalContent>
      </Modal>
    );
  }

  const outcomeLabel = job.outcome
    ? (OUTCOME_LABEL[job.outcome] ?? job.outcome)
    : null;
  const outcomeColor = job.outcome ? OUTCOME_COLOR[job.outcome] : "default";
  const statusLabel = STATUS_LABEL[job.status] ?? job.status;
  const statusColor = STATUS_COLOR[job.status] ?? "default";
  const shortSha = job.result_commit ? job.result_commit.slice(0, 7) : null;
  const detailsLoading = detailQuery.isLoading
    || planDetailQuery.isLoading
    || planEventsQuery.isLoading;
  const detailsError = detailQuery.error
    ?? planDetailQuery.error
    ?? planEventsQuery.error;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="5xl"
      scrollBehavior="inside"
      hideCloseButton
      // Excepción a regla 8: override puntual del tamaño del modal para que
      // ocupe 90vw × 90vh (más grande que `5xl` default, sin llegar al `full`
      // que es 100vw/100vh). Justificado por el requerimiento del modal de
      // detalle de fix_job — necesita espacio para 2 columnas + 3 charts.
      // `wrapper` se setea con overflow-y oculto: HeroUI ya pone
      // `overflow-x-auto`, lo que por la regla de "overflow propagation" del
      // CSS spec hace que `overflow-y` se compute como `auto`, generando un
      // scroll vertical residual (~20px) de página completa que se ve detrás
      // del modal. Forzamos `hidden` para clavar el wrapper.
      classNames={{
        base: "max-w-[90vw] w-[90vw] max-h-[90vh] h-[90vh] my-auto",
        wrapper: "overflow-y-hidden",
      }}
    >
      <ModalContent className="flex flex-col overflow-hidden">
        <header className="flex flex-wrap items-center gap-2 px-4 md:px-6 py-3 border-b border-divider flex-shrink-0">
          <code className="text-xs text-default-500">job #{job.id}</code>
          {onOpenBug ? (
            <button
              type="button"
              onClick={() => onOpenBug(job.plan_id)}
              className="text-xs text-primary hover:underline"
              aria-label={`Abrir bug #${job.plan_id}`}
            >
              <code>bug #{job.plan_id}</code>
            </button>
          ) : (
            <code className="text-xs text-default-500">
              bug #{job.plan_id}
            </code>
          )}
          <Chip size="sm" variant="flat" color={statusColor}>
            {statusLabel}
          </Chip>
          {outcomeLabel && (
            <Chip size="sm" variant="bordered" color={outcomeColor}>
              {outcomeLabel}
            </Chip>
          )}
          <Chip size="sm" variant="flat" color="default">
            <code className="text-xs">{job.service_slug}</code>
          </Chip>
          {job.result_branch && (
            <AppTooltip variant="action" title={job.result_commit ?? job.result_branch}>
              <span className="flex items-center gap-1 text-xs text-default-600">
                <GitBranch size={12} className="text-default-400" />
                <code className="truncate max-w-[180px]">
                  {job.result_branch}
                </code>
                {shortSha && (
                  <>
                    <GitCommitHorizontal
                      size={12}
                      className="text-default-400"
                    />
                    <code>{shortSha}</code>
                  </>
                )}
              </span>
            </AppTooltip>
          )}
          <div className="ml-auto flex items-center gap-2">
            {onRequeueBug && (job.last_error || job.status === "failed") && (
              <AppTooltip variant="action" title="Reencolar corrida fallida (requiere reopen_bug).">
                <Button
                  size="sm"
                  variant="flat"
                  color="warning"
                  startContent={<RotateCw size={14} />}
                  onPress={() => onRequeueBug(job.plan_id)}
                >
                  Reencolar
                </Button>
              </AppTooltip>
            )}
            <Button
              size="sm"
              variant="light"
              onPress={onClose}
              aria-label="Cerrar detalle del fix_job"
            >
              Cerrar
            </Button>
          </div>
        </header>

        {/* Layout 2:3 (left:right) en md+: la izquierda scrollea, la derecha
            queda fija con los 3 charts apilados. En mobile colapsa a una sola
            columna y todo el viewport scrollea naturalmente. Deliberadamente
            fuera de la convención 4/8/12 del proyecto para honrar la
            proporción exacta pedida (texto/gráficos). */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          <main className="relative md:flex-[2] min-w-0 overflow-hidden flex flex-col">
            <div
              ref={scrollRef}
              className="flex-1 overflow-y-auto overscroll-contain px-4 md:px-6 py-4 space-y-4"
            >
              {detailsLoading && (
                <div className="bg-default-50 rounded-md p-3">
                  <Spinner size="sm" label="Cargando detalle…" />
                </div>
              )}
              {detailsError && (
                <ApiErrorMessage error={detailsError} variant="inline" />
              )}

              {enrichedJob?.last_error && (
                <FixJobLastErrorBanner
                  lastError={enrichedJob.last_error}
                  onRequeue={
                    onRequeueBug ? () => onRequeueBug(job.plan_id) : undefined
                  }
                />
              )}

              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-default-600 bg-default-50 rounded-md p-3">
                {job.picked_at && (
                  <span>
                    <span className="text-default-400">Iniciado:</span>{" "}
                    {formatDateTime(job.picked_at)}
                  </span>
                )}
                {job.finished_at && (
                  <span>
                    <span className="text-default-400">Terminado:</span>{" "}
                    {formatDateTime(job.finished_at)}
                  </span>
                )}
                {!job.picked_at && !job.finished_at && (
                  <span className="text-default-500">
                    Corrida sin marca temporal todavía.
                  </span>
                )}
              </div>

              <CollapsibleSection
                title="Costo total de la corrida"
                isOpen={openSections.cost}
                onToggle={() => toggleSection("cost")}
                headerAside={costSummary ? (
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-xs text-default-500">
                    <span className="text-sm font-semibold text-foreground">
                      {fmtCost(costSummary.total_cost_usd)}
                    </span>
                    <span>
                      {fmtTokens(costSummary.total_input_tokens)} tok entrada
                      {" · "}
                      {fmtTokens(costSummary.total_output_tokens)} tok salida
                    </span>
                  </div>
                ) : null}
              >
                {(() => {
                  if (!costSummary) {
                    return (
                      <p className="text-xs text-default-500">
                        Costo de la corrida no disponible (registro previo al
                        tracking de métricas por fase).
                      </p>
                    );
                  }
                  const byPhase = Object.entries(costSummary.by_phase ?? {});
                  if (byPhase.length === 0) {
                    return (
                      <p className="text-xs text-default-500">
                        Sin desglose por fase disponible para esta corrida.
                      </p>
                    );
                  }
                  return (
                    <div className="flex flex-wrap gap-1.5">
                      {byPhase.map(([phase, entry]) => (
                        <Chip
                          key={phase}
                          size="sm"
                          variant="flat"
                          color="default"
                        >
                          <code className="text-xs">{phase}</code>
                          {" "}· {fmtCost(entry?.cost_usd)}
                          {entry?.count != null && entry.count > 1
                            ? ` (×${entry.count})`
                            : ""}
                        </Chip>
                      ))}
                    </div>
                  );
                })()}
              </CollapsibleSection>

              {planTitle && (
                <section
                  className="bg-default-50 rounded-md p-3 space-y-2"
                  aria-label="Bug subyacente"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex flex-col min-w-0">
                      <p className="text-[10px] font-semibold text-default-500 uppercase tracking-wide">
                        Bug que intentó arreglar
                      </p>
                      <p className="text-sm font-medium text-default-800 break-words">
                        {planTitle}
                      </p>
                    </div>
                    {planBody && (
                      <Button
                        size="sm"
                        variant="light"
                        startContent={
                          bugBodyOpen
                            ? <ChevronUp size={14} />
                            : <ChevronDown size={14} />
                        }
                        onPress={() => setBugBodyOpen((v) => !v)}
                      >
                        {bugBodyOpen ? "Ocultar" : "Ver descripción"}
                      </Button>
                    )}
                  </div>
                  {bugBodyOpen && planBody && (
                    <div className="border-t border-default-200 pt-2 text-xs">
                      <MarkdownView source={planBody} />
                    </div>
                  )}
                </section>
              )}

              {timeline.length > 0 && (
                <CollapsibleSection
                  title="Timeline del bot"
                  isOpen={openSections.timeline}
                  onToggle={() => toggleSection("timeline")}
                  headerAside={
                    <span className="text-[11px] text-default-500 tabular-nums">
                      {timeline.length} evento{timeline.length === 1 ? "" : "s"}
                    </span>
                  }
                >
                  <ol className="space-y-1.5">
                    {timeline.map((e) => {
                      const label = TIMELINE_KIND_LABEL[e.kind] ?? e.kind;
                      const color = TIMELINE_KIND_COLOR[e.kind] ?? "default";
                      const hasPayload = e.payload_json
                        && Object.keys(e.payload_json).length > 0;
                      return (
                        <li
                          key={e.id}
                          className="border-l-2 border-default-200 pl-2.5 py-0.5"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Chip size="sm" variant="flat" color={color}>
                              {label}
                            </Chip>
                            <span className="text-[11px] text-default-500">
                              {formatDateTime(e.created_at)}
                            </span>
                          </div>
                          {hasPayload && e.payload_json && (
                            <PlanEventPayload
                              kind={e.kind}
                              payload={e.payload_json}
                              omitUnknownPayload
                            />
                          )}
                        </li>
                      );
                    })}
                  </ol>
                </CollapsibleSection>
              )}

              {detailQuery.data && (
                <CollapsibleSection
                  title="Pipeline del bot"
                  isOpen={openSections.pipeline}
                  onToggle={() => toggleSection("pipeline")}
                  headerAside={cleanPhases.length > 0 ? (
                    <span className="text-[11px] text-default-500 tabular-nums">
                      {cleanPhases.length} fase{cleanPhases.length === 1 ? "" : "s"}
                    </span>
                  ) : null}
                >
                  <FixJobPipeline
                    jobId={job.id}
                    rounds={rounds}
                    phases={phases}
                    showMetricsBar={false}
                    onSelectPhase={setSelectedPhase}
                    hoveredPhase={hoveredPhase}
                    onHoverPhase={setHoveredPhase}
                  />
                </CollapsibleSection>
              )}

              {diffStat && (
                <section
                  className="bg-default-50 rounded-md p-3 space-y-2"
                  aria-label="Cambios del fix"
                >
                  <p className="text-[10px] font-semibold text-default-500 uppercase tracking-wide">
                    Cambios del fix
                  </p>
                  {diffStat.commit_subject && (
                    <p className="text-xs text-default-700 font-medium break-words">
                      {diffStat.commit_subject}
                    </p>
                  )}
                  {(diffStat.head_sha || diffStat.base_sha) && (
                    <p className="text-[11px] text-default-500">
                      {diffStat.base_sha && (
                        <>
                          base <code>{diffStat.base_sha.slice(0, 7)}</code>
                        </>
                      )}
                      {diffStat.base_sha && diffStat.head_sha && " → "}
                      {diffStat.head_sha && (
                        <>
                          head <code>{diffStat.head_sha.slice(0, 7)}</code>
                        </>
                      )}
                    </p>
                  )}
                </section>
              )}

              {!diffStat && enrichedJob && !detailsLoading && !detailsError && (
                <p className="text-xs text-default-500 bg-default-50 rounded-md p-3">
                  {job.outcome === "needs_human"
                    ? "El bot decidió que esta corrida necesita intervención humana — no se generó diff."
                    : job.outcome === "no_fix_needed"
                      ? "El bot concluyó que no hacía falta fix — no se generó diff."
                      : job.status === "queued" || job.status === "running"
                        ? "Corrida aún en curso — el diff aparecerá cuando el bot termine."
                        : "Esta corrida no produjo un diff."}
                </p>
              )}
            </div>
            {selectedPhase && (
              <div
                className="absolute inset-0 z-10 bg-content1 flex flex-col"
                role="dialog"
                aria-label={`Detalle de la fase ${phaseLabel(selectedPhase.phase)}`}
              >
                <header className="flex items-center justify-between gap-2 px-4 md:px-6 py-3 border-b border-divider flex-shrink-0">
                  <div className="flex items-baseline gap-2 min-w-0">
                    <p className="text-[10px] font-semibold text-default-500 uppercase tracking-wide flex-shrink-0">
                      Detalle de fase
                    </p>
                    <p className="text-sm font-medium text-default-800 truncate">
                      {phaseLabel(selectedPhase.phase)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <CopyButton
                      text={buildPhaseClipboardText(selectedPhase)}
                      ariaLabel="Copiar prompt y resultado de la fase"
                      tooltip="Copiar prompt + resultado al portapapeles"
                      variant="light"
                    />
                    <Button
                      size="sm"
                      variant="light"
                      isIconOnly
                      onPress={() => setSelectedPhase(null)}
                      aria-label="Cerrar detalle de la fase"
                    >
                      <X size={16} />
                    </Button>
                  </div>
                </header>
                <div className="flex-1 overflow-y-auto overscroll-contain">
                  <FixJobPhaseDetail
                    key={selectedPhase.id}
                    jobId={job.id}
                    phase={selectedPhase}
                    planId={job.plan_id}
                    planTitle={planTitle}
                    planBody={planBody}
                  />
                </div>
              </div>
            )}
          </main>

          <aside
            className="md:flex-[3] flex flex-col gap-3 px-4 md:px-6 py-4 border-t md:border-t-0 md:border-l border-divider md:overflow-y-auto md:overscroll-contain"
            aria-label="Gráficos del fix_job"
          >
            <ChartCard title="Costo por fase">
              {costSummary ? (
                <FixJobCostDonut
                  summary={costSummary}
                  hoveredPhase={hoveredPhase}
                  onHoverPhase={setHoveredPhase}
                />
              ) : (
                <p className="text-xs text-default-500">
                  Costo no disponible para esta corrida.
                </p>
              )}
            </ChartCard>

            <ChartCard title="Métricas por fase">
              {cleanPhases.length > 0 ? (
                <FixJobPhaseMetricsChart
                  phases={cleanPhases}
                  hoveredPhase={hoveredPhase}
                  onHoverPhase={setHoveredPhase}
                />
              ) : (
                <p className="text-xs text-default-500">
                  Pipeline sin fases registradas para esta corrida.
                </p>
              )}
            </ChartCard>

            <ChartCard title="Cambios del fix">
              {diffStat ? (
                <FixJobDiffChart diffStat={diffStat} maxFiles={4} />
              ) : (
                <p className="text-xs text-default-500">
                  Esta corrida no produjo un diff.
                </p>
              )}
            </ChartCard>

            {onOpenBug && (
              <button
                type="button"
                onClick={() => onOpenBug(job.plan_id)}
                className="flex items-center gap-1 text-[11px] text-primary hover:underline self-start"
              >
                Abrir bug #{job.plan_id}
                <ExternalLink size={11} />
              </button>
            )}
          </aside>
        </div>
      </ModalContent>
    </Modal>
  );
}
