import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { PLAN_PRIORITY_LABELS } from "../../../api/labels";
import { mcp } from "../../../api/managementClient";
import type { IdeaLite } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import { Pagination } from "../../../components/Pagination";
import { normalizePaged } from "../../../lib/pagination";
import { formatDateTime } from "../../Plans/utils/formatDateTime";
import type { IdeaFilters } from "../types/filters";
import { STATUS_COLOR, STATUS_LABEL } from "../utils/ideaChipColors";
import { filtersToServerParams } from "../utils/serializeFilters";
import { sortByCreatedAtDesc } from "../utils/sortIdeas";

const PAGE_SIZE = 25;
/** Polling para que ideas creadas desde el chat IA aparezcan sin refresh
 *  manual. 20s balancea "en tiempo real" vs carga sobre el backend. */
const IDEAS_REFETCH_MS = 20_000;

export interface IdeasCardsProps {
  filters: IdeaFilters;
  onSelectIdea: (ideaId: number) => void;
}

/** Vista "cards" del listado. Grid 1/2/3/4 col. Comparte queryKey con
 *  `IdeasTable` (TanStack dedupica). Mismo layout 3-filas: counter fijo
 *  arriba, grid scrolleable, paginador anclado al pie. */
export function IdeasCards({ filters, onSelectIdea }: IdeasCardsProps) {
  const params = useMemo(() => filtersToServerParams(filters), [filters]);
  const queryKey = useMemo(() => JSON.stringify(params), [params]);

  const [page, setPage] = useState<number>(1);
  useEffect(() => {
    setPage(1);
  }, [queryKey]);

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ["getListarIdeas", queryKey, page],
    queryFn: async () => {
      const raw = (
        await mcp.get("/api/management/ideas", {
          params: { ...params, page, page_size: PAGE_SIZE },
        })
      ).data;
      return normalizePaged<IdeaLite>(raw);
    },
    placeholderData: keepPreviousData,
    refetchInterval: IDEAS_REFETCH_MS,
    refetchIntervalInBackground: false,
  });

  const items = useMemo(
    () => sortByCreatedAtDesc((data?.items ?? []).filter(Boolean)),
    [data],
  );
  const totalPages = data?.total_pages ?? 1;
  const total = data?.total ?? items.length;

  if (isLoading) return <Spinner size="sm" label="Cargando ideas…" />;
  if (error) return <ApiErrorMessage error={error} />;
  if (items.length === 0) {
    return (
      <p className="text-default-500 mt-2">
        {filters.id ? (
          <>
            No existe la idea <code>#{filters.id}</code> o no tenés permisos
            para verla.
          </>
        ) : "No hay ideas que matcheen estos filtros."}
      </p>
    );
  }

  return (
    <div className="flex flex-col h-full gap-2">
      <div className="flex items-center justify-between gap-2 flex-wrap flex-shrink-0">
        <p className="text-xs text-default-500">
          {total} idea{total === 1 ? "" : "s"}
          {totalPages > 1 && <> · pág. {page} de {totalPages}</>}
        </p>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {items.map((idea) => (
            <IdeaCard key={idea.id} idea={idea} onSelect={onSelectIdea} />
          ))}
        </div>
      </div>
      <div className="flex-shrink-0">
        <Pagination
          page={page}
          totalPages={totalPages}
          onPageChange={setPage}
          isFetching={isFetching}
        />
      </div>
    </div>
  );
}

function IdeaCard({
  idea, onSelect,
}: {
  idea: IdeaLite;
  onSelect: (id: number) => void;
}) {
  const provenance = idea.client_ref ?? idea.demand ?? null;
  const provenanceLabel = idea.client_ref
    ? `Cliente: ${idea.client_ref}`
    : idea.demand
      ? `Demanda: ${idea.demand}`
      : null;

  return (
    <button
      type="button"
      onClick={() => onSelect(idea.id)}
      className={
        "flex flex-col gap-2 text-left "
        + "border border-divider rounded-md p-4 "
        + "hover:bg-default-100 focus-visible:outline-none "
        + "focus-visible:ring-2 focus-visible:ring-primary "
        + "transition-colors"
      }
      aria-label={`Abrir idea #${idea.id}`}
    >
      <div className="flex items-center gap-2 flex-wrap">
        <code className="text-xs text-default-600">#{idea.id}</code>
        <Chip size="sm" variant="flat" color={STATUS_COLOR[idea.status]}>
          {STATUS_LABEL[idea.status]}
        </Chip>
        {idea.priority && (
          <Chip size="sm" variant="flat">
            {PLAN_PRIORITY_LABELS[idea.priority]}
          </Chip>
        )}
      </div>
      <p className="text-sm font-medium text-foreground line-clamp-2 break-words">
        {idea.title}
      </p>
      <div className="flex items-center gap-2 flex-wrap mt-1">
        <code className="text-xs text-default-500">{idea.fe_project_slug}</code>
        {idea.owner_team_role_slug && (
          <span className="text-xs text-default-500">
            · {idea.owner_team_role_slug}
          </span>
        )}
      </div>
      <div className="flex items-center gap-2 flex-wrap mt-auto">
        {provenance && provenanceLabel && (
          <AppTooltip variant="action" title={provenanceLabel}>
            <Chip size="sm" variant="flat" color="secondary">
              {idea.client_ref ? "Cliente" : "Demanda"}
            </Chip>
          </AppTooltip>
        )}
        <span className="text-xs text-default-500 ml-auto">
          {idea.submitted_by?.name ?? `dev #${idea.submitted_by_dev_id}`}
          {idea.created_at && <> · {formatDateTime(idea.created_at)}</>}
        </span>
      </div>
    </button>
  );
}
