import type { DesignJob, FeatureJob } from "../../../api/types";
import type { JobContextCard } from "../../../contexts/ChatPrefillContext";

/** Cita línea a línea con `> ` como markdown blockquote. Vacías → `>` para
 *  mantener el blockquote continuo. */
function quoteMd(source: string): string {
  return source
    .split("\n")
    .map((l) => (l.length > 0 ? `> ${l}` : `>`))
    .join("\n");
}

function buildPrefill(opts: {
  role: "designer" | "executor";
  jobKind: "Diseño" | "Feature";
  jobId: number;
  planId: number;
  serviceSlug?: string | null;
  questionsMd?: string | null;
}): string {
  const {
    role, jobKind, jobId, planId, serviceSlug, questionsMd,
  } = opts;
  const headerParts = [
    `${jobKind} · job #${jobId}`,
    `plan #${planId}`,
    serviceSlug ? serviceSlug : null,
  ].filter((p): p is string => p !== null);
  const header = headerParts.join(" · ");
  const questions = (questionsMd ?? "").trim();
  const quoted = questions
    ? quoteMd(questions)
    : `> _(sin preguntas explícitas; el ${role} está esperando input humano)_`;
  return [
    `> **Contexto — ${header}**`,
    `>`,
    `> Preguntas del ${role}:`,
    `>`,
    quoted,
    ``,
    `**Mi respuesta:**`,
    ``,
    ``,
  ].join("\n");
}

const SNIPPET_MAX = 180;

/** Recorta `questions_md` a `SNIPPET_MAX` caracteres de una sola línea, sin
 *  cortar palabras a la mitad si es posible. Devuelve `null` si no hay
 *  contenido significativo. */
function buildSnippet(questionsMd?: string | null): string | null {
  const raw = (questionsMd ?? "").trim();
  if (!raw) return null;
  const flat = raw.replace(/\s+/g, " ");
  if (flat.length <= SNIPPET_MAX) return flat;
  const cut = flat.slice(0, SNIPPET_MAX);
  const lastSpace = cut.lastIndexOf(" ");
  const safeCut = lastSpace > SNIPPET_MAX - 40 ? cut.slice(0, lastSpace) : cut;
  return `${safeCut}…`;
}

/** Template para el input del chat cuando el usuario "Contesta preguntas" de
 *  un design job. Deja el contexto citado arriba y el cursor donde tipear la
 *  respuesta abajo. */
export function buildDesignAnswerPrefill(job: DesignJob): string {
  return buildPrefill({
    role: "designer",
    jobKind: "Diseño",
    jobId: job.id,
    planId: job.plan_id,
    serviceSlug: job.service_slug,
    questionsMd: job.questions_md,
  });
}

export function buildFeatureAnswerPrefill(job: FeatureJob): string {
  return buildPrefill({
    role: "executor",
    jobKind: "Feature",
    jobId: job.id,
    planId: job.plan_id,
    serviceSlug: job.service_slug,
    questionsMd: job.questions_md,
  });
}

/** Datos que la card del header del chat va a renderizar mientras dure la
 *  sesión "responder a este job". */
export function buildDesignAnswerContext(job: DesignJob): JobContextCard {
  return {
    kind: "design",
    jobId: job.id,
    planId: job.plan_id,
    planTitle: job.plan_title,
    serviceSlug: job.service_slug,
    status: job.status,
    rounds: job.rounds,
    requestedAt: job.requested_at,
    finishedAt: job.finished_at,
    descriptionSnippet: buildSnippet(job.questions_md),
  };
}

export function buildFeatureAnswerContext(job: FeatureJob): JobContextCard {
  return {
    kind: "feature",
    jobId: job.id,
    planId: job.plan_id,
    planTitle: job.plan_title,
    serviceSlug: job.service_slug,
    status: job.status,
    rounds: job.rounds,
    requestedAt: job.requested_at,
    finishedAt: job.finished_at,
    descriptionSnippet: buildSnippet(job.questions_md),
  };
}
