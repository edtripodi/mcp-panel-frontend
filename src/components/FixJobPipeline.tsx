import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useMemo, useState } from "react";
import type {
  FixJobPhase, FixJobPhaseKind, FixJobPhaseOutcome,
  FixJobRound, FixJobVerdict,
} from "../api/types";
import {
  formatDurationSeconds, formatUsd,
} from "../pages/Metrics/utils/formatDuration";
import { FixJobPhaseMetricsBar } from "./FixJobPhaseMetricsBar";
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

function phaseLabel(kind: FixJobPhaseKind): string {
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
}

/** Pipeline ejecutado por el bot: agrupa las phases por round_idx (con un
 *  bucket pre-pipeline para el triage) y, por cada fase, expone un acordeón
 *  con el prompt completo (`input_md`), el output (`result_md`) y el trigger
 *  de transcript cuando `has_transcript=true`. Acordeón uno-a-la-vez. */
export function FixJobPipeline({
  jobId, rounds, phases, showMetricsBar = true,
}: FixJobPipelineProps) {
  const [openPhaseId, setOpenPhaseId] = useState<number | null>(null);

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
      <p className="text-xs font-semibold text-default-500 uppercase">
        Pipeline del bot
      </p>
      {hasMetricsToCompare && showMetricsBar && (
        <FixJobPhaseMetricsBar phases={cleanPhases} />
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
              const isOpen = openPhaseId === p.id;
              const outLabel = outcomeLabel(p.outcome);
              const outColor = outcomeColor(p.outcome);
              return (
                <li
                  key={p.id}
                  className="bg-default-50 rounded p-2 space-y-1"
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
                    <Button
                      size="sm"
                      variant="light"
                      className="ml-auto"
                      startContent={
                        isOpen
                          ? <ChevronUp size={14} />
                          : <ChevronDown size={14} />
                      }
                      onPress={() =>
                        setOpenPhaseId((cur) => (cur === p.id ? null : p.id))}
                    >
                      {isOpen ? "Ocultar I/O" : "Ver I/O"}
                    </Button>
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
                  {isOpen && (
                    <div className="space-y-2 pt-1 border-t border-default-200">
                      <div>
                        <p className="text-xs font-semibold text-default-500 uppercase pt-1">
                          Prompt
                        </p>
                        {p.input_md
                          ? <MarkdownView source={p.input_md} />
                          : (
                            <p className="text-xs text-default-500">
                              Prompt no registrado para esta fase.
                            </p>
                          )}
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-default-500 uppercase">
                          Resultado del agente
                        </p>
                        {p.result_md
                          ? <MarkdownView source={p.result_md} />
                          : (
                            <p className="text-xs text-default-500">
                              Sin resultado escrito (la fase no devolvió texto).
                            </p>
                          )}
                      </div>
                      {p.has_transcript && (
                        <FixJobPhaseTranscriptButton
                          jobId={jobId}
                          phaseId={p.id}
                          phaseLabel={phaseLabel(p.phase)}
                        />
                      )}
                      {!p.has_transcript && (
                        <p className="text-xs text-default-500">
                          Transcript turn-by-turn no disponible para esta fase
                          (corrida previa al bucket S3 o agente sin transcript).
                        </p>
                      )}
                    </div>
                  )}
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
