import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from "@heroui/modal";
import { Spinner } from "@heroui/spinner";
import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  getBeDeploy,
  listBeDeploys,
  postBeDeploy,
} from "../../../../api/managementClient";
import type {
  BeDeployRequest,
  BeDeployStep,
  BeDeploysListItem,
} from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { formatDateTime } from "../../../Plans/utils/formatDateTime";
import { formatRelative } from "../../../Sandbox/utils/formatRelative";
import { InfraDetailDrawer } from "../../components/InfraDetailDrawer";
import { useInfraFilters } from "../../hooks/useInfraFilters";
import { ProdBeDetailPanel } from "./ProdBeDetailPanel";
import { ProdBeMinicardList } from "./ProdBeMinicardList";

type ConfirmView =
  | { kind: "confirm"; serviceSlug: string; version: string }
  | null;

/** Vista Prod/BE (Fase 2 de #2114, integra directive #2091). Layout 2col +
 *  drawer. Historial de deploys + acción "Deployar" desde builds pusheadas
 *  al registry. Polling condicional: UN solo query global
 *  `["infra","prod","be","deploys"]` con `refetchInterval=2000` cuando hay
 *  al menos un deploy en `running` o `requested` (evita saturar el back
 *  con poll individual por slug).
 *
 *  Capability gate: `promote_prod` scoped a `service:<slug>` — requiere
 *  grant explícito. El botón "Deployar" se ve disabled si el user no la
 *  tiene sobre ese service. */
