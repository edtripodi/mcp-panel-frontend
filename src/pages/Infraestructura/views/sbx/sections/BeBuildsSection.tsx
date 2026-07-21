import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Tooltip } from "@heroui/tooltip";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Hammer } from "lucide-react";
import { useState } from "react";
import {
  listServiceBuilds,
  postServiceBuild,
} from "../../../../../api/managementClient";
import type {
  BuildRequest,
  LocalDev,
  PostServiceBuildBody,
  PostServiceBuildResponse,
} from "../../../../../api/types";
import { ApiErrorMessage } from "../../../../../components/ApiErrorMessage";
import { DevName } from "../../../../../components/DevName";
import { useWorkspace } from "../../../../../contexts/WorkspaceContext";
import { BuildConfirmModal } from "../../../../Sandbox/components/builds/BuildConfirmModal";
import { BuildStatusChip } from "../../../../Sandbox/components/builds/BuildStatusChip";
import { canBuildPush } from "../../../../Sandbox/utils/buildCaps";
import { formatDateTime } from "../../../../Plans/utils/formatDateTime";
import { formatRelative } from "../../../../Sandbox/utils/formatRelative";

interface Props {
  serviceSlug: string;
  devsById: Map<number, LocalDev>;
  onOpenDrawer: (key: string) => void;
}

/** Tabla simplificada de builds del service seleccionado + trigger propio
 *  (self-contained `BuildConfirmModal` — no sube al `SbxBeView`, evita
 *  anidamiento de modales). Reutiliza queryKey `["listServiceBuilds"]`
 *  para dedup con `SbxBeBuildsHint`. */
export function BeBuildsSection({ serviceSlug, devsById, onOpenDrawer }: Props) {
  const { has } = useWorkspace();
  const qc = useQueryClient();
  const canBuild = canBuildPush(has, serviceSlug);
  const [confirmOpen, setConfirmOpen] = useState(false);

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

  return (
    <section aria-labelledby="be-builds-heading" className="space-y-2">
      <div className="flex items-center justify-between">
        <h3
          id="be-builds-heading"
          className="text-xs font-semibold text-default-700 uppercase tracking-wide"
        >
          Builds ({history.length})
        </h3>
        <Tooltip
          content={
            canBuild
              ? "Dispara un build+push al registry"
              : "Sin capability build_push_be sobre este service"
          }
          placement="top"
        >
          <span>
            <Button
              size="sm"
              variant="light"
              color="primary"
              isDisabled={!canBuild}
              startContent={<Hammer size={14} />}
              onPress={() => setConfirmOpen(true)}
            >
              Trigger build
            </Button>
          </span>
        </Tooltip>
      </div>

      {buildsQuery.error && <ApiErrorMessage error={buildsQuery.error} />}

      {history.length === 0 ? (
        <p className="text-xs text-default-500 border border-dashed border-divider rounded-md p-4 text-center">
          Sin builds registrados. Disparalo con "Trigger build".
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
              </tr>
            </thead>
            <tbody>
              {history.slice(0, 8).map((b) => (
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
                    <Tooltip
                      content={formatDateTime(b.created_at)}
                      placement="top"
                    >
                      <span className="text-default-700 cursor-help">
                        {formatRelative(b.created_at)}
                      </span>
                    </Tooltip>
                  </td>
                </tr>
              ))}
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
    </section>
  );
}

function ThSticky({ children }: { children: React.ReactNode }) {
  return (
    <th className="sticky top-0 z-10 bg-default-100 px-3 py-2 font-semibold text-left">
      {children}
    </th>
  );
}
