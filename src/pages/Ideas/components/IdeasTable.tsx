import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import React, { useEffect, useMemo, useState } from "react";
import { PLAN_PRIORITY_LABELS } from "../../../api/labels";
import { mcp } from "../../../api/managementClient";
import type { IdeaLite } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { Pagination } from "../../../components/Pagination";
import { TableColumnsMenu } from "../../../components/TableColumnsMenu";
import { normalizePaged } from "../../../lib/pagination";
import {
  getStoredVisibility, setStoredVisibility, type TableColumnSpec,
  type TableColumnVisibility,
} from "../../../lib/tableColumns";
import { formatDateTime } from "../../Plans/utils/formatDateTime";
import { PLANS_TABLE_CLASS_NAMES } from "../../Plans/utils/tableClassNames";
import type { IdeaFilters } from "../types/filters";
import { STATUS_COLOR, STATUS_LABEL } from "../utils/ideaChipColors";
import { filtersToServerParams } from "../utils/serializeFilters";
import { sortByCreatedAtDesc } from "../utils/sortIdeas";

const PAGE_SIZE = 25;
/** Polling para que ideas creadas desde el chat IA aparezcan sin refresh
 *  manual. 20s balancea "en tiempo real" vs carga sobre el backend. */
const IDEAS_REFETCH_MS = 20_000;

const HIDE_ON_SM = "hidden md:table-cell";
const HIDE_ON_MD = "hidden lg:table-cell";

type IdeasColumnKey =
  | "id"
  | "title"
  | "status"
  | "fe_project"
  | "priority"
  | "origin"
  | "team"
  | "author"
  | "created_at";

const COLUMNS: ReadonlyArray<TableColumnSpec<IdeasColumnKey>> = [
  { key: "id", label: "#", alwaysVisible: true },
  { key: "title", label: "Título", alwaysVisible: true },
  { key: "status", label: "Estado", alwaysVisible: true },
  { key: "fe_project", label: "Frontend" },
  { key: "priority", label: "Prio" },
  { key: "origin", label: "Origen" },
  { key: "team", label: "Team" },
  { key: "author", label: "Autor" },
  { key: "created_at", label: "Creada" },
];

const TABLE_ID = "ideas-table";

export interface IdeasTableProps {
  filters: IdeaFilters;
  onSelectIdea: (ideaId: number) => void;
}

export function IdeasTable({ filters, onSelectIdea }: IdeasTableProps) {
  const params = useMemo(() => filtersToServerParams(filters), [filters]);
  const queryKey = useMemo(() => JSON.stringify(params), [params]);

  const [columnVisibility, setColumnVisibility] = useState<
    TableColumnVisibility<IdeasColumnKey>
  >(() => getStoredVisibility(TABLE_ID, COLUMNS));

  useEffect(() => {
    setColumnVisibility(getStoredVisibility(TABLE_ID, COLUMNS));
  }, []);

  const handleColumnVisibilityChange = (
    next: TableColumnVisibility<IdeasColumnKey>,
  ) => {
    setColumnVisibility(next);
    setStoredVisibility(TABLE_ID, next);
  };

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

  const isCol = (k: IdeasColumnKey) => columnVisibility[k] !== false;
  const visibleColumns = COLUMNS.filter((c) => isCol(c.key));

  const responsiveClass = (key: IdeasColumnKey): string => {
    switch (key) {
      case "priority":
      case "team":
        return HIDE_ON_SM;
      case "fe_project":
      case "origin":
      case "author":
      case "created_at":
        return HIDE_ON_MD;
      default:
        return "";
    }
  };

  return (
    <div className="flex flex-col h-full gap-2">
      <div className="flex items-center justify-between gap-2 flex-wrap flex-shrink-0">
        <p className="text-xs text-default-500">
          {total} idea{total === 1 ? "" : "s"}
          {totalPages > 1 && <> · pág. {page} de {totalPages}</>}
        </p>
        <TableColumnsMenu
          columns={COLUMNS}
          value={columnVisibility}
          onChange={handleColumnVisibilityChange}
        />
      </div>
      <div className="flex-1 min-h-0 overflow-auto">
        <Table
          aria-label="Ideas"
          removeWrapper
          classNames={PLANS_TABLE_CLASS_NAMES}
          selectionMode="single"
          onRowAction={(key) => onSelectIdea(Number(key))}
        >
          <TableHeader columns={visibleColumns}>
            {(col) => (
              <TableColumn key={col.key} className={responsiveClass(col.key)}>
                {col.label}
              </TableColumn>
            )}
          </TableHeader>
          <TableBody items={items}>
            {(idea) => (
              <TableRow key={idea.id} className="cursor-pointer">
                {(columnKey) => (
                  <TableCell
                    className={responsiveClass(columnKey as IdeasColumnKey)}
                  >
                    {renderCell(idea, columnKey as IdeasColumnKey)}
                  </TableCell>
                )}
              </TableRow>
            )}
          </TableBody>
        </Table>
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

function renderCell(idea: IdeaLite, columnKey: IdeasColumnKey): React.ReactNode {
  switch (columnKey) {
    case "id":
      return <code className="text-xs text-default-600">#{idea.id}</code>;
    case "title":
      return <span className="text-sm">{idea.title}</span>;
    case "status":
      return (
        <Chip size="sm" variant="flat" color={STATUS_COLOR[idea.status]}>
          {STATUS_LABEL[idea.status]}
        </Chip>
      );
    case "fe_project":
      return (
        <code className="text-xs text-default-600">{idea.fe_project_slug}</code>
      );
    case "priority":
      return idea.priority ? (
        <Chip size="sm" variant="flat">{PLAN_PRIORITY_LABELS[idea.priority]}</Chip>
      ) : (
        <span className="text-default-400 text-xs">—</span>
      );
    case "origin":
      return idea.client_ref ? (
        <span
          className="text-xs text-default-600"
          title={`Cliente: ${idea.client_ref}`}
        >
          Cliente
        </span>
      ) : idea.demand ? (
        <span
          className="text-xs text-default-600"
          title={`Demanda: ${idea.demand}`}
        >
          Demanda
        </span>
      ) : (
        <span className="text-default-400 text-xs">—</span>
      );
    case "team":
      return idea.owner_team_role_slug ? (
        <code className="text-xs text-default-600">
          {idea.owner_team_role_slug}
        </code>
      ) : (
        <span className="text-default-400 text-xs">—</span>
      );
    case "author":
      return idea.submitted_by ? (
        <span className="text-xs text-default-600">
          {idea.submitted_by.name}
        </span>
      ) : (
        <span className="text-xs text-default-500">
          dev #{idea.submitted_by_dev_id}
        </span>
      );
    case "created_at":
      return idea.created_at ? (
        <span className="text-xs text-default-600">
          {formatDateTime(idea.created_at)}
        </span>
      ) : (
        <span className="text-default-400 text-xs">—</span>
      );
  }
}
