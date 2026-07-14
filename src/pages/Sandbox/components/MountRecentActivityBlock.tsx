import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { mcp } from "../../../api/managementClient";
import {
  mountEventKindColor,
  mountEventKindLabel,
} from "../../../api/labels";
import type {
  LocalDev,
  MountHistoryResponse,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { DevName } from "../../../components/DevName";

const STALE_MS = 5 * 60 * 1000;
const TOP_N = 3;

export interface MountRecentActivityBlockProps {
  serviceSlug: string;
  devsById: Map<number, LocalDev>;
  onOpenHistory: () => void;
}

/** Vista compacta con los últimos {TOP_N} eventos del `mount/history`. Usa un
 *  cache independiente del `useInfiniteQuery` de `MountHistoryTable` porque los
 *  shapes (`T` vs `InfiniteData<T>`) no son compatibles. */
export function MountRecentActivityBlock(
  { serviceSlug, devsById, onOpenHistory }: MountRecentActivityBlockProps,
) {
  const query = useQuery({
    queryKey: ["getMountHistory", serviceSlug],
    queryFn: async () => (
      await mcp.get<MountHistoryResponse>(
        `/api/management/services/${serviceSlug}/mount/history`,
      )
    ).data,
    staleTime: STALE_MS,
    refetchOnMount: false,
  });

  const events = (query.data?.events ?? []).slice(0, TOP_N);

  return (
    <div className="border border-divider rounded-lg p-4 space-y-2 bg-content1">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <p className="text-xs uppercase text-default-500 font-semibold tracking-wide">
          Qué se hizo recién
        </p>
        <Button
          size="sm"
          variant="light"
          endContent={<ArrowRight size={14} />}
          onPress={onOpenHistory}
        >
          Ver historial completo
        </Button>
      </div>

      {query.isLoading ? (
        <Spinner size="sm" label="Cargando actividad…" />
      ) : query.isError ? (
        <ApiErrorMessage error={query.error} />
      ) : events.length === 0 ? (
        <p className="text-xs text-default-500">
          Sin actividad registrada todavía en este sandbox.
        </p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {events.filter(Boolean).map((e) => (
            <li
              key={e.id}
              className="flex items-center gap-2 flex-wrap text-xs"
            >
              <Chip
                size="sm"
                variant="flat"
                color={mountEventKindColor(e.kind)}
              >
                {mountEventKindLabel(e.kind)}
              </Chip>
              {e.dev_id != null ? (
                <DevName devId={e.dev_id} devsById={devsById} />
              ) : (
                <span className="text-default-500">Sistema</span>
              )}
              {e.to_label && (
                <>
                  <span className="text-default-400">→</span>
                  <code className="text-xs text-foreground bg-default-100 rounded px-1 py-0.5">
                    {e.to_label}
                  </code>
                </>
              )}
              <span className="text-default-500 ml-auto">
                {formatRelative(e.at)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function formatRelative(iso: string): string {
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return "sin fecha";
  const diffSec = Math.floor((Date.now() - then) / 1000);
  if (diffSec < 0) return "en el futuro";
  if (diffSec < 60) return `hace ${diffSec}s`;
  if (diffSec < 3600) return `hace ${Math.floor(diffSec / 60)}m`;
  if (diffSec < 86400) return `hace ${Math.floor(diffSec / 3600)}h`;
  return `hace ${Math.floor(diffSec / 86400)}d`;
}
