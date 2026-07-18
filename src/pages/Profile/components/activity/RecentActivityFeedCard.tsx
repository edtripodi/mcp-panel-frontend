import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useInfiniteQuery, type InfiniteData } from "@tanstack/react-query";
import {
  Activity,
  ArrowUpRight,
  GitBranch,
  Lock,
  MessageSquare,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
} from "react";
import { Link, useSearchParams } from "react-router-dom";
import SelectorRangoFechas from "../../../../components/SelectorRangoFechas/SelectorRangoFechas";
import { mcp } from "../../../../api/managementClient";
import {
  planEventKindLabel,
  scopeTypeLabel,
} from "../../../../api/labels";
import {
  ME_ACTIVITY_KIND_VALUES,
  type MeActivityItem,
  type MeActivityKind,
  type MeActivityListResponse,
  type MeActivityPlanEventItem,
  type MeActivityProgressItem,
} from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { formatDateTime } from "../../../Plans/utils/formatDateTime";
import {
  isoToYmd,
  patchRecentActivityFiltersInUrl,
  recentActivityFiltersFromUrl,
  ymdToIsoSince,
  ymdToIsoUntil,
  type RecentActivityFilters,
} from "./recentActivityFilters";

const PAGE_SIZE = 25;

const KIND_LABELS: Record<MeActivityKind, string> = {
  progress: "Comentarios",
  plan_event: "Eventos",
};

interface PageParam {
  page: number;
}

const FIRST_PAGE: PageParam = { page: 1 };

/** YYYY-MM-DD de hace 7 días en TZ local — se usa como default visible del
 *  filtro `since` cuando la URL no lo trae explícito. Consistente con la
 *  convención de `SelectorRangoFechas` (opera en YMD local). */