export function ProdBeView() {
  const { filters, patchFilters } = useInfraFilters();
  const qc = useQueryClient();
  const [confirmView, setConfirmView] = useState<ConfirmView>(null);
  const [progressDeployId, setProgressDeployId] = useState<{
    serviceSlug: string;
    remoteDeployId: number;
  } | null>(null);

  const deploysQuery = useQuery({
    queryKey: ["infra", "prod", "be", "deploys"],
    queryFn: listBeDeploys,
    refetchInterval: (query) => {
      const data = query.state.data;
      if (!data) return false;
      const anyActive = data.items.some(
        (item) =>
          item.last?.status === "running" ||
          item.last?.status === "requested",
      );
      return anyActive ? 2000 : false;
    },
  });

  const deployMutation = useMutation({
    mutationFn: (input: { serviceSlug: string; version: string }) =>
      postBeDeploy(input.serviceSlug, { version: input.version }),
    onSuccess: (data) => {
      setConfirmView(null);
      if (data.remote_deploy_id != null) {
        setProgressDeployId({
          serviceSlug: data.service_slug,
          remoteDeployId: data.remote_deploy_id,
        });
      }
      qc.invalidateQueries({ queryKey: ["infra", "prod", "be", "deploys"] });
    },
  });

  const selectedItem: BeDeploysListItem | null = useMemo(() => {
    if (!filters.slug || !deploysQuery.data) return null;
    return (
      deploysQuery.data.items.find(
        (it) => it.service_slug === filters.slug,
      ) ?? null
    );
  }, [filters.slug, deploysQuery.data]);

  const handleDeploy = (input: { serviceSlug: string; version: string }) => {
    setConfirmView({ kind: "confirm", ...input });
  };

  return (
    <div className="flex flex-col gap-3 flex-1 min-h-0">
      {deploysQuery.isLoading && (
        <div className="flex items-center gap-2 text-default-500 flex-shrink-0">
          <Spinner size="sm" />
          <span className="text-sm">Cargando deploys de producción…</span>
        </div>
      )}

      {deploysQuery.error && <ApiErrorMessage error={deploysQuery.error} />}

      {deploysQuery.data && (
        <div className="grid grid-cols-1 xl:grid-cols-5 gap-4 flex-1 min-h-0 overflow-hidden">
          <div className="xl:col-span-1 flex flex-col min-h-0 overflow-hidden border border-divider rounded-lg bg-content1">
            <div className="p-3 border-b border-divider flex-shrink-0">
              <h2 className="text-xs font-semibold text-default-700 uppercase tracking-wide">
                Backends ({deploysQuery.data.items.length})
              </h2>
            </div>
            <div className="flex-1 overflow-auto">
              <ProdBeMinicardList
                items={deploysQuery.data.items}
                selectedSlug={filters.slug}
                onSelect={(slug) => patchFilters({ slug, drawer: null })}
              />
            </div>
          </div>

          <div className="xl:col-span-4 relative flex flex-col min-h-0 overflow-hidden border border-divider rounded-lg bg-content1">
            {selectedItem ? (
              <ProdBeDetailPanel
                item={selectedItem}
                onDeploy={handleDeploy}
                onOpenDrawer={(drawerKey) =>
                  patchFilters({ drawer: drawerKey })
                }
                onJumpToSbx={(jumpSlug) =>
                  patchFilters({
                    env: "sandbox",
                    stack: "be",
                    slug: jumpSlug,
                    drawer: null,
                  })
                }
              />
            ) : (
              <div className="flex-1 flex items-center justify-center p-8">
                <p className="text-sm text-default-500 text-center max-w-xs">
                  Seleccioná un backend de la izquierda para ver builds
                  disponibles, historial de deploys y acciones.
                </p>
              </div>
            )}
            <InfraDetailDrawer
              isOpen={!!filters.drawer && !!selectedItem}
              onClose={() => patchFilters({ drawer: null })}
              title={selectedItem?.service_slug ?? ""}
              subtitle={filters.drawer ?? undefined}
            >
              {selectedItem && filters.drawer && (
                <DrawerContent
                  item={selectedItem}
                  drawerKey={filters.drawer}
                />
              )}
            </InfraDetailDrawer>
          </div>
        </div>
      )}

      {confirmView?.kind === "confirm" && (
        <ConfirmDeployModal
          serviceSlug={confirmView.serviceSlug}
          version={confirmView.version}
          onConfirm={() =>
            deployMutation.mutate({
              serviceSlug: confirmView.serviceSlug,
              version: confirmView.version,
            })
          }
          onCancel={() => {
            setConfirmView(null);
            deployMutation.reset();
          }}
          isPending={deployMutation.isPending}
          error={deployMutation.error}
        />
      )}

      {progressDeployId && (
        <DeployProgressModal
          serviceSlug={progressDeployId.serviceSlug}
          remoteDeployId={progressDeployId.remoteDeployId}
          onClose={() => {
            setProgressDeployId(null);
            qc.invalidateQueries({
              queryKey: ["infra", "prod", "be", "deploys"],
            });
          }}
        />
      )}
    </div>
  );
}

// ---- Confirm modal ----------------------------------------------

