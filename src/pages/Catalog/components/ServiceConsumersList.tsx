import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { mcp } from "../../../api/managementClient";
import type { ServiceConsumersResponse } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";

export interface ServiceConsumersListProps {
  slug: string;
  onOpenFrontend: (feSlug: string) => void;
}

export function ServiceConsumersList({
  slug,
  onOpenFrontend,
}: ServiceConsumersListProps) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["getServiceConsumers", slug],
    queryFn: async () => (
      await mcp.get<ServiceConsumersResponse>(
        `/api/management/services/${encodeURIComponent(slug)}/consumers`,
      )
    ).data,
    staleTime: 60_000,
  });

  if (isLoading) return <Spinner size="sm" label="Cargando consumers…" />;
  if (error) return <ApiErrorMessage error={error} />;

  const consumers = (data?.consumers ?? []).filter(Boolean);
  if (consumers.length === 0) {
    return (
      <p className="text-default-500 text-sm">
        Ningún frontend project del catálogo declara consumir este service.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-default-500">
        {data?.total ?? consumers.length} frontend{(data?.total ?? consumers.length) === 1 ? "" : "s"} consumen este service.
      </p>
      <ul className="flex flex-col gap-2">
        {consumers.map((c) => (
          <li key={c.slug}>
            <button
              type="button"
              onClick={() => onOpenFrontend(c.slug)}
              className="w-full text-left flex items-center justify-between gap-3 px-3 py-2 rounded-md border border-divider hover:bg-default-50 transition min-h-11"
            >
              <span className="flex flex-col">
                <span className="text-sm text-foreground font-medium">
                  {c.name ?? "Frontend sin nombre"}
                </span>
                <code className="text-xs text-default-500">{c.slug}</code>
              </span>
              {c.stack && (
                <Chip size="sm" variant="flat" color="secondary">
                  {c.stack}
                </Chip>
              )}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