function sevenDaysAgoYmd(): string {
  const d = new Date();
  d.setDate(d.getDate() - 7);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function RecentActivityFeedCard() {
  const [sp, setSp] = useSearchParams();
  const filters = useMemo<RecentActivityFilters>(
    () => recentActivityFiltersFromUrl(sp),
    [sp],
  );

  // Default explícito: si el usuario no fijó `since`, aplicamos "últimos 7
  // días" client-side — así el input del rango lo muestra visible y el reset
  // vuelve al mismo default en vez de "sin filtro".
  const defaultSinceYmd = useMemo(() => sevenDaysAgoYmd(), []);
  const effectiveSince = filters.since || ymdToIsoSince(defaultSinceYmd);

  const patchFilters = useCallback(
    (patch: Partial<RecentActivityFilters>) => {
      setSp((prev) => patchRecentActivityFiltersInUrl(prev, patch), {
        replace: true,
      });
    },
    [setSp],
  );

  // El queryKey depende sólo de los inputs que el BE consume — así los
  // toggles de UI que no cambian filtros no invalidan la cache.
  const queryKey = useMemo(
    () =>
      [
        "profile-recent-activity",
        filters.kinds.slice().sort().join(","),
        effectiveSince,
        filters.until,
      ] as const,
    [filters.kinds, effectiveSince, filters.until],
  );

  const activityQ = useInfiniteQuery<
    MeActivityListResponse,
    Error,
    InfiniteData<MeActivityListResponse, PageParam>,
    typeof queryKey,
    PageParam
  >({
    queryKey,
    initialPageParam: FIRST_PAGE,
    queryFn: async ({ pageParam }) => {
      const params: Record<string, string | number> = {
        page: pageParam.page,
        page_size: PAGE_SIZE,
      };
      if (filters.kinds.length > 0) params.kinds = filters.kinds.join(",");
      // `effectiveSince` siempre trae valor (default 7 días si el user no fijó
      // uno) — así el resultado coincide con lo que muestra el input del rango.
      // El BE acepta `since` como límite inferior; `until` no está en el
      // contrato — se aplica client-side abajo si el usuario lo setea.
      params.since = effectiveSince;
      const { data } = await mcp.get<MeActivityListResponse>(
        "/api/management/me/activity",
        { params },
      );
      return data;
    },
    getNextPageParam: (last) => {
      if (!last.has_more) return undefined;
      return { page: last.page + 1 };
    },
    staleTime: 30_000,
  });

  const pages = activityQ.data?.pages ?? [];
  const rawItems = useMemo(
    () => pages.flatMap((p) => p.items),
    [pages],
  );
  // Filtro client-side por `until` (el BE sólo expone `since`).
  const items = useMemo(() => {
    if (!filters.until) return rawItems;
    const untilMs = new Date(filters.until).getTime();
    if (Number.isNaN(untilMs)) return rawItems;
    return rawItems.filter(
      (it) => new Date(it.created_at).getTime() <= untilMs,
    );
  }, [rawItems, filters.until]);

  const total = pages[0]?.total ?? 0;

  // --- Infinite scroll: sentinela + IntersectionObserver ---
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node) return;
    // Espera a tener data cargada antes de armar el observer — sino la
    // primera intersección dispara antes del initial fetch.
    if (!activityQ.hasNextPage || activityQ.isFetching) return;
    const obs = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            activityQ.fetchNextPage();
            break;
          }
        }
      },
      { rootMargin: "160px" },
    );
    obs.observe(node);
    return () => obs.disconnect();
  }, [activityQ]);

  // --- Toggle kinds (chips) ---
  //
  // Computa el next state DENTRO de setSp((prev) => …) leyendo el URL fresco
  // — así dos clicks en el mismo tick (o antes de que React re-renderice el
  // closure con `filters`) se acumulan correctamente. En vez de mirar
  // `filters.kinds` del closure, se re-parsea `prev` del propio setter.
  const toggleKind = useCallback(
    (k: MeActivityKind) => {
      setSp(
        (prev) => {
          const curr = recentActivityFiltersFromUrl(prev);
          const set = new Set(curr.kinds);
          if (set.has(k)) set.delete(k);
          else set.add(k);
          return patchRecentActivityFiltersInUrl(prev, {
            kinds: Array.from(set),
          });
        },
        { replace: true },
      );
    },
    [setSp],
  );

  return (
    <Card shadow="sm" className="flex flex-col min-h-[300px] xl:min-h-0 h-full">
      <CardHeader className="flex flex-col items-start gap-3 flex-shrink-0">
        <div className="flex items-center gap-2 w-full">
          <Activity size={16} className="text-default-500" />
          <h2 className="text-base font-semibold text-foreground">
            Actividad reciente
          </h2>
          {total > 0 && (
            <Chip size="sm" variant="flat" className="ml-1">
              {items.length} / {total}
            </Chip>
          )}
        </div>
        <p className="text-xs text-default-500">
          Feed cronológico de tus acciones cross-scope: comentarios que
          dejaste y eventos del audit log donde sos el actor. Por defecto se
          muestran los últimos 7 días.
        </p>

        {/* Filtros: chips-toggle de kinds + rango de creación */}
        <div className="flex flex-col gap-2 w-full md:flex-row md:items-end md:gap-3">
          <div className="flex flex-wrap gap-1.5 flex-1 min-w-0">
            {ME_ACTIVITY_KIND_VALUES.map((k) => {
              const active =
                filters.kinds.length === 0 || filters.kinds.includes(k);
              return (
                <Chip
                  key={k}
                  size="sm"
                  variant={active ? "solid" : "bordered"}
                  color={active ? "primary" : "default"}
                  className="cursor-pointer"
                  onClick={() => toggleKind(k)}
                >
                  {KIND_LABELS[k]}
                </Chip>
              );
            })}
          </div>
          <div className="w-full md:w-72">
            <SelectorRangoFechas
              label="Creado"
              desde={isoToYmd(effectiveSince)}
              hasta={isoToYmd(filters.until)}
              onChange={(desde, hasta) =>
                patchFilters({
                  since: ymdToIsoSince(desde),
                  until: ymdToIsoUntil(hasta),
                })
              }
              onReset={() => patchFilters({ since: "", until: "" })}
            />
          </div>
        </div>
      </CardHeader>

      <CardBody className="gap-2 flex-1 min-h-0 overflow-y-auto">
        {activityQ.isLoading && (
          <div className="flex items-center gap-2 text-default-500">
            <Spinner size="sm" />
            <span className="text-sm">Cargando actividad…</span>
          </div>
        )}
        {activityQ.error && <ApiErrorMessage error={activityQ.error} />}
        {!activityQ.isLoading && !activityQ.error && items.length === 0 && (
          <p className="text-sm text-default-500">
            No hay actividad en el rango elegido. Probá ampliar la fecha o
            sacar el filtro de tipo.
          </p>
        )}

        <ul className="flex flex-col gap-2">
          {items.map((item) => (
            <ActivityRow key={`${item.kind}-${item.id}`} item={item} />
          ))}
        </ul>

        {/* Sentinela para IntersectionObserver + spinner de siguiente
            página. Cuando NO hay más páginas queda un footer discreto. */}
        <div ref={sentinelRef} className="h-1" aria-hidden="true" />
        {activityQ.isFetchingNextPage && (
          <div className="flex items-center gap-2 py-2 text-default-500">
            <Spinner size="sm" />
            <span className="text-xs">Cargando más…</span>
          </div>
        )}
        {!activityQ.hasNextPage && items.length > 0 && (
          <p className="text-xs text-default-400 text-center py-2">
            No hay más actividad para mostrar.
          </p>
        )}
      </CardBody>
    </Card>
  );
}

