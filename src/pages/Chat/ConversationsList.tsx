import { Chip } from "@heroui/chip";
import { Skeleton } from "@heroui/skeleton";
import { Switch } from "@heroui/switch";
import { Button } from "@heroui/button";
import { useQuery } from "@tanstack/react-query";
import { Archive } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { getListarConversaciones } from "../../api/chatClient";
import { ApiErrorMessage } from "../../components/ApiErrorMessage";
import { formatDateTime } from "../Plans/utils/formatDateTime";
import { ArchiveAndFreshModal } from "./ArchiveAndFreshModal";
import type { Conversation } from "./types";

export interface ConversationsListProps {
  /** Conversación seleccionada actualmente (cid del URL o del Drawer). */
  activeCid: number | null;
  /** Llamado al elegir una conversación existente. */
  onSelect: (cid: number) => void;
  /** Llamado al confirmar "Archivar y empezar fresco". Dispara la mutation
   *  compartida (vive en ChatPage) que obfusca las activas del dev + crea
   *  una nueva. El botón antes decía "Nueva conversación" y sólo entraba en
   *  draft mode; el primer send caía en la conv previa por el TTL de 60s
   *  del WS server-side. */
  onStartNew: () => void;
  /** Loading state del mutation compartido. */
  isStartingNew: boolean;
  /** Error del mutation compartido, mostrado dentro del modal. */
  startNewError?: unknown;
  /** Si true, incluye conversaciones obfuscated (histórico). */
  includeObfuscated: boolean;
  onChangeIncludeObfuscated: (next: boolean) => void;
}

/** Listado de conversaciones del caller + botón "Archivar y empezar".
 *  Componente agnóstico al contenedor (regla 18): el consumidor decide si
 *  vive en una página, un drawer, etc. */
export function ConversationsList({
  activeCid,
  onSelect,
  onStartNew,
  isStartingNew,
  startNewError,
  includeObfuscated,
  onChangeIncludeObfuscated,
}: ConversationsListProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  // Marca si vimos `isStartingNew=true` durante el ciclo actual de modal
  // abierto. Sin esto, el effect de cierre dispararía apenas abrimos (con
  // pending=false, error=null) y el modal se cerraría antes de que el user
  // pueda confirmar. Reseteamos al cerrar.
  const sawPendingRef = useRef(false);

  const listQuery = useQuery({
    queryKey: ["getListarConversaciones", { includeObfuscated }],
    queryFn: () =>
      getListarConversaciones({ include_obfuscated: includeObfuscated }),
  });

  const items: Conversation[] = listQuery.data?.items ?? [];
  const hasActiveConversation = items.some((c) => c.status === "active");

  // Cerramos el modal cuando la mutation salió de pending sin error (éxito).
  // Con error, el modal queda abierto mostrando el ApiErrorMessage.
  useEffect(() => {
    if (!confirmOpen) {
      sawPendingRef.current = false;
      return;
    }
    if (isStartingNew) {
      sawPendingRef.current = true;
      return;
    }
    if (!sawPendingRef.current) return;
    if (startNewError != null) return;
    setConfirmOpen(false);
  }, [isStartingNew, startNewError, confirmOpen]);

  return (
    <div className="flex flex-col gap-3 h-full min-h-0">
      <div className="flex flex-col gap-2 flex-shrink-0">
        <Button
          size="sm"
          color="warning"
          variant="flat"
          startContent={<Archive size={16} />}
          onPress={() => setConfirmOpen(true)}
          isDisabled={isStartingNew}
        >
          {hasActiveConversation
            ? "Archivar y empezar fresco"
            : "Nueva conversación"}
        </Button>
        <div className="flex items-center justify-between gap-2 px-1">
          <span className="text-xs text-default-500">Incluir obfuscadas</span>
          <Switch
            size="sm"
            isSelected={includeObfuscated}
            onValueChange={onChangeIncludeObfuscated}
            aria-label="Incluir conversaciones obfuscadas"
          />
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-1.5 pr-1">
        {listQuery.isLoading && <ConversationsSkeleton />}

        {listQuery.isError && (
          <ApiErrorMessage error={listQuery.error} />
        )}

        {listQuery.isSuccess && items.length === 0 && (
          <p className="text-sm text-default-500 px-1 py-4 text-center">
            Todavía no tenés conversaciones — creá una nueva para empezar.
          </p>
        )}

        {items.map((c) => (
          <ConversationRow
            key={c.id}
            item={c}
            isActive={c.id === activeCid}
            onPress={() => onSelect(c.id)}
          />
        ))}
      </div>

      <ArchiveAndFreshModal
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={onStartNew}
        isPending={isStartingNew}
        error={startNewError}
        hasActiveConversation={hasActiveConversation}
      />
    </div>
  );
}

function ConversationRow({
  item, isActive, onPress,
}: {
  item: Conversation;
  isActive: boolean;
  onPress: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onPress}
      className={`text-left rounded-lg px-3 py-2 transition border ${
        isActive
          ? "bg-primary-100 border-primary-200"
          : "bg-content2 border-divider hover:bg-default-100"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-foreground truncate">
          #{item.id}
        </span>
        <Chip
          size="sm"
          variant="flat"
          color={item.status === "active" ? "success" : "default"}
        >
          {item.status === "active" ? "activa" : "archivada"}
        </Chip>
      </div>
      <div className="flex items-center justify-between gap-2 mt-1">
        <span className="text-xs text-default-500 truncate">
          {item.model || "Modelo no informado"}
        </span>
        <span className="text-xs text-default-500 shrink-0">
          {item.tokens_total.toLocaleString("es-AR")} tok
        </span>
      </div>
      <p className="text-[11px] text-default-400 mt-0.5">
        {formatDateTime(item.created_at)}
      </p>
    </button>
  );
}

function ConversationsSkeleton() {
  return (
    <div className="flex flex-col gap-1.5">
      {Array.from({ length: 4 }).map((_, i) => (
        <Skeleton key={i} className="h-16 w-full rounded-lg" />
      ))}
    </div>
  );
}
