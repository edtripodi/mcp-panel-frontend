import { Chip } from "@heroui/chip";
import { Skeleton } from "@heroui/skeleton";
import { useQuery } from "@tanstack/react-query";
import { Lightbulb } from "lucide-react";
import { mcp } from "../../../api/managementClient";
import { PLAN_KIND_LABELS } from "../../../api/labels";
import type { PlanFull } from "../../../api/types";
import { KIND_COLOR } from "../../Plans/utils/planChipColors";

const SNIPPET_CHAR_LIMIT = 240;

/** Extrae un snippet legible del `body_md` del plan: primer bloque de prosa
 *  no vacío, sin heading markdown, capado a `SNIPPET_CHAR_LIMIT`. Sirve para
 *  contextualizar el JobDetail sin que el usuario tenga que abrir el plan. */
function extractSnippet(bodyMd: string | null | undefined): string | null {
  if (!bodyMd) return null;
  const lines = bodyMd.split(/\r?\n/);
  const buffer: string[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      if (buffer.length > 0) break; // fin del primer bloque de prosa
      continue;
    }
    if (line.startsWith("#")) continue; // heading — buscamos prosa
    if (line.startsWith("```")) break; // no metemos code blocks
    buffer.push(line);
    if (buffer.join(" ").length >= SNIPPET_CHAR_LIMIT) break;
  }
  if (buffer.length === 0) return null;
  const joined = buffer.join(" ");
  return joined.length > SNIPPET_CHAR_LIMIT
    ? `${joined.slice(0, SNIPPET_CHAR_LIMIT).trimEnd()}…`
    : joined;
}

export interface JobPlanSummaryProps {
  /** plan_id del job — se resuelve al PlanFull. Comparte cache con
   *  `PlanDetail` (misma queryKey). */
  planId: number;
  /** Fallback si el fetch todavía no llegó — típicamente `job.plan_title` de
   *  la card lite (evita el skeleton en la primera pintura). */
  planTitleFallback?: string | null;
  /** Plan ya cargado por el caller — típicamente el `plan` embebido en el
   *  detalle del triage (FR MCP #1896). Cuando viene, se skippea el fetch
   *  interno (evita el 2º round-trip). El caller sigue teniendo la opción
   *  de no pasarlo → fetch on-demand con `useQuery` (compat backward). */
  plan?: PlanFull | null;
  /** Cuando se provee, el chip del plan pasa a ser botón: abre el modal del
   *  plan (detail) en el contenedor. Sin el prop el chip queda estático
   *  (compatibilidad con callers que no ofrecen esa acción). */
  onOpenPlan?: (planId: number) => void;
}

/** Bloque de contexto del plan que dio origen a un job del pipeline: kind +
 *  `#id · title` + snippet de la primera prosa del body. Reemplaza la pareja
 *  redundante "FeatureRefChip en el header + FR chip en la trazabilidad".
 *  Se monta al principio del main del JobDetail para que el usuario sepa QUÉ
 *  se está solucionando sin drillear al PlanDetail. */
export function JobPlanSummary({
  planId, planTitleFallback, plan: planFromProp, onOpenPlan,
}: JobPlanSummaryProps) {
  const { data: fetchedPlan, isLoading } = useQuery({
    queryKey: ["getPlan", planId],
    queryFn: async () => (
      await mcp.get<PlanFull>(`/api/management/plans/${planId}`)
    ).data,
    staleTime: 60_000,
    // Cuando el caller ya nos pasó el plan (embed FR #1896), no disparamos
    // el segundo round-trip. El cache queda intacto para otros consumidores
    // que sí necesiten forzarlo (ej. el PlanDetail modal — misma queryKey).
    enabled: planFromProp == null,
  });
  const plan = planFromProp ?? fetchedPlan;

  const title = plan?.title ?? planTitleFallback ?? null;
  const snippet = extractSnippet(plan?.body_md);
  const kindColor = plan ? KIND_COLOR[plan.kind] : "default";
  const kindLabel = plan ? PLAN_KIND_LABELS[plan.kind] ?? plan.kind : null;
  const chip = plan ? (
    <Chip
      size="sm"
      variant="flat"
      color={kindColor}
      startContent={<Lightbulb size={12} />}
    >
      {kindLabel} #{planId}
    </Chip>
  ) : (
    <Chip size="sm" variant="flat">
      plan #{planId}
    </Chip>
  );

  return (
    <section className="border border-default-200 rounded-md p-3 space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {onOpenPlan ? (
          <button
            type="button"
            onClick={() => onOpenPlan(planId)}
            className="rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            aria-label={`Abrir detalle del plan #${planId}`}
            title="Abrir detalle del plan"
          >
            {chip}
          </button>
        ) : chip}
        {title && (
          <span className="text-sm font-medium text-foreground">
            {title}
          </span>
        )}
      </div>
      {isLoading && !title ? (
        <Skeleton className="rounded-md">
          <div className="h-4 w-2/3" />
        </Skeleton>
      ) : snippet ? (
        <p className="text-xs text-default-600 whitespace-pre-wrap">
          {snippet}
        </p>
      ) : plan ? (
        <p className="text-xs text-default-400 italic">
          El plan no tiene descripción en el body.
        </p>
      ) : null}
    </section>
  );
}
