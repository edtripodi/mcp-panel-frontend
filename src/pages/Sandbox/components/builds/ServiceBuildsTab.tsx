import { Button } from "@heroui/button";
import { Spinner } from "@heroui/spinner";
import { Tooltip } from "@heroui/tooltip";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Hammer } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  getServiceBuild, listServiceBuilds, postServiceBuild,
} from "../../../../api/managementClient";
import type {
  BuildRequest, BuildsListItem, LocalDev, PostServiceBuildBody,
  PostServiceBuildResponse,
} from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { useWorkspace } from "../../../../contexts/WorkspaceContext";
import { canBuildPush } from "../../utils/buildCaps";
import { isBuildTerminal } from "../../utils/buildStatus";
import { BuildConfirmModal } from "./BuildConfirmModal";
import { BuildHistoryTable } from "./BuildHistoryTable";
import { LatestBuildCard } from "./LatestBuildCard";

const BUILDS_STALE_MS = 30 * 1000;
const POLL_INTERVAL_MS = 3_000;

export interface ServiceBuildsTabProps {
  serviceSlug: string;
  devsById: Map<number, LocalDev>;
}

/** Tab "Builds" del drawer de un service. Consume `listServiceBuilds`
 *  cross-backend con la MISMA queryKey que `CrossBackendBuildsSection`
 *  (dedup automático de TanStack Query — un solo fetch en vuelo).
 *
 *  Polling en vivo del build activo (activeRequestId) → subplan #2109. */
export function ServiceBuildsTab(
  { serviceSlug, devsById }: ServiceBuildsTabProps,
) {
  const { has } = useWorkspace();
  const qc = useQueryClient();
  const canBuild = canBuildPush(has, serviceSlug);

  const [modalOpen, setModalOpen] = useState(false);
  const [activeRequestId, setActiveRequestId] = useState<number | null>(null);

  const buildsQuery = useQuery({
    queryKey: ["listServiceBuilds"],
    queryFn: listServiceBuilds,
    staleTime: BUILDS_STALE_MS,
    refetchOnMount: false,
  });

  const buildMutation = useMutation<
    PostServiceBuildResponse, unknown, PostServiceBuildBody
  >({
    // build NO idempotente — sin retry (evita duplicar la request en el
    // registry si TanStack Query decide reintentar por default).
    retry: false,
    mutationFn: (body) => postServiceBuild(serviceSlug, body),
    onSuccess: ({ id }) => {
      setActiveRequestId(id);
      qc.invalidateQueries({ queryKey: ["listServiceBuilds"] });
      setModalOpen(false);
    },
  });

  // Poll del build activo. Se detiene automáticamente al alcanzar estado
  // terminal. `refetchIntervalInBackground: false` pausa cuando la pestaña
  // no está visible. Sin retry porque el propio polling reintenta cada 3s.
  const buildQuery = useQuery({
    queryKey: ["getServiceBuild", serviceSlug, activeRequestId],
    queryFn: () => getServiceBuild(serviceSlug, activeRequestId!),
    enabled: activeRequestId !== null,
    staleTime: 0,
    retry: false,
    refetchOnMount: false,
    refetchIntervalInBackground: false,
    refetchInterval: (q) => {
      const s = q.state.data?.status;
      if (!s) return POLL_INTERVAL_MS;
      return isBuildTerminal(s) ? false : POLL_INTERVAL_MS;
    },
  });

  // Invalidar `listServiceBuilds` UNA SOLA vez al pasar a terminal para que
  // la tarjeta y el historial reflejen el resultado final. `prevTerminalRef`
  // evita double-fire por re-render. Se resetea cuando cambia el request.
  const prevTerminalRef = useRef(false);
  useEffect(() => {
    prevTerminalRef.current = false;
  }, [activeRequestId]);
  const activeStatus = buildQuery.data?.status;
  useEffect(() => {
    if (!activeStatus) return;
    if (!isBuildTerminal(activeStatus)) return;
    if (prevTerminalRef.current) return;
    prevTerminalRef.current = true;
    qc.invalidateQueries({ queryKey: ["listServiceBuilds"] });
  }, [activeStatus, qc]);

  const serviceEntry: BuildsListItem | null = useMemo(() => {
    const items = buildsQuery.data?.items ?? [];
    return items.find((it) => it.service_slug === serviceSlug) ?? null;
  }, [buildsQuery.data, serviceSlug]);

  // Prefiero `buildQuery.data` (en vivo) cuando coincide con el `last` del
  // listado — así la tarjeta refleja el poll sin esperar la invalidación.
  const listLast = serviceEntry?.last ?? null;
  const latest: BuildRequest | null = buildQuery.data
    && listLast
    && buildQuery.data.id === listLast.id
    ? buildQuery.data
    : listLast;
  const history = serviceEntry?.history ?? [];

  return (
    <div className="flex flex-col gap-3">
      {/* Bloque warning: gap prod (directive #2085). */}
      <section className="border border-warning-200 rounded-lg p-3 bg-warning-50/40 flex items-start gap-3">
        <AlertTriangle
          size={16}
          className="text-warning-600 shrink-0 mt-0.5"
        />
        <p className="text-xs text-default-700">
          <span className="font-semibold text-foreground">
            Versión en producción no disponible aún.
          </span>{" "}
          Este historial es de buildeo+push al registry, no de deploy. El
          endpoint de "qué versión corre en prod" (contraparte de{" "}
          <code>prod_status</code> del FE) todavía no existe.
        </p>
      </section>

      {buildsQuery.isLoading ? (
        <div className="p-3">
          <Spinner size="sm" label="Cargando builds…" />
        </div>
      ) : buildsQuery.error ? (
        <ApiErrorMessage error={buildsQuery.error} />
      ) : (
        <>
          <LatestBuildCard build={latest} devsById={devsById} />
          {buildQuery.error != null && (
            <ApiErrorMessage error={buildQuery.error} />
          )}

          <div className="space-y-2">
            {buildMutation.error != null && (
              <ApiErrorMessage error={buildMutation.error} />
            )}
            <div className="flex flex-wrap gap-2">
              {canBuild ? (
                <Button
                  size="sm"
                  color="primary"
                  variant="flat"
                  startContent={<Hammer size={14} />}
                  isDisabled={buildMutation.isPending}
                  isLoading={buildMutation.isPending}
                  onPress={() => setModalOpen(true)}
                >
                  Build a producción
                </Button>
              ) : (
                <Tooltip
                  content="Necesitás la capability build_push_be sobre este service"
                  placement="top"
                >
                  {/* span wrapper: HeroUI no dispara mouseenter en <Button
                      isDisabled>. Regla B del agente estructura-ui-ux. */}
                  <span tabIndex={0}>
                    <Button
                      size="sm"
                      color="primary"
                      variant="flat"
                      startContent={<Hammer size={14} />}
                      isDisabled
                    >
                      Build a producción
                    </Button>
                  </span>
                </Tooltip>
              )}
            </div>
          </div>

          <BuildHistoryTable builds={history} devsById={devsById} />
        </>
      )}

      {modalOpen && (
        <BuildConfirmModal
          serviceSlug={serviceSlug}
          onClose={() => setModalOpen(false)}
          mutation={buildMutation}
        />
      )}
    </div>
  );
}
