import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Modal, ModalContent } from "@heroui/modal";
import { Spinner } from "@heroui/spinner";
import { AppTooltip } from "../../../../components/ChartTooltipCard";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2, GitMerge, MessageSquare, RotateCw,
} from "lucide-react";
import { useCallback, useState } from "react";
import { mcp } from "../../../../api/managementClient";
import {
  designJobStatusColor, designJobStatusLabel,
  featureJobStatusColor, featureJobStatusLabel, featureVerdictKeyLabel,
  featureVerdictLabel,
  planEventKindLabel, triageClassificationColor, triageClassificationLabel,
} from "../../../../api/labels";
import type { FeatureFlow } from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { CopyButton } from "../../../../components/CopyButton";
import { PlanEventPayload } from "../../../../components/PlanEventPayload";
import { VerdictChip } from "../../../../components/VerdictChip";
import { useWorkspace } from "../../../../contexts/WorkspaceContext";
import { DesignAnswerForm } from "../../../Pipeline/components/forms/DesignAnswerForm";
import { DesignApproveForm } from "../../../Pipeline/components/forms/DesignApproveForm";
import { FeatureAnswerForm } from "../../../Pipeline/components/forms/FeatureAnswerForm";
import { FeatureApproveMergeForm } from "../../../Pipeline/components/forms/FeatureApproveMergeForm";
import { FeatureRequeueForm } from "../../../Pipeline/components/forms/FeatureRequeueForm";
import { latestVerdicts } from "../../../Pipeline/utils/featureVerdicts";
import type { PipelineModalView } from "../../../Pipeline/types/modalView";
import { formatDateTime } from "../../utils/formatDateTime";

export interface PlanFeatureFlowTabProps {
  planId: number;
}

function buildCopyText(flow: FeatureFlow): string {
  const lines: string[] = [`# Feature-flow · FR #${flow.plan_id}`];

  lines.push("\n## 1 · Factibilidad");
  if (flow.feasibility?.verdict || flow.feasibility?.detail) {
    if (flow.feasibility.verdict) {
      lines.push(`Veredicto: ${flow.feasibility.verdict}`);
    }
    if (flow.feasibility.detail?.trim()) lines.push(flow.feasibility.detail.trim());
  } else {
    lines.push("(sin veredicto de factibilidad)");
  }

  lines.push("\n## 2 · Diseño");
  lines.push(
    flow.design_job
      ? `Design job #${flow.design_job.id} · status ${flow.design_job.status} · ${flow.design_job.rounds} ronda(s)`
      : "(sin etapa de diseño)",
  );

  lines.push("\n## 3 · Implementación");
  if (flow.feature_job) {
    const verdicts = latestVerdicts(flow.feature_job.verdicts);
    lines.push(`Feature job #${flow.feature_job.id} · status ${flow.feature_job.status}`);
    if (verdicts.length > 0) {
      const verdictLine = verdicts
        .map((v) =>
          `${featureVerdictKeyLabel(v.validator_key)}=${featureVerdictLabel(v.state)}`)
        .join(" · ");
      lines.push(`Veredictos: ${verdictLine}`);
    }
  } else {
    lines.push("(sin implementación aún)");
  }

  return lines.join("\n");
}

/** Timeline ensamblado del feature (`GET /plans/{id}/feature-flow`): junta
 *  feasibility + design job + feature job + eventos crudos en una vista. Solo
 *  se monta para plans `kind=feature_request` (ver PlanDetail).
 *
 *  Además del timeline, expone las acciones humanas del pipeline (answer /
 *  approve / merge / requeue) reusando los forms canónicos de `/pipeline` —
 *  así el usuario resuelve un feature request end-to-end sin salir del
 *  PlanDetail. El gate de las decisiones (approve_design, approve_merge,
 *  requeue) replica el proxy staff-signal `create_plan` sobre el service
 *  que usa `FeatureJobDetail`. */
