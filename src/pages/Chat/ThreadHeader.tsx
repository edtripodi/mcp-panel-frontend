import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import {
  Modal, ModalBody, ModalContent, ModalFooter, ModalHeader,
} from "@heroui/modal";
import { Skeleton } from "@heroui/skeleton";
import { useQuery } from "@tanstack/react-query";
import { Archive, Cpu } from "lucide-react";
import { useState } from "react";
import { getTierChat } from "../../api/chatClient";
import { ApiErrorMessage } from "../../components/ApiErrorMessage";
import { AppTooltip } from "../../components/ChartTooltipCard";
import { ChatConnectionChip } from "./ChatConnectionChip";
import type { ChatWsState } from "./types";

export interface ThreadHeaderProps {
  /** Total de tokens consumido por la conversación actual (de Conversation).
   *  Si `null`, no se muestra el avance. */
  tokensTotal: number | null;
  /** ID de la conversación, sólo para el título. */
  cid: number | null;
  /** Estado del WS singleton — se rendea inline junto al título (mismo row)
   *  para mantener toda la meta de la conv actual en una sola línea. */
  wsState: ChatWsState;
  /** Callback del botón "Reconectar" del chip de conexión. */
  onReconnect: () => void;
  /** Callback para "Archivar y empezar fresco": obfusca la conv actual +
   *  crea una nueva. Si es `undefined` no se rendea el botón. Sólo relevante
   *  cuando `cid != null` (hay una conv que archivar). */
  onArchiveAndFresh?: () => void;
  /** Loading state del mutation asociado a `onArchiveAndFresh`. */
  isArchivingAndFreshing?: boolean;
  /** Error del mutation, mostrado dentro del modal de confirmación. */
  archiveAndFreshError?: unknown;
}

/** Header del thread: muestra el tier (modelo + cap) que aplica al caller +
 *  el consumo total de la conversación actual + acción "archivar y empezar
 *  fresco". */
export function ThreadHeader({
  tokensTotal,
  cid,
  wsState,
  onReconnect,
  onArchiveAndFresh,
  isArchivingAndFreshing = false,
  archiveAndFreshError,
}: ThreadHeaderProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const tierQuery = useQuery({
    queryKey: ["getTierChat"],
    queryFn: getTierChat,
    // El tier es por rol — no cambia en una sesión común; cacheamos 5min
    // (matchea el TTL del workspace endpoint).
    staleTime: 5 * 60 * 1000,
  });

  const showArchiveAction = onArchiveAndFresh != null && cid != null;

  return (
    <div className="flex flex-col gap-1.5 px-4 py-3 border-b border-divider bg-content1 flex-shrink-0">
      {/* Fila 1: title + chip conexión + acción archivar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Cpu size={16} className="text-default-500 shrink-0" />
          <span className="text-sm font-medium text-foreground truncate">
            {cid != null ? `Conversación #${cid}` : "Sin conversación activa"}
          </span>
        </div>
        <div className="flex items-center gap-2 justify-end">
          <ChatConnectionChip state={wsState} onReconnect={onReconnect} />
          {showArchiveAction && (
            <AppTooltip
              variant="action"
              title="Archivar esta conversación y empezar una nueva"
              placement="bottom"
            >
              <Button
                isIconOnly
                size="sm"
                variant="light"
                color="warning"
                onPress={() => setConfirmOpen(true)}
                aria-label="Archivar y empezar fresco"
              >
                <Archive size={16} />
              </Button>
            </AppTooltip>
          )}
        </div>
      </div>
      {/* Fila 2: metadata del tier + consumo */}
      <div className="flex flex-wrap items-center gap-2 justify-end">
        {tierQuery.isLoading && (
          <Skeleton className="h-6 w-32 rounded-md" />
        )}
        {tierQuery.isError && (
          <ApiErrorMessage error={tierQuery.error} variant="inline" />
        )}
        {tierQuery.isSuccess && tierQuery.data && (
          <>
            <Chip size="sm" variant="flat" color="primary">
              {tierQuery.data.model || "Modelo no informado"}
            </Chip>
            <Chip size="sm" variant="flat" color="default">
              tier: {tierQuery.data.tier || "desconocido"}
            </Chip>
            <Chip size="sm" variant="flat" color="default">
              {formatTokens(tokensTotal)} / {formatCap(tierQuery.data.token_cap)}
            </Chip>
          </>
        )}
      </div>

      <Modal
        isOpen={confirmOpen}
        onClose={() => {
          if (isArchivingAndFreshing) return;
          setConfirmOpen(false);
        }}
        size="md"
      >
        <ModalContent>
          <ModalHeader className="flex flex-col gap-1">
            <span>Archivar y empezar fresco</span>
            <span className="text-xs text-default-500 font-normal">
              La conversación actual queda archivada (visible en el histórico,
              read-only) y el supervisor arranca una nueva con contexto limpio.
            </span>
          </ModalHeader>
          <ModalBody className="space-y-2">
            <div className="rounded-md bg-warning-50 border border-warning-200 px-3 py-2 text-xs text-warning-700">
              La sesión WS del server cachea el conversation_id por hasta 1
              minuto. Después de archivar podés ver "Sincronizando
              conversación…" en el input por un rato hasta que el supervisor
              tome la nueva. Si tenés apuro, recargá la página después.
            </div>
            {archiveAndFreshError != null && (
              <ApiErrorMessage error={archiveAndFreshError} />
            )}
          </ModalBody>
          <ModalFooter className="py-2">
            <Button
              size="sm"
              variant="light"
              onPress={() => setConfirmOpen(false)}
              isDisabled={isArchivingAndFreshing}
            >
              Volver
            </Button>
            <Button
              size="sm"
              color="warning"
              isLoading={isArchivingAndFreshing}
              isDisabled={isArchivingAndFreshing || !onArchiveAndFresh}
              onPress={() => {
                onArchiveAndFresh?.();
                setConfirmOpen(false);
              }}
            >
              Archivar y empezar
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
}

function formatTokens(n: number | null): string {
  if (n == null) return "Consumo desconocido";
  return `${n.toLocaleString("es-AR")} tok`;
}

function formatCap(cap: number | null): string {
  if (cap == null) return "ilimitado";
  return `${cap.toLocaleString("es-AR")} tok`;
}
