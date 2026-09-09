import { Button } from "@heroui/button";
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from "@heroui/modal";
import { Select, SelectItem } from "@heroui/select";
import { AlertTriangle } from "lucide-react";
import { useMemo, useState } from "react";
import type { BeProdStatusItem } from "../../../../../../api/types";
import { ApiErrorMessage } from "../../../../../../components/ApiErrorMessage";
import { useThrottleCountdown } from "../../../../../../lib/useThrottleCountdown";
import { useExecMutation } from "../hooks/useExecMutation";
import {
  EXEC_COMMANDS,
  EXEC_COMMANDS_BY_NAME,
  EXEC_SERVICE_DEFAULT,
  EXEC_SERVICES,
} from "./execPresets";

interface Props {
  item: BeProdStatusItem;
  onClose: () => void;
  onQueued: (remoteDeployId: number) => void;
}

/** Denylist DURA del MCP y del hook — comandos vetados siempre. Con esta
 *  lista el UI puede mostrar el error INLINE (sin round-trip 400) y
 *  además apuntar al botón alternativo (Migrar) cuando corresponde. */
const DENYLIST: Record<string, string> = {
  migrate: "Usá el botón Migrar del panel — este endpoint tiene semántica propia.",
  makemigrations: "Está prohibido generar migraciones en producción.",
  shell: "Shells interactivos están prohibidos.",
  dbshell: "Shells de DB están prohibidos.",
  flush: "El flush de la DB está prohibido.",
  sqlflush: "El flush de la DB está prohibido.",
};

/** Modal para `POST /exec` — solo con selectores (regla del user: nada se
 *  escribe a mano). Presets curados manualmente porque el hook no expone
 *  la lista real de compose services, comandos ni args (ver
 *  `execPresets.ts` para el fallback). */
export function ExecCommandModal({ item, onClose, onQueued }: Props) {
  const [service, setService] = useState(EXEC_SERVICE_DEFAULT);
  const [command, setCommand] = useState("");
  const [selectedArgs, setSelectedArgs] = useState<Set<string>>(new Set());

  const { mutation, deadlineMs } = useExecMutation({
    serviceSlug: item.service_slug,
    onQueued: (res) => {
      if (res.remote_deploy_id != null) onQueued(res.remote_deploy_id);
    },
  });

  const throttle = useThrottleCountdown(deadlineMs);

  // Al cambiar de comando, reseteamos los args seleccionados (los del
  // comando anterior no aplican al nuevo).
  const handleCommandChange = (name: string) => {
    setCommand(name);
    setSelectedArgs(new Set());
  };

  const cmdDef = EXEC_COMMANDS_BY_NAME[command] ?? null;
  const denyReason = command ? DENYLIST[command] ?? null : null;
  const availableArgs = cmdDef?.args ?? [];

  const selectedArgsList = useMemo(
    () => availableArgs.filter((a) => selectedArgs.has(a)),
    [availableArgs, selectedArgs],
  );

  const canSubmit =
    command !== "" &&
    denyReason === null &&
    service !== "";

  const preview = canSubmit
    ? `python manage.py ${command}${
        selectedArgsList.length ? " " + selectedArgsList.join(" ") : ""
      }`
    : null;

  const handleConfirm = () => {
    mutation.mutate({
      command,
      args: selectedArgsList,
      service,
    });
  };

  return (
    <Modal
      isOpen
      size="lg"
      onClose={onClose}
      isDismissable={!mutation.isPending}
    >
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          <span>Ejecutar comando — {item.service_slug}</span>
          <span className="text-xs text-default-500 font-normal">
            Django management command en el compose de producción.
          </span>
        </ModalHeader>
        <ModalBody className="flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_2fr] gap-4">
            <Select
              size="sm"
              label="Servicio"
              placeholder="Seleccionar servicio"
              selectedKeys={service ? new Set([service]) : new Set()}
              onSelectionChange={(keys) => {
                const first = Array.from(keys as Set<string>)[0];
                if (first) setService(first);
              }}
              isDisabled={mutation.isPending}
              description="Servicio del compose donde correr el comando."
            >
              {EXEC_SERVICES.map((s) => (
                <SelectItem key={s}>{s}</SelectItem>
              ))}
            </Select>

            <Select
              size="sm"
              label="Comando"
              placeholder="Seleccionar comando"
              selectedKeys={command ? new Set([command]) : new Set()}
              onSelectionChange={(keys) => {
                const first = Array.from(keys as Set<string>)[0];
                if (first) handleCommandChange(first);
              }}
              isDisabled={mutation.isPending}
              description={cmdDef?.docHint ?? "Elegí uno de la allowlist."}
            >
              {EXEC_COMMANDS.map((c) => (
                <SelectItem key={c.name} textValue={c.name}>
                  {c.name}
                </SelectItem>
              ))}
            </Select>
          </div>

          <Select
            size="sm"
            label="Argumentos (opcional)"
            placeholder={
              !cmdDef
                ? "Elegí un comando primero"
                : availableArgs.length === 0
                  ? "Este comando no acepta argumentos"
                  : "Sin argumentos"
            }
            selectionMode="multiple"
            selectedKeys={selectedArgs}
            onSelectionChange={(keys) =>
              setSelectedArgs(new Set(keys as Set<string>))
            }
            isDisabled={
              mutation.isPending || !cmdDef || availableArgs.length === 0
            }
            description={
              !cmdDef
                ? "Los argumentos disponibles dependen del comando."
                : availableArgs.length === 0
                  ? `\`${cmdDef.name}\` no tiene argumentos preset — se ejecuta tal cual.`
                  : `Args comunes de \`${cmdDef.name}\`. Seleccioná los que quieras activar.`
            }
          >
            {availableArgs.map((a) => (
              <SelectItem key={a} textValue={a}>
                {a}
              </SelectItem>
            ))}
          </Select>

          {denyReason && (
            <div className="rounded-md border border-danger-200 bg-danger-50 p-3 text-xs text-danger-800 flex items-start gap-2">
              <AlertTriangle size={14} className="mt-0.5 flex-shrink-0" />
              <div>
                <p className="font-semibold">
                  <code>{command}</code> está en la denylist del servidor.
                </p>
                <p>{denyReason}</p>
              </div>
            </div>
          )}

          {preview && (
            <div className="rounded-md border border-default-200 bg-default-50 p-3">
              <p className="text-[10px] uppercase text-default-500 mb-1 font-semibold tracking-wide">
                Preview
              </p>
              <code className="font-mono text-xs text-foreground break-all">
                {preview}
              </code>
              <p className="text-[10px] text-default-500 mt-1">
                Se ejecuta en el servicio <code>{service}</code>.
              </p>
            </div>
          )}

          {mutation.error != null && <ApiErrorMessage error={mutation.error} />}
        </ModalBody>
        <ModalFooter>
          <Button
            size="sm"
            variant="light"
            onPress={onClose}
            isDisabled={mutation.isPending}
          >
            Cancelar
          </Button>
          <Button
            size="sm"
            color="default"
            onPress={handleConfirm}
            isDisabled={!canSubmit || throttle.disabled || mutation.isPending}
            isLoading={mutation.isPending}
          >
            {throttle.disabled
              ? `Reintentar en ${throttle.secondsLeft}s`
              : "Ejecutar"}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
