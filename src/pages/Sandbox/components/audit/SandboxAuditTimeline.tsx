import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Select, SelectItem } from "@heroui/select";
import { Spinner } from "@heroui/spinner";
import { AppTooltip } from "../../../../components/ChartTooltipCard";
import { useQueries } from "@tanstack/react-query";
import { ExternalLink, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { mcp } from "../../../../api/managementClient";
import {
  MOUNT_EVENT_KIND_LABELS,
  mountEventKindColor, mountEventKindLabel,
} from "../../../../api/labels";
import type {
  LocalDev, MountEvent, MountHistoryResponse,
} from "../../../../api/types";
import { DevName } from "../../../../components/DevName";
import { formatDateTime } from "../../../Plans/utils/formatDateTime";
import { formatRelative } from "../../utils/formatRelative";

const HISTORY_STALE_MS = 60_000;

interface TimelineFilters {
  kind: string;
  devId: string;
  slug: string;
}

const EMPTY_FILTERS: TimelineFilters = { kind: "", devId: "", slug: "" };

/** Item enriquecido con el service_slug para poder mostrarlo en la fila
 *  (el `MountEvent` crudo no lo incluye — lo agregamos en el merge). */
interface TimelineItem {
  event: MountEvent;
  serviceSlug: string;
}

export interface SandboxAuditTimelineProps {
  /** Slugs visibles según la ACL del workspace + filtros de la vista
   *  principal. Timeline hace fan-out de `/mount/history` a cada uno y
   *  mergea. */
  slugs: readonly string[];
  devsById: Map<number, LocalDev>;
}

/** Timeline unificado cross-sandbox de los `mount_events` (granted /
 *  released / preempted / renewed / worktree_created/removed / etc.).
 *
 *  Fan-out con `useQueries` — dedup cache con `MountHistoryTable` (mismo
 *  queryKey `["getMountHistory", slug]`). Merge client-side ordenado por
 *  `at` desc. Filtros por kind / dev / slug se aplican también client-side.
 *
 *  Limitación conocida del BE (#1635): `/mount/history` no pagina; devuelve
 *  el historial completo. Como acá lo consumimos para N slugs, el volumen
 *  puede crecer — capamos a MAX_EVENTS_TOTAL después del merge para no
 *  colgar el render, y lo dejamos explícito al user. */
export function SandboxAuditTimeline({
  slugs, devsById,
}: SandboxAuditTimelineProps) {
  const [filters, setFilters] = useState<TimelineFilters>(EMPTY_FILTERS);

  const historyQueries = useQueries({
    queries: slugs.map((slug) => ({
      queryKey: ["getMountHistory", slug],
      queryFn: async () => (
        await mcp.get<MountHistoryResponse>(
          `/api/management/services/${slug}/mount/history`,
        )
      ).data,
      staleTime: HISTORY_STALE_MS,
      refetchOnMount: false,
    })),
  });

  const isLoading = historyQueries.some((q) => q.isLoading && !q.data);
  const firstError = historyQueries.find((q) => q.error)?.error ?? null;

  const merged: TimelineItem[] = useMemo(() => {
    const all: TimelineItem[] = [];
    historyQueries.forEach((q, i) => {
      const slug = slugs[i];
      const events = q.data?.events ?? [];
      for (const ev of events) {
        if (ev) all.push({ event: ev, serviceSlug: slug });
      }
    });
    // Sort desc por `at`. Empate por id desc (más nuevo primero cuando el
    // BE emite dos eventos en el mismo segundo).
    all.sort((a, b) => {
      const ta = Date.parse(a.event.at);
      const tb = Date.parse(b.event.at);
      if (ta !== tb) return tb - ta;
      return b.event.id - a.event.id;
    });
    return all;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historyQueries.map((q) => q.data).join("|"), slugs.join(",")]);

  const filtered = useMemo(() => {
    return merged.filter((item) => {
      if (filters.kind && item.event.kind !== filters.kind) return false;
      if (filters.slug && item.serviceSlug !== filters.slug) return false;
      if (filters.devId) {
        const target = Number(filters.devId);
        if (!Number.isFinite(target)) return false;
        if (item.event.dev_id !== target) return false;
      }
      return true;
    });
  }, [merged, filters]);

  const uniqueKinds = useMemo(
    () => Array.from(new Set(merged.map((m) => m.event.kind))).sort(),
    [merged],
  );

  const uniqueDevs = useMemo(() => {
    const set = new Set<number>();
    for (const m of merged) {
      if (m.event.dev_id != null) set.add(m.event.dev_id);
    }
    return Array.from(set).sort((a, b) => a - b);
  }, [merged]);

  const hasFilters = filters.kind !== "" || filters.devId !== "" || filters.slug !== "";

  const MAX_EVENTS_TOTAL = 500;
  const capped = filtered.slice(0, MAX_EVENTS_TOTAL);

  return (
    <div className="flex flex-col h-full min-h-0 gap-2">
      <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
        <Select
          size="sm"
          variant="bordered"
          label="Evento"
          className="min-w-[180px] max-w-[220px]"
          selectedKeys={filters.kind ? new Set([filters.kind]) : new Set()}
          onSelectionChange={(keys) => {
            const k = Array.from(keys)[0] as string | undefined;
            setFilters((prev) => ({ ...prev, kind: k ?? "" }));
          }}
          aria-label="Filtrar por tipo de evento"
        >
          <>
            <SelectItem key="">Todos</SelectItem>
            {uniqueKinds.map((k) => (
              <SelectItem key={k}>
                {MOUNT_EVENT_KIND_LABELS[k] ?? k}
              </SelectItem>
            ))}
          </>
        </Select>

        <Select
          size="sm"
          variant="bordered"
          label="Dev"
          className="min-w-[180px] max-w-[220px]"
          selectedKeys={filters.devId ? new Set([filters.devId]) : new Set()}
          onSelectionChange={(keys) => {
            const k = Array.from(keys)[0] as string | undefined;
            setFilters((prev) => ({ ...prev, devId: k ?? "" }));
          }}
          aria-label="Filtrar por dev"
        >
          <>
            <SelectItem key="">Todos</SelectItem>
            {uniqueDevs.map((id) => (
              <SelectItem key={String(id)}>
                {devsById.get(id)?.name ?? `dev #${id}`}
              </SelectItem>
            ))}
          </>
        </Select>

        <Select
          size="sm"
          variant="bordered"
          label="Sandbox"
          className="min-w-[180px] max-w-[240px]"
          selectedKeys={filters.slug ? new Set([filters.slug]) : new Set()}
          onSelectionChange={(keys) => {
            const k = Array.from(keys)[0] as string | undefined;
            setFilters((prev) => ({ ...prev, slug: k ?? "" }));
          }}
          aria-label="Filtrar por sandbox"
        >
          <>
            <SelectItem key="">Todos</SelectItem>
            {slugs.map((s) => (
              <SelectItem key={s}>{s}</SelectItem>
            ))}
          </>
        </Select>

        {hasFilters && (
          <Button
            size="sm"
            variant="light"
            startContent={<X size={14} />}
            onPress={() => setFilters(EMPTY_FILTERS)}
          >
            Limpiar
          </Button>
        )}

        <span className="text-xs text-default-500 ml-auto tabular-nums">
          {filtered.length} evento{filtered.length === 1 ? "" : "s"}
          {filtered.length > MAX_EVENTS_TOTAL && ` (mostrando ${MAX_EVENTS_TOTAL})`}
        </span>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto border border-divider rounded-md">
        {isLoading && merged.length === 0 ? (
          <div className="p-4">
            <Spinner size="sm" label="Cargando historial de los sandboxes…" />
          </div>
        ) : firstError && merged.length === 0 ? (
          <p className="p-4 text-sm text-danger">
            No se pudo cargar el historial: {String(firstError)}
          </p>
        ) : capped.length === 0 ? (
          <p className="p-4 text-sm text-default-500">
            {hasFilters
              ? "Ningún evento coincide con los filtros."
              : "No hay eventos de mount en los sandboxes visibles."}
          </p>
        ) : (
          <ul className="divide-y divide-divider">
            {capped.map((item) => (
              <TimelineRow
                key={`${item.serviceSlug}-${item.event.id}`}
                item={item}
                devsById={devsById}
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function TimelineRow({
  item, devsById,
}: {
  item: TimelineItem;
  devsById: Map<number, LocalDev>;
}) {
  const { event, serviceSlug } = item;
  return (
    <li className="px-3 py-2 hover:bg-default-50 transition-colors">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <Chip
          size="sm"
          variant="flat"
          color={mountEventKindColor(event.kind)}
        >
          {mountEventKindLabel(event.kind)}
        </Chip>
        <Link
          to={`/sandbox?view=services&slug=${encodeURIComponent(serviceSlug)}&tab=history`}
          className="inline-flex items-center gap-1 text-primary hover:underline"
        >
          <code>{serviceSlug}</code>
          <ExternalLink size={10} />
        </Link>
        {event.dev_id != null && (
          <DevName devId={event.dev_id} devsById={devsById} />
        )}
        {(event.from_label || event.to_label) && (
          <span className="text-default-600 inline-flex items-center gap-1">
            {event.from_label && <code>{event.from_label}</code>}
            {event.from_label && event.to_label && (
              <span className="text-default-400">→</span>
            )}
            {event.to_label && <code>{event.to_label}</code>}
          </span>
        )}
        <AppTooltip variant="action" title={formatDateTime(event.at)}>
          <span className="ml-auto text-default-500">
            {formatRelative(event.at)}
          </span>
        </AppTooltip>
      </div>
      {event.payload && Object.keys(event.payload).length > 0 && (
        <p className="mt-1 text-[11px] font-mono text-default-500 truncate">
          {JSON.stringify(event.payload)}
        </p>
      )}
    </li>
  );
}
