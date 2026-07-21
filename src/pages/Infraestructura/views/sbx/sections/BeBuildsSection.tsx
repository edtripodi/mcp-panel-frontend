import { Button } from "@heroui/button";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Hammer, Rocket } from "lucide-react";
import { useState } from "react";
import {
  listServiceBuilds,
  postBeDeploy,
  postServiceBuild,
} from "../../../../../api/managementClient";
import type {
  BuildRequest,
  LocalDev,
  PostServiceBuildBody,
  PostServiceBuildResponse,
} from "../../../../../api/types";
import { ApiErrorMessage } from "../../../../../components/ApiErrorMessage";
import { AppTooltip } from "../../../../../components/ChartTooltipCard";
import { DevName } from "../../../../../components/DevName";
import { useWorkspace } from "../../../../../contexts/WorkspaceContext";
import { BuildConfirmModal } from "../../../../Sandbox/components/builds/BuildConfirmModal";
import { BuildStatusChip } from "../../../../Sandbox/components/builds/BuildStatusChip";
import { canBuildPush } from "../../../../Sandbox/utils/buildCaps";
import { formatDateTime } from "../../../../Plans/utils/formatDateTime";
import { formatRelative } from "../../../../Sandbox/utils/formatRelative";
import { useInfraFilters } from "../../../hooks/useInfraFilters";
import { BeDeployConfirmModal } from "../../shared/BeDeployConfirmModal";
import { BeDeployProgressModal } from "../../shared/BeDeployProgressModal";

interface Props {
  serviceSlug: string;
  devsById: Map<number, LocalDev>;
  onOpenDrawer: (key: string) => void;
}

type DeployView =
  | { kind: "confirm"; version: string }
  | { kind: "progress"; version: string; remoteDeployId: number }
  | null;

/** Tabla simplificada de builds del service seleccionado + trigger propio
 *  (self-contained `BuildConfirmModal` — no sube al `SbxBeView`, evita
 *  anidamiento de modales). Reutiliza queryKey `["listServiceBuilds"]`
 *  para dedup con `SbxBeBuildsHint`.
 *
 *  Fase B2 de #2147: por fila `success` con `result.version`, botón
 *  "Deployar a prod" (icono Rocket + tooltip). Gate: capability
 *  `promote_prod` scoped a `service:<slug>` — el user con `build_push_be`
 *  pero sin `promote_prod` ve el botón disabled con tooltip explicativo.
 *  Los modals de confirm/progress se comparten 1:1 con `ProdBeView`. */
