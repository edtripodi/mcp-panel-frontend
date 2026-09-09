import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Popover, PopoverContent, PopoverTrigger } from "@heroui/popover";
import { Spinner } from "@heroui/spinner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Hammer, RefreshCw } from "lucide-react";
import { listServiceBuilds } from "../../../../api/managementClient";
import type { LocalDev } from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { AppTooltip } from "../../../../components/ChartTooltipCard";
import { BuildStatusChip } from "../../../Sandbox/components/builds/BuildStatusChip";
import type { ServiceDetailTab } from "../../../Sandbox/types/serviceDetailTab";
import { formatDateTime } from "../../../Plans/utils/formatDateTime";
import { formatRelative } from "../../../Sandbox/utils/formatRelative";

interface Props {
  devsById: Map<number, LocalDev>;
  onSelectService: (slug: string, tab?: ServiceDetailTab) => void;
}

/** Botón + Popover con el listado compacto de los últimos builds por
 *  backend. Reemplaza al ex-`CrossBackendBuildsSection` que vivía en el
 *  empty state — ahora es una hint opt-in que no compite con `SandboxAuditView`
 *  por espacio visual. Comparte cache con `ServiceBuildsTab` vía la queryKey
 *  `["listServiceBuilds"]` (dedup automático de TanStack Query). */
export function SbxBeBuildsHint({ devsById, onSelectService }: Props) {
  const qc = useQueryClient();
  const buildsQuery = useQuery({
    queryKey: ["listServiceBuilds"],
    queryFn: listServiceBuilds,
    staleTime: 30 * 1000,
    refetchOnMount: false,
  });

  const items = buildsQuery.data?.items ?? [];

  return (
    <Popover placement="bottom-end">
      <PopoverTrigger>
        <Button
          size="sm"
          variant="light"
          startContent={<Hammer size={14} />}
          aria-label="Ver últimos builds"
        >
          Builds
          {items.length > 0 && (
            <Chip size="sm" variant="flat" color="default" className="ml-1">
              {items.length}
            </Chip>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="p-0 w-[520px] max-w-[95vw]">
        <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-divider flex-shrink-0">
          <h3 className="text-sm font-semibold text-foreground">
            Últimos builds
          </h3>
          <Button
            size="sm"
            isIconOnly
            variant="light"
            aria-label="Refrescar builds"
            isLoading={buildsQuery.isFetching}
            onPress={() =>
              qc.invalidateQueries({ queryKey: ["listServiceBuilds"] })
            }
          >
            <RefreshCw size={13} />
          </Button>
        </div>
        <div className="max-h-[360px] overflow-auto">
          {buildsQuery.error != null ? (
            <div className="p-3">
              <ApiErrorMessage error={buildsQuery.error} />
            </div>
          ) : buildsQuery.isLoading ? (
            <div className="p-3">
              <Spinner size="sm" label="Cargando builds…" />
            </div>
          ) : items.length === 0 ? (
            <p className="text-default-500 text-xs p-3">
              Ningún build registrado aún.
            </p>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="text-default-700 uppercase tracking-wide text-[10px]">
                  <th className="sticky top-0 z-10 bg-default-100 text-left px-3 py-1.5 font-semibold">
                    Service
                  </th>
                  <th className="sticky top-0 z-10 bg-default-100 text-left px-3 py-1.5 font-semibold">
                    Status
                  </th>
                  <th className="sticky top-0 z-10 bg-default-100 text-left px-3 py-1.5 font-semibold">
                    Version
                  </th>
                  <th className="sticky top-0 z-10 bg-default-100 text-left px-3 py-1.5 font-semibold">
                    Cuándo
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((it) => {
                  const b = it.last;
                  // `requested_by` (objeto embebido) primero; `devsById` como
                  // fallback cuando el BE no lo mande (bug #2125).
                  const devName =
                    b?.requested_by?.name ??
                    (b?.requested_by?.id != null
                      ? devsById.get(b.requested_by.id)?.name ?? null
                      : null);
                  return (
                    <tr
                      key={it.service_slug}
                      className="border-t border-default-200 hover:bg-default-50 cursor-pointer"
                      onClick={() => onSelectService(it.service_slug, "builds")}
                    >
                      <td className="px-3 py-1.5 align-middle">
                        <code className="text-foreground">
                          {it.service_slug}
                        </code>
                      </td>
                      <td className="px-3 py-1.5 align-middle">
                        {b ? (
                          <BuildStatusChip status={b.status} />
                        ) : (
                          <span className="text-default-400 text-[11px]">
                            nunca
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-1.5 align-middle">
                        {b?.result?.version ? (
                          <code className="text-[11px]">
                            {b.result.version}
                          </code>
                        ) : (
                          <span className="text-default-400">—</span>
                        )}
                      </td>
                      <td className="px-3 py-1.5 align-middle">
                        {b ? (
                          <AppTooltip
                            variant="action"
                            title={
                              devName
                                ? `${formatDateTime(b.created_at)} · ${devName}`
                                : formatDateTime(b.created_at)
                            }
                            placement="top"
                          >
                            <span className="text-default-700 cursor-help">
                              {formatRelative(b.created_at)}
                            </span>
                          </AppTooltip>
                        ) : (
                          <span className="text-default-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