export function PlanFeatureFlowTab({ planId }: PlanFeatureFlowTabProps) {
  const qc = useQueryClient();
  const { isAdmin, has } = useWorkspace();
  const [modalView, setModalView] = useState<PipelineModalView>(null);

  const { data: flow, isLoading, error } = useQuery({
    queryKey: ["getFeatureFlow", planId],
    queryFn: async () => (
      await mcp.get<FeatureFlow>(`/api/management/plans/${planId}/feature-flow`)
    ).data,
  });

  const closeModal = useCallback(() => setModalView(null), []);
  const handleSuccess = useCallback(() => {
    qc.invalidateQueries({ queryKey: ["getFeatureFlow", planId] });
    setModalView(null);
  }, [qc, planId]);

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
  const verdicts = latestVerdicts(feature?.verdicts);

  // Gate compartido de las decisiones (approve_design / approve_merge /
  // requeue): admin, capabilities del pipeline sobre el service (approve_design
  // → aprobar/merge; answer_design → requeue), o staff backend (proxy
  // staff-signal `create_plan`). El server revalida cada acción.
  // `service_slug` puede venir de cualquiera de las dos etapas (idénticos).
  const serviceSlug = design?.service_slug ?? feature?.service_slug ?? "";
  const scope = { type: "service", id: serviceSlug } as const;
  const canDecide = isAdmin
    || (!!serviceSlug
      && (has("approve_design", scope)
        || has("answer_design", scope)
        || has("create_plan", scope)));

  const canAnswerDesign = design?.status === "awaiting_answers";
  const canApproveDesign = design?.status === "ready";
  const canAnswerFeature = feature?.status === "awaiting_answers";
  const canMergeFeature = feature?.status === "ready_review" || feature?.status === "awaiting_merge";
  const canRequeueFeature =
    feature?.status === "need_human" || feature?.status === "failed";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-default-500 uppercase tracking-wide">
          Trazabilidad del feature request
        </span>
        <CopyButton
          text={buildCopyText(flow)}
          label="Copiar flujo"
          tooltip="Copiar el resumen del feature-flow al portapapeles"
        />
      </div>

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
          <div className="border border-default-200 rounded-md p-3 space-y-2">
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
            {(canAnswerDesign || canApproveDesign) && (
              <div className="flex flex-wrap justify-end gap-2 pt-1">
                {canAnswerDesign && (
                  <Button
                    size="sm"
                    color="primary"
                    variant="flat"
                    startContent={<MessageSquare size={14} />}
                    onPress={() =>
                      setModalView({ kind: "design_answer", job: design })}
                  >
                    Responder al designer
                  </Button>
                )}
                {canApproveDesign && (
                  <GatedDecisionButton
                    allowed={canDecide}
                    color="success"
                    icon={<CheckCircle2 size={14} />}
                    label="Aprobar diseño"
                    onPress={() =>
                      setModalView({ kind: "design_approve", job: design })}
                  />
                )}
              </div>
            )}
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
            {verdicts.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {verdicts.map((v) => (
                  <VerdictChip
                    key={v.validator_key}
                    validatorKey={v.validator_key}
                    state={v.state}
                    detail={v.detail}
                    round={v.round}
                  />
                ))}
              </div>
            )}
            {(canAnswerFeature || canMergeFeature || canRequeueFeature) && (
              <div className="flex flex-wrap justify-end gap-2 pt-1">
                {canAnswerFeature && (
                  <Button
                    size="sm"
                    color="primary"
                    variant="flat"
                    startContent={<MessageSquare size={14} />}
                    onPress={() =>
                      setModalView({ kind: "feature_answer", job: feature })}
                  >
                    Responder al executor
                  </Button>
                )}
                {canRequeueFeature && (
                  <GatedDecisionButton
                    allowed={canDecide}
                    color="warning"
                    icon={<RotateCw size={14} />}
                    label="Reintentar"
                    onPress={() =>
                      setModalView({ kind: "feature_requeue", job: feature })}
                  />
                )}
                {canMergeFeature && (
                  <GatedDecisionButton
                    allowed={canDecide}
                    color="success"
                    icon={<GitMerge size={14} />}
                    label="Aprobar merge"
                    onPress={() =>
                      setModalView({ kind: "feature_merge", job: feature })}
                  />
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

      {/* Modal de acciones — anidado sobre el PlanDetail. Los forms invalidan
          sus propias queries (listas de jobs); acá invalidamos el flow para
          que las chips/rondas de arriba se refresquen sin tener que cerrar
          el PlanDetail. */}
      <Modal
        isOpen={modalView !== null}
        onClose={closeModal}
        size="3xl"
        scrollBehavior="inside"
      >
        <ModalContent className="h-[85vh] flex flex-col overflow-hidden">
          {modalView?.kind === "design_answer" && (
            <DesignAnswerForm
              job={modalView.job}
              onSuccess={handleSuccess}
              onCancel={closeModal}
            />
          )}
          {modalView?.kind === "design_approve" && (
            <DesignApproveForm
              job={modalView.job}
              onSuccess={handleSuccess}
              onCancel={closeModal}
            />
          )}
          {modalView?.kind === "feature_answer" && (
            <FeatureAnswerForm
              job={modalView.job}
              onSuccess={handleSuccess}
              onCancel={closeModal}
            />
          )}
          {modalView?.kind === "feature_merge" && (
            <FeatureApproveMergeForm
              job={modalView.job}
              onSuccess={handleSuccess}
              onCancel={closeModal}
            />
          )}
          {modalView?.kind === "feature_requeue" && (
            <FeatureRequeueForm
              job={modalView.job}
              onSuccess={handleSuccess}
              onCancel={closeModal}
            />
          )}
        </ModalContent>
      </Modal>
    </div>
  );
}

/** Botón de decisión gateado por staff-signal — mismo patrón que
 *  `FeatureJobDetail.GatedDecisionButton`. Cuando el usuario no está
 *  autorizado se muestra disabled con tooltip (no se esconde: comunica que
 *  la acción existe pero requiere permiso). */
function GatedDecisionButton({
  allowed, color, icon, label, onPress,
}: {
  allowed: boolean;
  color: "success" | "warning";
  icon: React.ReactNode;
  label: string;
  onPress: () => void;
}) {
  if (allowed) {
    return (
      <Button size="sm" color={color} startContent={icon} onPress={onPress}>
        {label}
      </Button>
    );
  }
  return (
    <AppTooltip
      variant="action"
      title="Requiere ser staff del backend del slug o admin."
    >
      <span>
        <Button size="sm" color={color} isDisabled startContent={icon}>
          {label}
        </Button>
      </span>
    </AppTooltip>
  );
}
