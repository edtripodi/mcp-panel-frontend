import { Chip } from "@heroui/chip";
import { ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import type {
  FixJobPhase, FixJobPhaseKind, FixJobPhaseOutcome,
  FixJobRound, FixJobVerdict,
} from "../api/types";
import {
  formatDurationSeconds, formatUsd,
} from "../pages/Metrics/utils/formatDuration";
import { FixJobPhaseMetricsChart } from "./FixJobPhaseMetricsChart";
import { FixJobPhaseTranscriptButton } from "./FixJobPhaseTranscriptButton";
import { MarkdownView } from "./MarkdownView";

// Aliases: el backend usa indistintamente `v1`/`v2`/`v3` y los nombres
// largos `verify_diff`/`verify_e2e`/`verify_security` según contexto.
const PHASE_LABEL: Record<string, string> = {
  triage: "Triage",
  fixer: "Fixer",
  v1: "V1 · Diff",
  v2: "V2 · E2E",
  v3: "V3 · Seguridad",
  verify_diff: "V1 · Diff",
  verify_e2e: "V2 · E2E",
  verify_security: "V3 · Seguridad",
};

const PHASE_COLOR: Record<
  string, "default" | "primary" | "secondary" | "warning"
> = {
  triage: "secondary",
  fixer: "primary",
  v1: "warning",
  v2: "warning",
  v3: "warning",
  verify_diff: "warning",
  verify_e2e: "warning",
  verify_security: "warning",
};

const OUTCOME_LABEL: Record<string, string> = {
  success: "Éxito",
  fail: "Falló",
  pass: "Aprobó",
  rejected: "Rechazó",
  no_fix_needed: "Sin fix necesario",
  needs_human: "Necesita humano",
  acceptable_mod: "Modificación aceptable",
  review: "A revisar",
};

const OUTCOME_COLOR: Record<
  string, "default" | "success" | "warning" | "danger"
> = {
  success: "success",
  pass: "success",
  acceptable_mod: "success",
  fail: "danger",
  rejected: "danger",
  needs_human: "warning",
  review: "warning",
  no_fix_needed: "default",
};

export function phaseLabel(kind: FixJobPhaseKind): string {
  return PHASE_LABEL[kind] ?? kind;
}

function phaseColor(kind: FixJobPhaseKind) {
  return PHASE_COLOR[kind] ?? "default";
}

function outcomeLabel(out: FixJobPhaseOutcome | null): string | null {
  if (!out) return null;
  return OUTCOME_LABEL[out] ?? out;
}

function outcomeColor(out: FixJobPhaseOutcome | null) {
  if (!out) return "default";
  return OUTCOME_COLOR[out] ?? "default";
}

function compareByCreatedAt(a: FixJobPhase, b: FixJobPhase): number {
  return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
}

interface RoundGroup {
  /** `null` para el grupo pre-pipeline (típicamente la fase triage que corre
   *  antes del fix_job y no tiene `round_idx`). */
  round_idx: number | null;
  phases: FixJobPhase[];
  /** Verdicts atados a esta ronda — del array `rounds[]` del payload. */
  verdicts?: FixJobRound["verdicts"];
}

function groupByRound(
  phases: FixJobPhase[], rounds: FixJobRound[],
): RoundGroup[] {
  const map = new Map<number | "pre", FixJobPhase[]>();
  for (const p of phases) {
    const key = p.round_idx == null ? "pre" : p.round_idx;
    const bucket = map.get(key);
    if (bucket) bucket.push(p);
    else map.set(key, [p]);
  }
  const verdictsByRound = new Map<number, FixJobRound["verdicts"]>();
  for (const r of rounds) {
    if (typeof r.round_idx === "number") {
      verdictsByRound.set(r.round_idx, r.verdicts);
    }
  }
  const groups: RoundGroup[] = [];
  if (map.has("pre")) {
    groups.push({
      round_idx: null,
      phases: (map.get("pre") ?? []).sort(compareByCreatedAt),
    });
  }
  const rests = [...map.keys()].filter((k): k is number => k !== "pre");
  rests.sort((a, b) => a - b);
  for (const k of rests) {
    groups.push({
      round_idx: k,
      phases: (map.get(k) ?? []).sort(compareByCreatedAt),
      verdicts: verdictsByRound.get(k),
    });
  }
  return groups;
}

function renderVerdict(
  label: string, v: FixJobVerdict | null | undefined,
) {
  if (!v) return null;
  return (
    <div key={label} className="flex flex-wrap items-baseline gap-1.5">
      <span className="text-xs font-semibold text-default-600">{label}</span>
      <Chip size="sm" variant="bordered" color={outcomeColor(v.outcome)}>
        {outcomeLabel(v.outcome) ?? v.outcome}
      </Chip>
      {v.reason && (
        <span className="text-xs text-default-500">{v.reason}</span>
      )}
    </div>
  );
}

export interface FixJobPipelineProps {
  jobId: number;
  rounds: FixJobRound[] | undefined;
  phases: FixJobPhase[] | undefined;
  /** Si false, omite el bar chart de métricas por fase del header. Usado por
   *  el modal de detalle, que ya tiene el bar chart en la columna sticky de
   *  la derecha y mostrarlo dos veces sería ruido. */
  showMetricsBar?: boolean;
  /** Click en una fila emite la fase seleccionada. El consumidor decide cómo
   *  presentar el detalle (típicamente un drawer overlay sobre el contenedor). */
  onSelectPhase: (phase: FixJobPhase) => void;
  /** Kind de fase resaltado por hover externo (típicamente desde un chart
   *  sincronizado). Todas las rows con ese kind se realzan; las demás se
   *  atenúan. Si null, render neutro. */
  hoveredPhase?: string | null;
  /** Callback que el pipeline dispara en mouseenter/leave de cada row. */
  onHoverPhase?: (phase: string | null) => void;
}

/** Pipeline ejecutado por el bot: agrupa las phases por round_idx (con un
 *  bucket pre-pipeline para el triage). Cada fase es una row clickeable que
 *  emite `onSelectPhase`; el detalle (prompt/result/transcript) lo monta el
 *  consumidor vía `FixJobPhaseDetail` en el contenedor que prefiera. */
export function FixJobPipeline({
  rounds, phases, showMetricsBar = true, onSelectPhase,
  hoveredPhase = null, onHoverPhase,
}: FixJobPipelineProps) {
  const cleanPhases = useMemo(
    () => (phases ?? []).filter(
      (p): p is FixJobPhase => !!p && typeof p.id === "number",
    ),
    [phases],
  );

  const groups = useMemo(
    () => groupByRound(cleanPhases, rounds ?? []),
    [cleanPhases, rounds],
  );

  if (groups.length === 0) {
    return (
      <p className="text-xs text-default-500 bg-default-50 rounded p-2">
        Pipeline no disponible (corrida previa al tracking de fases o sin
        agentes ejecutados todavía).
      </p>
    );
  }

  // El bar chart sólo aparece si hay >=2 fases con métricas para comparar;
  // con una sola fase no agrega valor sobre el detalle granular de la lista.
  const hasMetricsToCompare = cleanPhases.length >= 2;

  return (
    <div className="space-y-3">
      {hasMetricsToCompare && showMetricsBar && (
        <FixJobPhaseMetricsChart phases={cleanPhases} />
      )}
      {groups.map((g) => (
        <div
          key={g.round_idx ?? "pre"}
          className="border border-default-200 rounded-md p-2 space-y-2"
        >
          <p className="text-xs font-semibold text-default-700">
            {g.round_idx == null
              ? "Pre-pipeline (triage)"
              : `Ronda ${g.round_idx + 1}`}
          </p>
          <ul className="space-y-2">
            {g.phases.map((p) => {
              const outLabel = outcomeLabel(p.outcome);
              const outColor = outcomeColor(p.outcome);
              const isHovered = hoveredPhase === p.phase;
              const isFaded = hoveredPhase != null && !isHovered;
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => onSelectPhase(p)}
                    onMouseEnter={() => onHoverPhase?.(p.phase)}
                    onMouseLeave={() => onHoverPhase?.(null)}
                    onFocus={() => onHoverPhase?.(p.phase)}
                    onBlur={() => onHoverPhase?.(null)}
                    aria-label={`Ver detalle de la fase ${phaseLabel(p.phase)}`}
                    className={`w-full text-left rounded p-2 space-y-1 transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 ${
                      isHovered
                        ? "bg-default-100 ring-1 ring-default-300"
                        : isFaded
                          ? "bg-default-50 opacity-50"
                          : "bg-default-50 hover:bg-default-100"
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Chip
                        size="sm"
                        variant="flat"
                        color={phaseColor(p.phase)}
                      >
                        {phaseLabel(p.phase)}
                      </Chip>
                      {p.model && (
                        <Chip size="sm" variant="bordered" color="default">
                          <code className="text-xs">{p.model}</code>
                        </Chip>
                      )}
                      {outLabel && (
                        <Chip size="sm" variant="bordered" color={outColor}>
                          {outLabel}
                        </Chip>
                      )}
                      <ChevronRight
                        size={14}
                        className="ml-auto text-default-400"
                      />
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-default-600">
                      <span>
                        <span className="text-default-400">Duración:</span>{" "}
                        {formatDurationSeconds(p.duration_s)}
                      </span>
                      <span>
                        <span className="text-default-400">Turnos:</span>{" "}
                        {p.num_turns ?? "no informado"}
                      </span>
                      <span>
                        <span className="text-default-400">Costo:</span>{" "}
                        {p.cost_usd != null ? formatUsd(p.cost_usd) : "no informado"}
                      </span>
                      <span>
                        <span className="text-default-400">Tokens in/out:</span>{" "}
                        {p.input_tokens ?? "?"}/{p.output_tokens ?? "?"}
                      </span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
          {(g.verdicts?.v1 || g.verdicts?.v2 || g.verdicts?.v3) && (
            <div className="space-y-1 pt-1 border-t border-default-200">
              <p className="text-xs font-semibold text-default-500 uppercase">
                Veredictos de la ronda
              </p>
              {renderVerdict("V1 (diff)", g.verdicts.v1)}
              {renderVerdict("V2 (E2E)", g.verdicts.v2)}
              {renderVerdict("V3 (seguridad)", g.verdicts.v3)}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export interface FixJobPhaseDetailProps {
  jobId: number;
  phase: FixJobPhase;
  /** ID del plan/bug; se muestra como prefijo "Bug #N — …" en la tab Bug,
   *  igualando el formato con que el BE lo embedea en el prompt. */
  planId?: number | null;
  /** Título del bug subyacente; se muestra en la tab "Bug" para tener el
   *  contexto a mano sin tener que cerrar el drawer. */
  planTitle?: string | null;
  /** Body markdown del bug subyacente; misma idea. */
  planBody?: string | null;
}

type PhaseTab = "bug" | "input" | "output";

/** Best-effort para sacar el bloque "Bug #N — title + body" del prompt y no
 *  duplicarlo en la tab Input (vive en la tab Bug). Estrategia:
 *  1. Filtrar líneas que contengan el `bugTitle` (mata el header "Bug #N — …").
 *  2. Borrar el `bugBody` literal del texto restante.
 *  3. Colapsar múltiples newlines consecutivas.
 *  Si el BE cambia el formato (whitespace, headers wrapper, etc.) y los matches
 *  fallan, el bug queda inline — graceful degradation, sin placeholder. */
function stripBugFromInput(
  inputMd: string | null | undefined,
  bugTitle: string | null | undefined,
  bugBody: string | null | undefined,
): string {
  if (!inputMd) return "";
  let result = inputMd;

  const titleTrim = bugTitle?.trim();
  if (titleTrim) {
    result = result
      .split("\n")
      .filter((line) => !line.includes(titleTrim))
      .join("\n");
  }

  const bodyTrim = bugBody?.trim();
  if (bodyTrim && result.includes(bodyTrim)) {
    result = result.split(bodyTrim).join("");
  }

  return result.replace(/\n{3,}/g, "\n\n").trim();
}

/** El BE suele incluir un header "Bug — {title}" o similar al inicio del body.
 *  Como en la tab Bug ya renderizamos el título arriba (`Bug #N — {title}`),
 *  filtramos:
 *  1. Líneas que contienen el título completo.
 *  2. Líneas que matchean patterns de header de bug (`Bug —`, `# Bug`, `## Bug`,
 *     `Bug #123`, etc.), por si el body usa formato distinto al título plano. */
function stripTitleFromBody(
  body: string | null | undefined,
  title: string | null | undefined,
): string {
  if (!body) return "";
  const titleTrim = title?.trim();
  const BUG_HEADER_RE = /^\s*#{0,6}\s*Bug(?:\s*#?\d+)?\s*[—:\-–]/i;
  return body
    .split("\n")
    .filter((line) => {
      if (titleTrim && line.includes(titleTrim)) return false;
      if (BUG_HEADER_RE.test(line)) return false;
      return true;
    })
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Contenido del detalle de una fase: bug subyacente, prompt (input) y
 *  resultado + transcript (output), separados en tabs. Pensado para montar
 *  dentro de un drawer/modal/section del consumidor — no incluye header ni
 *  botón de cierre. Para resetear el tab activo al cambiar de fase, el
 *  consumidor pasa `key={phase.id}` al montarlo. */
export function FixJobPhaseDetail({
  jobId, phase, planId, planTitle, planBody,
}: FixJobPhaseDetailProps) {
  const [activeTab, setActiveTab] = useState<PhaseTab>("input");

  return (
    <div>
      <nav
        role="tablist"
        aria-label="Bug, input y output de la fase"
        className="sticky top-0 z-10 bg-content1 border-b border-divider flex gap-1 px-4 md:px-6"
      >
        <TabButton
          active={activeTab === "bug"}
          onClick={() => setActiveTab("bug")}
        >
          Bug
        </TabButton>
        <TabButton
          active={activeTab === "input"}
          onClick={() => setActiveTab("input")}
        >
          Input
        </TabButton>
        <TabButton
          active={activeTab === "output"}
          onClick={() => setActiveTab("output")}
        >
          Output
        </TabButton>
      </nav>

      {activeTab === "bug" && (
        <div
          role="tabpanel"
          aria-label="Bug que se intentó arreglar"
          className="px-4 md:px-6 py-4 space-y-2"
        >
          {planTitle
            ? (
              <p className="text-sm font-medium text-default-800 break-words">
                {planId != null ? `Bug #${planId} — ${planTitle}` : planTitle}
              </p>
            )
            : (
              <p className="text-xs text-default-500">
                Título del bug no disponible.
              </p>
            )}
          {(() => {
            const cleanedBody = stripTitleFromBody(planBody, planTitle);
            return cleanedBody
              ? <MarkdownView source={cleanedBody} />
              : (
                <p className="text-xs text-default-500">
                  Bug sin descripción adicional.
                </p>
              );
          })()}
        </div>
      )}

      {activeTab === "input" && (
        <div
          role="tabpanel"
          aria-label="Prompt enviado al agente"
          className="px-4 md:px-6 py-4"
        >
          {phase.input_md
            ? <MarkdownView source={stripBugFromInput(phase.input_md, planTitle, planBody)} />
            : (
              <p className="text-xs text-default-500">
                Prompt no registrado para esta fase.
              </p>
            )}
        </div>
      )}

      {activeTab === "output" && (
        <div
          role="tabpanel"
          aria-label="Resultado del agente y transcript"
          className="px-4 md:px-6 py-4 space-y-3"
        >
          {phase.result_md
            ? <MarkdownView source={phase.result_md} />
            : (
              <p className="text-xs text-default-500">
                Sin resultado escrito (la fase no devolvió texto).
              </p>
            )}
          {phase.has_transcript
            ? (
              <FixJobPhaseTranscriptButton
                jobId={jobId}
                phaseId={phase.id}
                phaseLabel={phaseLabel(phase.phase)}
              />
            )
            : (
              <p className="text-xs text-default-500">
                Transcript turn-by-turn no disponible para esta fase (corrida
                previa al bucket S3 o agente sin transcript).
              </p>
            )}
        </div>
      )}
    </div>
  );
}

function TabButton({
  active, onClick, children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={
        "min-h-11 px-4 text-sm transition border-b-2 " + (
          active
            ? "border-primary text-primary font-medium"
            : "border-transparent text-default-500 hover:text-foreground"
        )
      }
    >
      {children}
    </button>
  );
}
