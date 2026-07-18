import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { mcp } from "../../../api/managementClient";
import type { IdeaLite, IdeaStatus } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import {
  STATUS_COLOR, STATUS_LABEL,
} from "../../Ideas/utils/ideaChipColors";

const PAGE_SIZE = 10;

interface IdeasListResponse {
  items?: IdeaLite[];
  results?: IdeaLite[];
  total?: number;
}

/** Lista compacta de ideas (top N por default del BE, ordenadas por
 *  created_at desc). Cada row muestra status + título con link al
 *  detalle. */
export function IdeasSummaryCard() {
  const q = useQuery({
    queryKey: ["home-ideas-list"],
    queryFn: async () => {
      const raw = await mcp.get<IdeasListResponse | IdeaLite[]>(
        "/api/management/ideas",
        { params: { page: 1, page_size: PAGE_SIZE } },
      );
      const data: unknown = raw.data;
      if (Array.isArray(data)) {
        return { items: data as IdeaLite[], total: data.length };
      }
      const d = data as IdeasListResponse;
      const items = d?.items ?? d?.results ?? [];
      return { items, total: d?.total ?? items.length };
    },
    staleTime: 60_000,
  });

  const items = q.data?.items ?? [];
  const total = q.data?.total ?? 0;

  return (
    <Card shadow="sm" className="flex flex-col h-full min-h-0">
      <CardHeader className="flex flex-col items-start gap-1 flex-shrink-0 pb-2">
        <div className="flex items-center gap-2 w-full">
          <Sparkles size={16} className="text-default-500" />
          <h2 className="text-base font-semibold text-foreground">
            Ideas
          </h2>
          <Chip size="sm" variant="flat" className="ml-1">
            {total}
          </Chip>
          <Link
            to="/ideas"
            className="ml-auto inline-flex items-center gap-1 text-xs text-primary hover:underline"
          >
            Ver todas <ArrowUpRight size={12} />
          </Link>
        </div>
      </CardHeader>
      <CardBody className="gap-1 flex-1 min-h-0 overflow-y-auto pt-0">
        {q.isLoading && (
          <div className="flex items-center gap-2 text-default-500">
            <Spinner size="sm" />
            <span className="text-sm">Cargando ideas…</span>
          </div>
        )}
        {q.error && <ApiErrorMessage error={q.error} />}
        {!q.isLoading && !q.error && items.length === 0 && (
          <p className="text-sm text-default-500">
            Sin ideas registradas.
          </p>
        )}
        <ul className="flex flex-col gap-1">
          {items.map((it) => (
            <IdeaRow key={it.id} idea={it} />
          ))}
        </ul>
      </CardBody>
    </Card>
  );
}

function IdeaRow({ idea }: { idea: IdeaLite }) {
  const statusColor = STATUS_COLOR[idea.status as IdeaStatus] ?? "default";
  const statusLabel = STATUS_LABEL[idea.status as IdeaStatus] ?? idea.status;
  return (
    <li>
      <Link
        to={`/ideas?id=${idea.id}`}
        className="flex items-center gap-1.5 rounded px-1.5 py-1 hover:bg-default-100 group"
        title={idea.title}
      >
        <Chip
          size="sm"
          variant="flat"
          color={statusColor}
          className="h-4 shrink-0"
        >
          {statusLabel}
        </Chip>
        <span className="text-[11px] text-default-400 tabular-nums shrink-0">
          #{idea.id}
        </span>
        <span className="text-xs text-foreground truncate group-hover:text-primary">
          {idea.title}
        </span>
      </Link>
    </li>
  );
}