// ---- Rows ----------------------------------------------------------

function ActivityRow({ item }: { item: MeActivityItem }) {
  if (item.kind === "progress") {
    return <ProgressRow item={item} />;
  }
  return <PlanEventRow item={item} />;
}

function RowHeader({
  item,
  icon,
  chipLabel,
  chipColor,
}: {
  item: MeActivityItem;
  icon: React.ReactNode;
  chipLabel: string;
  chipColor: "primary" | "secondary" | "success" | "warning" | "default";
}) {
  const scopeLabel = scopeTypeLabel(item.scope_type);
  return (
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 text-default-500">
          {icon}
          <Chip size="sm" variant="flat" color={chipColor}>
            {chipLabel}
          </Chip>
          <span className="text-xs text-default-400 ml-auto">
            {formatDateTime(item.created_at)}
          </span>
        </div>
        <Link
          to={`/plans?id=${item.plan_id}`}
          className="mt-1 inline-flex items-center gap-1 text-sm text-primary hover:underline"
        >
          #{item.plan_id} · {item.plan_title}
          <ArrowUpRight size={12} />
        </Link>
        <p className="text-xs text-default-500 truncate">
          {scopeLabel}: {item.scope_id}
        </p>
      </div>
    </div>
  );
}

function ProgressRow({ item }: { item: MeActivityProgressItem }) {
  return (
    <li className="rounded-md border border-divider p-3">
      <RowHeader
        item={item}
        icon={<MessageSquare size={14} />}
        chipLabel="Comentario"
        chipColor="primary"
      />
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {item.visibility === "internal" && (
          <Chip
            size="sm"
            variant="flat"
            color="warning"
            startContent={<Lock size={10} />}
          >
            Interno
          </Chip>
        )}
        {item.git_branch && (
          <Chip
            size="sm"
            variant="flat"
            color="default"
            startContent={<GitBranch size={10} />}
          >
            {item.git_branch}
            {item.git_head_sha && ` @ ${item.git_head_sha.slice(0, 7)}`}
          </Chip>
        )}
      </div>
      {item.body_md && (
        <p className="mt-2 text-xs text-default-600 line-clamp-3 whitespace-pre-wrap">
          {item.body_md}
        </p>
      )}
    </li>
  );
}

function PlanEventRow({ item }: { item: MeActivityPlanEventItem }) {
  return (
    <li className="rounded-md border border-divider p-3">
      <RowHeader
        item={item}
        icon={<Activity size={14} />}
        chipLabel={planEventKindLabel(item.event_kind)}
        chipColor="secondary"
      />
      {item.payload_json && (
        <PayloadSummary
          eventKind={item.event_kind}
          payload={item.payload_json}
        />
      )}
    </li>
  );
}

/** Resumen best-effort del payload por kind. Cuando no hay un shape
 *  conocido, cae a un JSON compacto — el detalle completo vive en la
 *  vista del plan (`/plans?id=X` → events). */
function PayloadSummary({
  eventKind,
  payload,
}: {
  eventKind: string;
  payload: Record<string, unknown>;
}) {
  const summary = summarizePayload(eventKind, payload);
  if (!summary) return null;
  return (
    <p className="mt-2 text-xs text-default-500 line-clamp-2">{summary}</p>
  );
}

function summarizePayload(
  eventKind: string,
  payload: Record<string, unknown>,
): string | null {
  switch (eventKind) {
    case "status_changed": {
      const from = String(payload.from ?? payload.old ?? "?");
      const to = String(payload.to ?? payload.new ?? "?");
      return `${from} → ${to}`;
    }
    case "priority_changed": {
      const from = String(payload.from ?? "?");
      const to = String(payload.to ?? "?");
      return `Prioridad ${from} → ${to}`;
    }
    case "deadline_changed": {
      const to = payload.to ?? payload.new;
      return to ? `Nuevo deadline: ${String(to)}` : null;
    }
    case "assigned":
    case "claimed":
    case "derivated": {
      const target =
        payload.target_email ??
        payload.assignee_email ??
        payload.target_team_role_slug ??
        payload.team_role_slug;
      return target ? `→ ${String(target)}` : null;
    }
    case "comment": {
      const text = payload.text ?? payload.body ?? payload.body_md;
      return text ? String(text) : null;
    }
    case "kind_changed":
    case "reclassified":
    case "reclassify": {
      const from = String(payload.from_kind ?? payload.from ?? "?");
      const to = String(payload.to_kind ?? payload.to ?? "?");
      return `${from} → ${to}`;
    }
    default: {
      // Sin shape conocido: compact JSON, truncado por la clase line-clamp.
      const keys = Object.keys(payload);
      if (keys.length === 0) return null;
      return JSON.stringify(payload);
    }
  }
}
