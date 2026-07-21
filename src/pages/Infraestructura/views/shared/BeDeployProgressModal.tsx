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
import type { ReactNode } from "react";
import { getBeDeploy } from "../../../../api/managementClient";
import type { BeDeployStep } from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { formatRelative } from "../../../Sandbox/utils/formatRelative";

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

function StepsList({ steps }: { steps: BeDeployStep[] }) {
  return (
    <ol className="space-y-2">
      {steps.map((step, idx) => {
        const color =
          step.status === "success"
            ? "success"
            : step.status === "failed"
              ? "danger"
              : step.status === "running"
                ? "primary"
                : "default";
        return (
          <li
            key={`${step.name}-${idx}`}
            className="border border-default-200 rounded-md p-2.5 space-y-1"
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
