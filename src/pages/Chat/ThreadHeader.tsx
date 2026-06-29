import { Chip } from "@heroui/chip";
import { Skeleton } from "@heroui/skeleton";
import { useQuery } from "@tanstack/react-query";
import { Cpu } from "lucide-react";
import { getTierChat } from "../../api/chatClient";
import { ApiErrorMessage } from "../../components/ApiErrorMessage";

export interface ThreadHeaderProps {
  /** Total de tokens consumido por la conversación actual (de Conversation).
   *  Si `null`, no se muestra el avance. */
  tokensTotal: number | null;
  /** ID de la conversación, sólo para el título. */
  cid: number | null;
}

/** Header del thread: muestra el tier (modelo + cap) que aplica al caller +
 *  el consumo total de la conversación actual. */
export function ThreadHeader({ tokensTotal, cid }: ThreadHeaderProps) {
  const tierQuery = useQuery({
    queryKey: ["getTierChat"],
    queryFn: getTierChat,
    // El tier es por rol — no cambia en una sesión común; cacheamos 5min
    // (matchea el TTL del workspace endpoint).
    staleTime: 5 * 60 * 1000,
  });

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-divider bg-content1 flex-shrink-0">
      <div className="flex items-center gap-2 min-w-0">
        <Cpu size={16} className="text-default-500 shrink-0" />
        <span className="text-sm font-medium text-foreground truncate">
          {cid != null ? `Conversación #${cid}` : "Sin conversación activa"}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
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
