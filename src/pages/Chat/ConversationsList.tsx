import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Skeleton } from "@heroui/skeleton";
import { Switch } from "@heroui/switch";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageSquarePlus } from "lucide-react";
import {
  getListarConversaciones,
  postNuevaConversacion,
} from "../../api/chatClient";
import { ApiErrorMessage } from "../../components/ApiErrorMessage";
import { formatDateTime } from "../Plans/utils/formatDateTime";
import type { Conversation } from "./types";

export interface ConversationsListProps {
  /** Conversación seleccionada actualmente (cid del URL o del Drawer). */
  activeCid: number | null;
  /** Llamado al elegir una conversación o tras crear una nueva. */
  onSelect: (cid: number) => void;
  /** Si true, incluye conversaciones obfuscated (histórico). */
  includeObfuscated: boolean;
  onChangeIncludeObfuscated: (next: boolean) => void;
}

/** Listado de conversaciones del caller + botón "Nueva conversación".
 *  Componente agnóstico al contenedor (regla 18): el consumidor decide si
 *  vive en una página, un drawer, etc. */
export function ConversationsList({
  activeCid,
  onSelect,
  includeObfuscated,
  onChangeIncludeObfuscated,
}: ConversationsListProps) {
  const qc = useQueryClient();
  const listQuery = useQuery({
    queryKey: ["getListarConversaciones", { includeObfuscated }],
    queryFn: () =>
      getListarConversaciones({ include_obfuscated: includeObfuscated }),
  });

  const newMutation = useMutation({
    mutationFn: postNuevaConversacion,
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: ["getListarConversaciones"] });
      qc.invalidateQueries({ queryKey: ["getHistorialChat"] });
      onSelect(created.id);
    },
  });

  const items: Conversation[] = listQuery.data?.items ?? [];

  return (
    <div className="flex flex-col gap-3 h-full min-h-0">
      <div className="flex flex-col gap-2 flex-shrink-0">
        <Button
          size="sm"
          color="primary"
          variant="flat"
          startContent={<MessageSquarePlus size={16} />}
          onPress={() => newMutation.mutate()}
          isLoading={newMutation.isPending}
          isDisabled={newMutation.isPending}
        >
          Nueva conversación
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

      {newMutation.isError && (
        <ApiErrorMessage error={newMutation.error} />
      )}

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
