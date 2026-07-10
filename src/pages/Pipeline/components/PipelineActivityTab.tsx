import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Select, SelectItem } from "@heroui/select";
import { Spinner } from "@heroui/spinner";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { RotateCw, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { mcp } from "../../../api/managementClient";
import { planEventKindLabel } from "../../../api/labels";
import type { PipelinePlanEvent, ServiceLite } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { Pagination } from "../../../components/Pagination";
import { PlanEventPayload } from "../../../components/PlanEventPayload";
import { Selector } from "../../../components/Selector";
import { normalizePaged } from "../../../lib/pagination";
import { formatDateTime } from "../../Plans/utils/formatDateTime";

interface ServiceItem { value: string; label: string }

// Kinds del pipeline que emite `GET /plan_events`. Etiqueta desde el
// registry compartido (planEventKindLabel).
const PIPELINE_EVENT_KINDS = [
  "feasibility",
  "triage_routed",
  "triage_done",
  "design_questions",
  "design_answered",
  "design_ready",
  "design_approved",
  "feature_queued",
  "feature_questions",
  "feature_ready_review",
  "feature_merged",
];

const PAGE_SIZE = 60;

interface FiltrosState {
  kind: string;
  scopeId: string;
}

/** Timeline cross-plan del pipeline (`GET /plan_events`). Filtros server-side
 *  por kind + scope_id (service) + paginación numerada offset (directiva
 *  #1835). Reusa PlanEventPayload para el render enriquecido de cada evento. */
export function PipelineActivityTab() {
  const [filtros, setFiltros] = useState<FiltrosState>({ kind: "", scopeId: "" });

  const filterKey = useMemo(
    () => JSON.stringify(filtros),
    [filtros],
  );

  const [page, setPage] = useState<number>(1);
  useEffect(() => {
    setPage(1);
  }, [filterKey]);

  const { data, isLoading, error, isFetching, refetch } = useQuery({
    queryKey: ["getListarPlanEvents", filterKey, page],
    queryFn: async () => {
      const params: Record<string, string | number> = {
        page, page_size: PAGE_SIZE,
      };
      if (filtros.kind) params.kind = filtros.kind;
      if (filtros.scopeId) params.scope_id = filtros.scopeId;
      const raw = (
        await mcp.get("/api/management/plan_events", { params })
      ).data;
      return normalizePaged<PipelinePlanEvent>(raw);
    },
    placeholderData: keepPreviousData,
  });

  const events = useMemo(
    () => (data?.items ?? []).filter(Boolean),
    [data],
  );
  const total = data?.total ?? events.length;
  const totalPages = data?.total_pages ?? 1;
  const hasFilters = Boolean(filtros.kind || filtros.scopeId);

  return (
    <div className="flex flex-col gap-4 h-full overflow-hidden">
      <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4 md:gap-5 xl:gap-6 items-end flex-shrink-0">
        <div className="col-span-4 md:col-span-4 xl:col-span-5">
          <Selector<ServiceItem>
            query={{
              key: ["getListarServicesPipeline"],
              fn: async () => {
                const services = (
                  await mcp.get<ServiceLite[]>("/api/management/services")
                ).data;
                return (services ?? [])
                  .filter(Boolean)
                  .map((s) => ({ value: s.slug, label: s.name || s.slug }));
              },
              staleTime: 5 * 60_000,
            }}
            getKey={(i) => i.value}
            getPrimary={(i) => i.label}
            getSecondary={(i) => i.value}
            value={filtros.scopeId}
            onChange={(v) => setFiltros((p) => ({ ...p, scopeId: v ?? "" }))}
            includeNone
            noneLabel="Todos los scopes"
            label="Scope (service)"
            searchable
            ariaLabel="Filtrar eventos por scope"
          />
        </div>
        <div className="col-span-4 md:col-span-2 xl:col-span-4">
          <Select
            size="sm"
            variant="bordered"
            label="Tipo de evento"
            selectedKeys={filtros.kind ? new Set([filtros.kind]) : new Set()}
            onSelectionChange={(keys) => {
              const k = Array.from(keys)[0] as string | undefined;
              setFiltros((p) => ({ ...p, kind: k ?? "" }));
            }}
            aria-label="Filtrar eventos por tipo"
          >
            <>
              <SelectItem key="">Todos</SelectItem>
              {PIPELINE_EVENT_KINDS.map((k) => (
                <SelectItem key={k}>{planEventKindLabel(k)}</SelectItem>
              ))}
            </>
          </Select>
        </div>
        <div className="col-span-4 md:col-span-2 xl:col-span-3 flex flex-wrap items-center justify-end gap-1">
          {hasFilters && (
            <Button
              size="sm"
              variant="light"
              startContent={<X size={14} />}
              onPress={() => setFiltros({ kind: "", scopeId: "" })}
            >
              Limpiar
            </Button>
          )}
          <Button
            size="sm"
            variant="flat"
            startContent={<RotateCw size={14} />}
            isLoading={isFetching}
            onPress={() => refetch()}
          >
            Recargar
          </Button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto">
        {isLoading ? (
          <Spinner size="sm" label="Cargando actividad del pipeline…" />
        ) : error ? (
          <ApiErrorMessage error={error} />
        ) : events.length === 0 ? (
          <p className="text-default-500 mt-2">
            {hasFilters
              ? "No hay eventos que matcheen estos filtros."
              : "No hay actividad del pipeline visible para vos todavía."}
          </p>
        ) : (
          <div className="space-y-2">
            <p className="text-xs text-default-500">
              {total} evento{total === 1 ? "" : "s"}
              {totalPages > 1 && <> · pág. {page} de {totalPages}</>}.
            </p>
            <ul className="space-y-2">
              {events.map((ev) => (
                <li
                  key={ev.id}
                  className="border border-default-200 rounded-md p-3 space-y-1"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Chip size="sm" variant="flat" color="secondary">
                      {planEventKindLabel(ev.kind)}
                    </Chip>
                    <code className="text-xs text-default-500">
                      plan #{ev.plan_id}
                    </code>
                    {ev.scope_id && (
                      <code className="text-xs text-default-400">
                        {ev.scope_id}
                      </code>
                    )}
                    <span className="ml-auto text-xs text-default-400">
                      {formatDateTime(ev.created_at)}
                    </span>
                  </div>
                  <PlanEventPayload
                    kind={ev.kind}
                    payload={ev.payload ?? null}
                    omitUnknownPayload
                  />
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <Pagination
        page={page}
        totalPages={totalPages}
        onPageChange={setPage}
        isFetching={isFetching}
      />
    </div>
  );
}
