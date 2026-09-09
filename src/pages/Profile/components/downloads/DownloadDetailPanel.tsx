import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { useMutation } from "@tanstack/react-query";
import {
  AlertTriangle,
  Clock,
  Download,
  RefreshCcw,
  Terminal,
} from "lucide-react";
import { useEffect, useState } from "react";
import { mintRegistryDownloadToken } from "../../../../api/managementClient";
import type {
  RegistryDownloadItem,
  RegistryDownloadStep,
} from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { CopyButton } from "../../../../components/CopyButton";
import { StepList } from "./StepList";

export interface DownloadDetailPanelProps {
  item: RegistryDownloadItem;
}

/** Panel derecho de la tab Descargas. Muestra la ficha del ítem, avisa
 *  sobre las reglas del token (one-shot, TTL 900s, no persistido), y
 *  orquesta la mutation de mint. Estados derivados:
 *
 *   - `idle`    → no hay token (nunca minteado o `mint.reset()` reciente).
 *   - `ready`   → hay token y `expires_at` > now.
 *   - `expired` → hay token pero `expires_at` <= now (derivado del ticker).
 *
 *  El error de mint se renderiza inline con `<ApiErrorMessage>` (peculiaridad
 *  §1 del CLAUDE.md — sin toasts). El token vive únicamente en el estado
 *  del `useMutation`; al desmontar el componente (cambio de tab, cambio de
 *  ítem) se pierde. */