function ConfirmDeployModal({
  serviceSlug,
  version,
  onConfirm,
  onCancel,
  isPending,
  error,
}: {
  serviceSlug: string;
  version: string;
  onConfirm: () => void;
  onCancel: () => void;
  isPending: boolean;
  error: unknown;
}) {
  return (
    <Modal isOpen size="md" onClose={onCancel}>
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          <span>Deployar a producción</span>
        </ModalHeader>
        <ModalBody className="space-y-3">
          <p className="text-sm text-default-700">
            Vas a deployar el backend{" "}
            <code className="font-mono">{serviceSlug}</code> con la versión{" "}
            <code className="font-mono">{version}</code> al host de producción
            (10.66.66.1).
          </p>
          <div className="rounded-md border border-warning-200 bg-warning-50 p-3 text-xs text-warning-800">
            Esto ejecuta <code>compose pull</code> +{" "}
            <code>compose up -d --remove-orphans</code> en producción real. No
            hay rollback automático — si falla, tenés que deployar la versión
            anterior manualmente.
          </div>
          {error != null && <ApiErrorMessage error={error} />}
        </ModalBody>
        <ModalFooter>
          <Button size="sm" variant="light" onPress={onCancel}>
            Cancelar
          </Button>
          <Button
            size="sm"
            color="warning"
            onPress={onConfirm}
            isLoading={isPending}
          >
            Deployar
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

// ---- Progress modal ---------------------------------------------

function DeployProgressModal({
  serviceSlug,
  remoteDeployId,
  onClose,
}: {
  serviceSlug: string;
  remoteDeployId: number;
  onClose: () => void;
}) {
  const detailQuery = useQuery({
    queryKey: ["infra", "prod", "be", "deploy-detail", serviceSlug, remoteDeployId],
    queryFn: () => getBeDeploy(serviceSlug, remoteDeployId),
    refetchInterval: (query) => {
      const status = query.state.data?.deploy.status;
      if (status === "running" || status === "requested") return 2000;
      return false;
    },
  });

  const deploy = detailQuery.data?.deploy;
  const steps = detailQuery.data?.steps ?? [];
  const terminal =
    deploy?.status === "success" ||
    deploy?.status === "failed" ||
    deploy?.status === "cancelled" ||
    deploy?.status === "request_failed";

  return (
    <Modal isOpen size="2xl" onClose={onClose} isDismissable={terminal}>
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          <span>Deploy en curso — {serviceSlug}</span>
          {deploy && (
            <span className="text-xs text-default-500 font-normal font-mono">
              {deploy.version} · remote #{remoteDeployId}
            </span>
          )}
        </ModalHeader>
        <ModalBody className="space-y-3">
          {detailQuery.isLoading && (
            <div className="flex items-center gap-2 text-default-500">
              <Spinner size="sm" />
              <span className="text-sm">Consultando estado…</span>
            </div>
          )}
          {detailQuery.error && <ApiErrorMessage error={detailQuery.error} />}
          {deploy && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-default-500">Status:</span>
              <Chip
                size="sm"
                color={
                  deploy.status === "success"
                    ? "success"
                    : deploy.status === "failed" || deploy.status === "request_failed"
                      ? "danger"
                      : deploy.status === "running"
                        ? "primary"
                        : "warning"
                }
                variant="flat"
              >
                {deploy.status}
              </Chip>
              <span className="text-xs text-default-400">
                iniciado {formatRelative(deploy.created_at)}
              </span>
            </div>
          )}
          {steps.length > 0 && <StepsList steps={steps} />}
        </ModalBody>
        <ModalFooter>
          <Button
            size="sm"
            variant="light"
            onPress={onClose}
            isDisabled={!terminal}
          >
            {terminal ? "Cerrar" : "Deploy en progreso…"}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

// ---- Drawer content --------------------------------------------

function DrawerContent({
  item,
  drawerKey,
}: {
  item: BeDeploysListItem;
  drawerKey: string;
}) {
  if (!drawerKey.startsWith("deploy:")) {
    return (
      <p className="p-4 text-sm text-default-500">
        Sin contenido para <code className="font-mono">{drawerKey}</code>.
      </p>
    );
  }
  const id = Number.parseInt(drawerKey.slice(7), 10);
  const deploy = item.history.find((d) => d.id === id);
  if (!deploy) {
    return (
      <p className="p-4 text-sm text-default-500">
        Deploy #{id} no encontrado en el historial.
      </p>
    );
  }
  return <DeployDrawerBody deploy={deploy} serviceSlug={item.service_slug} />;
}

function DeployDrawerBody({
  deploy,
  serviceSlug,
}: {
  deploy: BeDeployRequest;
  serviceSlug: string;
}) {
  const detailQuery = useQuery({
    queryKey: [
      "infra",
      "prod",
      "be",
      "deploy-detail",
      serviceSlug,
      deploy.remote_deploy_id,
    ],
    queryFn: () =>
      deploy.remote_deploy_id != null
        ? getBeDeploy(serviceSlug, deploy.remote_deploy_id)
        : Promise.reject(new Error("Sin remote_deploy_id")),
    enabled: deploy.remote_deploy_id != null,
    staleTime: 30_000,
  });

  const steps = detailQuery.data?.steps ?? [];
  return (
    <div className="p-4 space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-foreground mb-2">
          Deploy #{deploy.id}
        </h3>
        <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1.5 text-xs">
          <dt className="text-default-500 uppercase tracking-wide text-[10px] pt-0.5">
            Version
          </dt>
          <dd className="font-mono text-default-700">{deploy.version}</dd>
          <dt className="text-default-500 uppercase tracking-wide text-[10px] pt-0.5">
            Project
          </dt>
          <dd className="font-mono text-default-700">{deploy.project}</dd>
          <dt className="text-default-500 uppercase tracking-wide text-[10px] pt-0.5">
            Status
          </dt>
          <dd className="text-default-700">{deploy.status}</dd>
          <dt className="text-default-500 uppercase tracking-wide text-[10px] pt-0.5">
            Requester
          </dt>
          <dd className="text-default-700">
            {deploy.requested_by.name} ({deploy.requested_by.email})
          </dd>
          <dt className="text-default-500 uppercase tracking-wide text-[10px] pt-0.5">
            Cuándo
          </dt>
          <dd className="text-default-700">
            {formatDateTime(deploy.created_at)}
          </dd>
          {deploy.remote_deploy_id != null && (
            <>
              <dt className="text-default-500 uppercase tracking-wide text-[10px] pt-0.5">
                Remote ID
              </dt>
              <dd className="text-default-700">#{deploy.remote_deploy_id}</dd>
            </>
          )}
          {deploy.detail && (
            <>
              <dt className="text-default-500 uppercase tracking-wide text-[10px] pt-0.5">
                Detalle
              </dt>
              <dd className="text-danger-700">{deploy.detail}</dd>
            </>
          )}
        </dl>
      </div>

      <div>
        <h4 className="text-xs font-semibold text-default-700 uppercase tracking-wide mb-2">
          Steps del compose
        </h4>
        {detailQuery.isLoading && (
          <div className="flex items-center gap-2 text-default-500">
            <Spinner size="sm" />
            <span className="text-xs">Consultando steps…</span>
          </div>
        )}
        {detailQuery.error && <ApiErrorMessage error={detailQuery.error} />}
        {detailQuery.data && steps.length === 0 && (
          <p className="text-xs text-default-500">
            Sin steps registrados por `.1`.
          </p>
        )}
        {steps.length > 0 && <StepsList steps={steps} />}
      </div>
    </div>
  );
}

function StepsList({ steps }: { steps: BeDeployStep[] }) {
  return (
    <ol className="space-y-2">
      {steps.map((step, idx) => {
        const color =
          step.status === "success"
            ? "success"
            : step.status === "failed"
              ? "danger"
              : step.status === "running"
                ? "primary"
                : "default";
        return (
          <li
            key={`${step.name}-${idx}`}
            className="border border-default-200 rounded-md p-2.5 space-y-1"
          >
            <div className="flex items-center justify-between gap-2">
              <code className="text-xs font-mono text-foreground">
                {step.name}
              </code>
              <Chip size="sm" color={color} variant="flat">
                {step.status}
                {step.exit_code != null && ` (${step.exit_code})`}
              </Chip>
            </div>
            {step.output && (
              <pre className="text-[10px] font-mono text-default-500 bg-default-50 border border-default-200 rounded p-2 overflow-x-auto whitespace-pre-wrap max-h-40">
                {step.output}
              </pre>
            )}
            {(step.started_at || step.finished_at) && (
              <div className="flex gap-4 text-[10px] text-default-400">
                {step.started_at && <span>inicio: {step.started_at}</span>}
                {step.finished_at && <span>fin: {step.finished_at}</span>}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