export function BeBuildsSection({ serviceSlug, devsById, onOpenDrawer }: Props) {
  const { has } = useWorkspace();
  const qc = useQueryClient();
  const { patchFilters } = useInfraFilters();
  const canBuild = canBuildPush(has, serviceSlug);
  const canDeploy = has("promote_prod", {
    type: "service",
    id: serviceSlug,
  });
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deployView, setDeployView] = useState<DeployView>(null);

  const buildsQuery = useQuery({
    queryKey: ["listServiceBuilds"],
    queryFn: listServiceBuilds,
    staleTime: 15_000,
    refetchOnMount: false,
  });

  const serviceItem = buildsQuery.data?.items.find(
    (it) => it.service_slug === serviceSlug,
  );
  const history: BuildRequest[] = serviceItem?.history ?? [];

  const triggerMutation = useMutation<
    PostServiceBuildResponse,
    unknown,
    PostServiceBuildBody
  >({
    mutationFn: (body) => postServiceBuild(serviceSlug, body),
    onSuccess: () => {
      setConfirmOpen(false);
      qc.invalidateQueries({ queryKey: ["listServiceBuilds"] });
    },
  });

  const deployMutation = useMutation({
    mutationFn: (input: { version: string }) =>
      postBeDeploy(serviceSlug, { version: input.version }),
    onSuccess: (data, variables) => {
      if (data.remote_deploy_id != null) {
        setDeployView({
          kind: "progress",
          version: variables.version,
          remoteDeployId: data.remote_deploy_id,
        });
      } else {
        setDeployView(null);
      }
      qc.invalidateQueries({ queryKey: ["infra", "prod", "be", "deploys"] });
    },
  });

  const handleJumpToProd = () => {
    patchFilters({
      env: "prod",
      stack: "be",
      slug: serviceSlug,
      drawer: null,
    });
  };

  return (
    <section aria-labelledby="be-builds-heading" className="space-y-2">
      <div className="flex items-center justify-between">
        <h3
          id="be-builds-heading"
          className="text-xs font-semibold text-default-700 uppercase tracking-wide"
        >
          Builds ({history.length})
        </h3>
        <AppTooltip
          variant="dense"
          title="Construir"
          footer={
            canBuild
              ? "Dispara un build+push al registry"
              : "Requiere capability build_push_be sobre este service"
          }
          placement="top"
        >
          <span className="inline-flex">
            <Button
              size="sm"
              variant="light"
              color="primary"
              isDisabled={!canBuild}
              startContent={<Hammer size={14} />}
              onPress={() => setConfirmOpen(true)}
            >
              Construir
            </Button>
          </span>
        </AppTooltip>
      </div>

      {buildsQuery.error && <ApiErrorMessage error={buildsQuery.error} />}

      {history.length === 0 ? (
        <p className="text-xs text-default-500 border border-dashed border-divider rounded-md p-4 text-center">
          Sin builds registrados. Disparalo con "Construir".
        </p>
      ) : (
        <div className="border border-default-200 rounded-md overflow-hidden">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-default-700 uppercase tracking-wide">
                <ThSticky>Ref</ThSticky>
                <ThSticky>Status</ThSticky>
                <ThSticky>Version</ThSticky>
                <ThSticky>Dev</ThSticky>
                <ThSticky>Cuándo</ThSticky>
                <ThSticky align="right">Acciones</ThSticky>
              </tr>
            </thead>
            <tbody>
              {history.slice(0, 8).map((b) => {
                const canDeployThis =
                  b.status === "success" && !!b.result?.version;
                return (
                  <tr
                    key={b.id}
                    className="border-t border-default-200 hover:bg-default-50 cursor-pointer"
                    onClick={() => onOpenDrawer(`build:${b.id}`)}
                  >
                    <td className="px-3 py-1.5 align-middle">
                      <code className="text-default-700">{b.git_ref}</code>
                    </td>
                    <td className="px-3 py-1.5 align-middle">
                      <BuildStatusChip status={b.status} />
                    </td>
                    <td className="px-3 py-1.5 align-middle">
                      {b.result?.version ? (
                        <code className="text-[11px]">{b.result.version}</code>
                      ) : (
                        <span className="text-default-400">—</span>
                      )}
                    </td>
                    <td className="px-3 py-1.5 align-middle">
                      {b.requested_by_dev_id != null ? (
                        <DevName
                          devId={b.requested_by_dev_id}
                          devsById={devsById}
                        />
                      ) : (
                        <span className="text-default-400">—</span>
                      )}
                    </td>
                    <td className="px-3 py-1.5 align-middle">
                      <AppTooltip
                        variant="action"
                        title={formatDateTime(b.created_at)}
                        placement="top"
                      >
                        <span className="text-default-700 cursor-help">
                          {formatRelative(b.created_at)}
                        </span>
                      </AppTooltip>
                    </td>
                    <td
                      className="px-3 py-1.5 align-middle text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {canDeployThis ? (
                        <AppTooltip
                          variant="dense"
                          title="Deployar a producción"
                          footer={
                            canDeploy
                              ? "Promueve esta version al entorno productivo"
                              : "Requiere capability promote_prod sobre este service"
                          }
                          placement="top"
                        >
                          <span className="inline-flex">
                            <Button
                              size="sm"
                              isIconOnly
                              variant="light"
                              color="warning"
                              aria-label="Deployar a producción"
                              isDisabled={!canDeploy}
                              onPress={() =>
                                setDeployView({
                                  kind: "confirm",
                                  version: b.result!.version,
                                })
                              }
                            >
                              <Rocket size={14} />
                            </Button>
                          </span>
                        </AppTooltip>
                      ) : (
                        <span className="text-default-300 text-[11px]">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {confirmOpen && (
        <BuildConfirmModal
          serviceSlug={serviceSlug}
          mutation={triggerMutation}
          onClose={() => {
            setConfirmOpen(false);
            triggerMutation.reset();
          }}
        />
      )}

      {deployView?.kind === "confirm" && (
        <BeDeployConfirmModal
          serviceSlug={serviceSlug}
          version={deployView.version}
          isPending={deployMutation.isPending}
          error={deployMutation.error}
          onConfirm={() =>
            deployMutation.mutate({ version: deployView.version })
          }
          onCancel={() => {
            setDeployView(null);
            deployMutation.reset();
          }}
        />
      )}

      {deployView?.kind === "progress" && (
        <BeDeployProgressModal
          serviceSlug={serviceSlug}
          remoteDeployId={deployView.remoteDeployId}
          onClose={() => {
            setDeployView(null);
            qc.invalidateQueries({
              queryKey: ["infra", "prod", "be", "deploys"],
            });
          }}
          terminalExtraActions={
            <Button
              size="sm"
              variant="light"
              color="primary"
              onPress={() => {
                setDeployView(null);
                qc.invalidateQueries({
                  queryKey: ["infra", "prod", "be", "deploys"],
                });
                handleJumpToProd();
              }}
            >
              Ver en Prod/BE
            </Button>
          }
        />
      )}
    </section>
  );
}

function ThSticky({
  children,
  align = "left",
}: {
  children: React.ReactNode;
  align?: "left" | "right";
}) {
  return (
    <th
      className={[
        "sticky top-0 z-10 bg-default-100 px-3 py-2 font-semibold",
        align === "right" ? "text-right" : "text-left",
      ].join(" ")}
    >
      {children}
    </th>
  );
}