export function DownloadDetailPanel({ item }: DownloadDetailPanelProps) {
  const mint = useMutation({
    mutationFn: () => mintRegistryDownloadToken(item.clave),
  });

  useEffect(() => {
    mint.reset();
    // El reset no debe re-disparar por cambios de la mutation misma; sólo
    // por cambio de ítem seleccionado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.clave]);

  const now = useNowTicker(1000);
  const token = mint.data ?? null;
  const remainingMs = token
    ? Math.max(0, new Date(token.expires_at).getTime() - now)
    : 0;
  const isExpired = !!token && remainingMs === 0;

  return (
    <section className="flex flex-col gap-4 min-w-0">
      <ItemHeader item={item} />
      <TokenNotice />

      {!token && (
        <ActionArea
          kind="idle"
          isPending={mint.isPending}
          error={mint.error}
          onGenerate={() => mint.mutate()}
        />
      )}

      {token && !isExpired && (
        <>
          <TokenCountdown remainingMs={remainingMs} />
          <StepList pasos={token.pasos} />
          <CopyAllCommands pasos={token.pasos} />
          <TokenReminder />
        </>
      )}

      {token && isExpired && (
        <ActionArea
          kind="expired"
          isPending={mint.isPending}
          error={mint.error}
          onGenerate={() => mint.mutate()}
        />
      )}
    </section>
  );
}

function ItemHeader({ item }: { item: RegistryDownloadItem }) {
  return (
    <header className="space-y-2 min-w-0">
      <div className="flex items-start gap-2 min-w-0">
        <Terminal size={18} className="text-primary shrink-0 mt-1" />
        <div className="min-w-0 flex-1">
          <h3 className="text-lg font-semibold text-foreground truncate">
            {item.nombre}
          </h3>
          <p className="text-xs text-default-500 font-mono break-all">
            {item.imagen}
          </p>
        </div>
      </div>

      <p className="text-sm text-default-600">{item.descripcion}</p>

      <div className="flex flex-wrap gap-2">
        <Chip size="sm" variant="flat" color="default">
          repo <code className="ml-1 font-mono">{item.repo}</code>
        </Chip>
        <Chip size="sm" variant="flat" color="default">
          tag <code className="ml-1 font-mono">{item.tag}</code>
        </Chip>
      </div>

      {item.notas && item.notas.length > 0 && (
        <ul className="text-xs text-default-600 list-disc pl-5 space-y-1">
          {item.notas.map((nota, i) => (
            <li key={i}>{nota}</li>
          ))}
        </ul>
      )}
    </header>
  );
}

function TokenNotice() {
  return (
    <div className="rounded-md border border-warning-200 bg-warning-50 p-3 flex gap-2">
      <AlertTriangle size={16} className="text-warning shrink-0 mt-0.5" />
      <div className="space-y-1 min-w-0">
        <p className="text-sm text-warning-700 font-medium">
          El token se muestra una sola vez y vence a los 15 minutos
        </p>
        <p className="text-xs text-default-600">
          Copialo y usalo antes de que expire. No se guarda en claro — al
          cambiar de tab o de ítem se pierde. Auditado como{" "}
          <code className="text-foreground">registry.download_token</code>.
        </p>
      </div>
    </div>
  );
}

interface ActionAreaProps {
  kind: "idle" | "expired";
  isPending: boolean;
  error: unknown;
  onGenerate: () => void;
}

function ActionArea({ kind, isPending, error, onGenerate }: ActionAreaProps) {
  const isExpired = kind === "expired";
  return (
    <div className="flex flex-col gap-3">
      {isExpired && (
        <div className="rounded-md border border-danger-200 bg-danger-50 p-3 flex gap-2">
          <AlertTriangle size={16} className="text-danger shrink-0 mt-0.5" />
          <p className="text-sm text-danger-700">
            El token venció. Generá otro para volver a bajar la imagen.
          </p>
        </div>
      )}

      <Button
        color="primary"
        variant={isExpired ? "flat" : "solid"}
        startContent={
          isExpired ? <RefreshCcw size={16} /> : <Download size={16} />
        }
        isLoading={isPending}
        onPress={onGenerate}
        className="self-start"
      >
        {isExpired ? "Generar otro token" : "Generar credencial de descarga"}
      </Button>

      {!!error && <ApiErrorMessage error={error} />}
    </div>
  );
}

function TokenCountdown({ remainingMs }: { remainingMs: number }) {
  const remainingSec = Math.floor(remainingMs / 1000);
  const mm = String(Math.floor(remainingSec / 60)).padStart(2, "0");
  const ss = String(remainingSec % 60).padStart(2, "0");
  const isSoon = remainingSec < 60;
  const containerCls = isSoon
    ? "border-danger-200 bg-danger-50 text-danger-700"
    : "border-success-200 bg-success-50 text-success-700";
  return (
    <div
      className={
        "rounded-md border p-3 flex items-center gap-2 " + containerCls
      }
      role="status"
      aria-live="polite"
    >
      <Clock size={14} className="shrink-0" />
      <span className="text-sm font-medium">
        Token válido — vence en {mm}:{ss}
      </span>
    </div>
  );
}

/** Atajo: concatena los N comandos con doble newline y los manda al
 *  clipboard de una. El token viaja en claro dentro del bloque `login` —
 *  lo mismo que el copy individual del `SensitiveCodeBlock`, sólo que
 *  agrupado. Práctico para pegar y correr sin pasar por 3 clicks. */
function CopyAllCommands({ pasos }: { pasos: RegistryDownloadStep[] }) {
  const script = pasos.map((p) => p.comando).join("\n\n");
  return (
    <div className="flex items-center justify-between gap-3 rounded-md border border-divider bg-content1 p-3">
      <div className="min-w-0">
        <p className="text-sm font-medium text-foreground">
          Copiar los 3 comandos juntos
        </p>
        <p className="text-xs text-default-500">
          Se copia con el token en claro. Pegalo en la terminal y corré.
        </p>
      </div>
      <CopyButton
        text={script}
        label="Copiar todo"
        ariaLabel="Copiar los tres comandos concatenados"
        variant="flat"
        color="primary"
      />
    </div>
  );
}

function TokenReminder() {
  return (
    <p className="text-xs text-default-500 border-l-2 border-default-200 pl-2 leading-relaxed">
      Al terminar los tres pasos podés abrir <code>localhost</code> y loguearte
      con tu usuario de Boxito. Los 15 minutos ya no importan — el token era
      sólo para el <code>docker pull</code>.
    </p>
  );
}

/** Ticker liviano para el countdown. 1 render/s mientras el panel esté
 *  montado — barato y evita el useEffect dep-hell de intervalos
 *  condicionales. */
function useNowTicker(intervalMs: number): number {
  const [now, setNow] = useState<number>(() => Date.now());
  useEffect(() => {
    const iv = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(iv);
  }, [intervalMs]);
  return now;
}
