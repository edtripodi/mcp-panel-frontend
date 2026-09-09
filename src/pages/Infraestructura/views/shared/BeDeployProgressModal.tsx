import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from "@heroui/modal";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import type { ReactNode } from "react";
import { getBeDeploy } from "../../../../api/managementClient";
import type { BeDeployStep } from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { formatRelative } from "../../../Sandbox/utils/formatRelative";

/** Nombre del step de detect de migraciones — se usa para diferenciarlo
 *  del failed genérico. Un failed en `migraciones: detect` significa que
 *  NADA se tocó (falla más segura): el deploy abortó antes del apply y los
 *  contenedores viejos siguen sirviendo. Se pinta warning, no danger.
 *  Sprint 128 (plan #2528 §11 regla 2). */
const MIGRATIONS_DETECT_STEP = "migraciones: detect";

function isDetectStep(step: BeDeployStep): boolean {
  return step.name === MIGRATIONS_DETECT_STEP;
}

export interface BeDeployProgressModalProps {
  serviceSlug: string;
  remoteDeployId: number;
  onClose: () => void;
  /** Slot opcional para acciones extra en el footer terminal (ej. link
   *  "Ver en Prod/BE" desde el flow de Sbx/BE). Se muestra a la izquierda
   *  del botón cerrar solo cuando el deploy llegó a estado terminal. */
  terminalExtraActions?: ReactNode;
}

/** Progress modal del deploy a prod de un BE. Polling on-read con
 *  `getBeDeploy(serviceSlug, remoteDeployId)` cada 2s mientras
 *  status ∈ {running, requested}. Compartido por `ProdBeView` y por el
 *  botón de deploy desde `BeBuildsSection` (Sbx/BE). */
export function BeDeployProgressModal({
  serviceSlug,
  remoteDeployId,
  onClose,
  terminalExtraActions,
}: BeDeployProgressModalProps) {
  const detailQuery = useQuery({
    queryKey: [
      "infra",
      "prod",
      "be",
      "deploy-detail",
      serviceSlug,
      remoteDeployId,
    ],
    queryFn: () => getBeDeploy(serviceSlug, remoteDeployId),
    refetchInterval: (query) => {
      const status = query.state.data?.deploy.status;
      if (status === "running" || status === "requested") return 2000;
      return false;
    },
  });

  const deploy = detailQuery.data?.deploy;
  const steps = detailQuery.data?.steps ?? [];
  const terminal =
    deploy?.status === "success" ||
    deploy?.status === "failed" ||
    deploy?.status === "cancelled" ||
    deploy?.status === "request_failed";

  return (
    <Modal isOpen size="2xl" onClose={onClose} isDismissable={terminal}>
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          <span>Deploy en curso — {serviceSlug}</span>
          {deploy && (
            <span className="text-xs text-default-500 font-normal font-mono">
              {deploy.version} · remote #{remoteDeployId}
            </span>
          )}
        </ModalHeader>
        <ModalBody className="space-y-3">
          {detailQuery.isLoading && (
            <div className="flex items-center gap-2 text-default-500">
              <Spinner size="sm" />
              <span className="text-sm">Consultando estado…</span>
            </div>
          )}
          {detailQuery.error && <ApiErrorMessage error={detailQuery.error} />}
          {deploy && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-default-500">Status:</span>
              <Chip
                size="sm"
                color={
                  deploy.status === "success"
                    ? "success"
                    : deploy.status === "failed" ||
                        deploy.status === "request_failed"
                      ? "danger"
                      : deploy.status === "running"
                        ? "primary"
                        : "warning"
                }
                variant="flat"
              >
                {deploy.status}
              </Chip>
              <span className="text-xs text-default-400">
                iniciado {formatRelative(deploy.created_at)}
              </span>
            </div>
          )}
          {steps.length > 0 && <StepsList steps={steps} />}
          {/* Caso borde sprint 128: deploy=success PERO detect falló →
              contenedores viejos siguen arriba pero podría haber drift
              acumulándose. Aviso inline explícito ("todo OK" y "sonda no
              corrió" no son la misma cosa). */}
          {deploy?.status === "success" &&
            steps.some(
              (s) => isDetectStep(s) && s.status === "failed",
            ) && (
              <div className="rounded-md border border-warning-200 bg-warning-50 p-3 text-xs text-warning-800 flex items-start gap-2">
                <AlertTriangle size={14} className="mt-0.5 flex-shrink-0" />
                <div>
                  <p className="font-semibold">
                    La detección de migraciones no corrió, pero el deploy
                    terminó OK.
                  </p>
                  <p>
                    Los contenedores están sirviendo la nueva imagen sin
                    haber verificado drift. Revisá las pendientes en la
                    vista <strong>Operativa → Migraciones (live)</strong>
                    antes de asumir que está todo migrado.
                  </p>
                </div>
              </div>
            )}
        </ModalBody>
        <ModalFooter>
          {terminal && terminalExtraActions}
          <Button
            size="sm"
            variant="light"
            onPress={onClose}
            isDisabled={!terminal}
          >
            {terminal ? "Cerrar" : "Deploy en progreso…"}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

function stepColor(step: BeDeployStep): "success" | "danger" | "warning" | "primary" | "default" {
  // Falla más segura: si detect falló, no se tocó nada — pintar warning en
  // lugar de danger para no alarmar como si fuera un deploy roto.
  if (isDetectStep(step) && step.status === "failed") return "warning";
  if (step.status === "success") return "success";
  if (step.status === "failed") return "danger";
  if (step.status === "running") return "primary";
  return "default";
}

function stepBorderClass(step: BeDeployStep): string {
  if (isDetectStep(step) && step.status === "failed") {
    return "border-warning-300 bg-warning-50";
  }
  if (step.status === "failed") return "border-danger-300 bg-danger-50";
  return "border-default-200";
}

function StepsList({ steps }: { steps: BeDeployStep[] }) {
  return (
    <ol className="space-y-2">
      {steps.map((step, idx) => {
        const color = stepColor(step);
        return (
          <li
            key={`${step.name}-${idx}`}
            className={`border rounded-md p-2.5 space-y-1 ${stepBorderClass(step)}`}
          >
            <div className="flex items-center justify-between gap-2">
              <code className="text-xs font-mono text-foreground">
                {step.name}
              </code>
              <Chip size="sm" color={color} variant="flat">
                {step.status}
                {step.exit_code != null && ` (${step.exit_code})`}
              </Chip>
            </div>
            {step.output && (
              <pre className="text-[10px] font-mono text-default-500 bg-default-50 border border-default-200 rounded p-2 overflow-x-auto whitespace-pre-wrap max-h-40">
                {step.output}
              </pre>
            )}
            {(step.started_at || step.finished_at) && (
              <div className="flex gap-4 text-[10px] text-default-400">
                {step.started_at && <span>inicio: {step.started_at}</span>}
                {step.finished_at && <span>fin: {step.finished_at}</span>}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
