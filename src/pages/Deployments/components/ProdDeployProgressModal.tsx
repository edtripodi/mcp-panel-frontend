import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import {
  Modal, ModalBody, ModalContent, ModalFooter, ModalHeader,
} from "@heroui/modal";
import { Tooltip } from "@heroui/tooltip";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2, Circle, Loader2, XCircle, type LucideIcon,
} from "lucide-react";
import { useEffect, useRef } from "react";
import { getProdMount } from "../../../api/prodRegistry";
import type { MountStep, MountStepStatus, RemoteMountStatus } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";

const POLL_MS = 3000;
const AUTO_CLOSE_MS = 2000;

export interface ProdDeployProgressModalProps {
  remoteMountId: number;
  fpSlug: string;
  tag: string;
  onClose: () => void;
}

/** Modal de progreso post-promoción. Pollea `getProdMount` cada 3s hasta que
 *  `mount.status` sea terminal (`success`/`failed`). En `success` invalida
 *  `getProdStatus` y auto-cierra a los 2s. En `failed` deja el cierre manual.
 *  Durante pending/running el modal es no-dismissable (evita cerrarlo mientras
 *  corre docker pull / rm / run). Tolera 502 del mount-server remoto: el
 *  polling sigue vía `refetchInterval` aunque la request individual falle. */
export function ProdDeployProgressModal({
  remoteMountId,
  fpSlug,
  tag,
  onClose,
}: ProdDeployProgressModalProps) {
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ["getProdMount", remoteMountId],
    queryFn: () => getProdMount(remoteMountId),
    refetchInterval: (q) => {
      const status = q.state.data?.mount.status;
      if (status === "success" || status === "failed") return false;
      return POLL_MS;
    },
    refetchIntervalInBackground: false,
    retry: false,
  });

  const mountStatus: RemoteMountStatus | undefined = query.data?.mount.status;
  const steps = query.data?.steps ?? [];

  // Auto-close 2s en success + invalidate.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (mountStatus !== "success") return;
    qc.invalidateQueries({ queryKey: ["getProdStatus"] });
    const t = setTimeout(() => closeRef.current(), AUTO_CLOSE_MS);
    return () => clearTimeout(t);
  }, [mountStatus, qc]);

  const isRunning = mountStatus === "pending" || mountStatus === "running"
    || mountStatus === undefined;
  const isFailed = mountStatus === "failed";
  const isSuccess = mountStatus === "success";

  return (
    <Modal
      isOpen
      size="md"
      onClose={onClose}
      isDismissable={!isRunning}
      hideCloseButton={isRunning}
    >
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          <span>
            {isSuccess && "Promoción exitosa"}
            {isFailed && "Promoción fallida"}
            {isRunning && "Promoción en curso"}
          </span>
          <span className="text-xs text-default-500 font-normal">
            <code>{fpSlug}</code> · tag <code>{tag}</code>
          </span>
        </ModalHeader>

        <ModalBody className="space-y-3">
          {query.isLoading && (
            <p className="text-xs text-default-500">
              Cargando estado del mount…
            </p>
          )}

          {query.error && (
            <div className="space-y-1">
              <p className="text-xs text-default-500">
                El mount-server no respondió al último polling. Reintentando…
              </p>
              <ApiErrorMessage error={query.error} />
            </div>
          )}

          {steps.length > 0 && (
            <ul className="flex flex-col gap-2">
              {steps.map((step) => (
                <StepRow key={step.id} step={step} />
              ))}
            </ul>
          )}

          {isFailed && query.data?.mount.error_message && (
            <div className="rounded-md border border-danger-200 bg-danger-50 p-3 text-xs text-danger-800">
              <span className="font-medium">Error del mount:</span>
              <span className="block mt-1">{query.data.mount.error_message}</span>
            </div>
          )}
        </ModalBody>

        <ModalFooter>
          {isSuccess && (
            <span className="text-xs text-default-500 mr-auto self-center">
              Cerrando…
            </span>
          )}
          {!isRunning && (
            <Button size="sm" variant="light" onPress={onClose}>
              Cerrar
            </Button>
          )}
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

// ---- Sub-componentes internos ---------------------------------------

const STEP_ICON: Record<MountStepStatus, LucideIcon> = {
  pending: Circle,
  running: Loader2,
  success: CheckCircle2,
  failed: XCircle,
};

const STEP_COLOR: Record<MountStepStatus, string> = {
  pending: "text-default-400",
  running: "text-primary-600",
  success: "text-success-600",
  failed: "text-danger-600",
};

function StepRow({ step }: { step: MountStep }) {
  const Icon = STEP_ICON[step.status];
  const colorClass = STEP_COLOR[step.status];
  const spin = step.status === "running";

  return (
    <li className="flex items-start gap-2 text-xs">
      <Icon
        size={16}
        className={`${colorClass} flex-shrink-0 mt-0.5 ${spin ? "animate-spin" : ""}`}
      />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-medium text-default-700">{step.name}</span>
          {step.exit_code != null && step.exit_code !== 0 && (
            <Chip size="sm" color="danger" variant="flat">
              exit {step.exit_code}
            </Chip>
          )}
          {step.stderr_bytes > 0 && (
            <Chip size="sm" color="warning" variant="flat">
              stderr {step.stderr_bytes}b
            </Chip>
          )}
        </div>
        <Tooltip content={step.command} placement="bottom" delay={200}>
          <code className="text-[10px] text-default-500 truncate block cursor-help">
            {step.command}
          </code>
        </Tooltip>
      </div>
    </li>
  );
}
