import type { BuildRequest, LocalDev } from "../../../../api/types";
import { DevName } from "../../../../components/DevName";
import { formatRelative } from "../../utils/formatRelative";
import { BuildStatusChip } from "./BuildStatusChip";

export interface LatestBuildCardProps {
  build: BuildRequest | null;
  devsById: Map<number, LocalDev>;
}

/** Tarjeta con el último build del service. Header con label + versión en
 *  `<code>` a la izquierda y status chip prominente a la derecha; grid de 3
 *  campos (git_ref / Fecha / Dev). Empty state cuando `build === null`. */
export function LatestBuildCard({ build, devsById }: LatestBuildCardProps) {
  if (!build) {
    return (
      <div className="border border-divider rounded-lg p-4 space-y-3 bg-content1">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs uppercase text-default-500 font-semibold tracking-wide">
            Último build
          </span>
        </div>
        <p className="text-default-500 text-sm">Nunca buildeado.</p>
      </div>
    );
  }

  const version = build.result?.version
    ?? (build.status === "pending" ? "pendiente" : "procesando");
  const sha = build.result?.sha?.slice(0, 7);

  return (
    <div className="border border-divider rounded-lg p-4 space-y-3 bg-content1">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs uppercase text-default-500 font-semibold tracking-wide">
            Último build
          </span>
          <code className="text-sm text-foreground bg-default-100 rounded px-1.5 py-0.5">
            {version}
          </code>
          {sha && (
            <code className="text-xs text-default-500">{sha}</code>
          )}
        </div>
        <BuildStatusChip status={build.status} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="space-y-0.5">
          <p className="text-xs uppercase text-default-500 font-semibold tracking-wide">
            git_ref
          </p>
          <code className="text-sm text-foreground bg-default-100 rounded px-1.5 py-0.5 inline-block">
            {build.git_ref}
          </code>
        </div>
        <div className="space-y-0.5">
          <p className="text-xs uppercase text-default-500 font-semibold tracking-wide">
            Cuándo
          </p>
          <p className="text-sm text-foreground">
            {formatRelative(build.created_at)}
          </p>
        </div>
        <div className="space-y-0.5">
          <p className="text-xs uppercase text-default-500 font-semibold tracking-wide">
            Dev
          </p>
          {build.requested_by ? (
            <DevName
              actor={build.requested_by}
              devId={build.requested_by.id}
              devsById={devsById}
            />
          ) : (
            <span className="text-sm text-default-500">—</span>
          )}
        </div>
      </div>
    </div>
  );
}
