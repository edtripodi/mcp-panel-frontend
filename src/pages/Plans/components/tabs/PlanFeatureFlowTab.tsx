import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { mcp } from "../../../../api/managementClient";
import {
  designJobStatusColor, designJobStatusLabel,
  featureJobStatusColor, featureJobStatusLabel,
  planEventKindLabel, triageClassificationColor, triageClassificationLabel,
} from "../../../../api/labels";
import type { FeatureFlow } from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { PlanEventPayload } from "../../../../components/PlanEventPayload";
import { VerdictChip } from "../../../../components/VerdictChip";
import { formatDateTime } from "../../utils/formatDateTime";

export interface PlanFeatureFlowTabProps {
  planId: number;
}

/** Timeline ensamblado del feature (`GET /plans/{id}/feature-flow`): junta
 *  feasibility + design job + feature job + eventos crudos en una vista. Solo
 *  se monta para plans `kind=feature_request` (ver PlanDetail). */
export function PlanFeatureFlowTab({ planId }: PlanFeatureFlowTabProps) {
  const { data: flow, isLoading, error } = useQuery({
    queryKey: ["getFeatureFlow", planId],
    queryFn: async () => (
      await mcp.get<FeatureFlow>(`/api/management/plans/${planId}/feature-flow`)
    ).data,
  });

  if (isLoading) {
    return <Spinner size="sm" label="Cargando flujo del feature…" />;
  }
  if (error || !flow) {
    return (
      <ApiErrorMessage error={error ?? new Error("Flujo no encontrado.")} />
    );
  }

  const feasibility = flow.feasibility;
  const design = flow.design_job;
  const feature = flow.feature_job;
  const events = (flow.events ?? []).filter(Boolean);
  const v = feature?.verdicts;

  return (
    <div className="space-y-5">
      {/* 1 · Feasibility */}
      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-foreground">
          1 · Factibilidad
        </h3>
        {feasibility?.verdict || feasibility?.detail ? (
          <div className="border border-default-200 rounded-md p-3 space-y-2">
            {feasibility.verdict && (
              <Chip
                size="sm"
                variant="flat"
                color={triageClassificationColor(feasibility.verdict)}
              >
                {triageClassificationLabel(feasibility.verdict)}
              </Chip>
            )}
            {feasibility.detail?.trim() && (
              <p className="text-sm text-default-700 whitespace-pre-wrap">
                {feasibility.detail}
              </p>
            )}
          </div>
        ) : (
          <p className="text-sm text-default-400 italic">
            Todavía sin veredicto de factibilidad.
          </p>
        )}
      </section>

      {/* 2 · Design */}
      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-foreground">2 · Diseño</h3>
        {design ? (
          <div className="border border-default-200 rounded-md p-3 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <code className="text-xs text-default-500">job #{design.id}</code>
              <Chip
                size="sm"
                variant="flat"
                color={designJobStatusColor(design.status)}
              >
                {designJobStatusLabel(design.status)}
              </Chip>
              {design.has_design && (
                <Chip size="sm" variant="flat" color="success">
                  Diseño listo
                </Chip>
              )}
              {design.has_questions && (
                <Chip size="sm" variant="flat" color="warning">
                  Preguntas abiertas
                </Chip>
              )}
            </div>
            <p className="text-xs text-default-500">
              {design.rounds === 1 ? "1 ronda" : `${design.rounds} rondas`} de
              ping-pong
            </p>
          </div>
        ) : (
          <p className="text-sm text-default-400 italic">
            El feature no requirió (o todavía no llegó a) la etapa de diseño.
          </p>
        )}
      </section>

      {/* 3 · Feature */}
      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-foreground">
          3 · Implementación
        </h3>
        {feature ? (
          <div className="border border-default-200 rounded-md p-3 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <code className="text-xs text-default-500">job #{feature.id}</code>
              <Chip
                size="sm"
                variant="flat"
                color={featureJobStatusColor(feature.status)}
              >
                {featureJobStatusLabel(feature.status)}
              </Chip>
            </div>
            {v && (v.diff || v.e2e || v.security) && (
              <div className="flex flex-wrap gap-1.5">
                {v.diff && <VerdictChip dimension="diff" verdict={v.diff} />}
                {v.e2e && <VerdictChip dimension="e2e" verdict={v.e2e} />}
                {v.security && (
                  <VerdictChip dimension="security" verdict={v.security} />
                )}
              </div>
            )}
          </div>
        ) : (
          <p className="text-sm text-default-400 italic">
            Todavía sin implementación (el diseño no fue aprobado aún).
          </p>
        )}
      </section>

      {/* Eventos crudos */}
      {events.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold text-foreground">Eventos</h3>
          <ul className="space-y-2">
            {events.map((ev) => (
              <li
                key={ev.id}
                className="border border-default-200 rounded-md p-3 space-y-1"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Chip size="sm" variant="flat" color="secondary">
                    {planEventKindLabel(ev.kind)}
                  </Chip>
                  <span className="ml-auto text-xs text-default-400">
                    {formatDateTime(ev.created_at)}
                  </span>
                </div>
                <PlanEventPayload
                  kind={ev.kind}
                  payload={ev.payload ?? null}
                  omitUnknownPayload
                />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
