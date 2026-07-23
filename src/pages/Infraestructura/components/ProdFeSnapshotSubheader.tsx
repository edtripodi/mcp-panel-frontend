import { Rocket } from "lucide-react";
import type { ProdStatusItem } from "../../../api/types";
import { StatusChip } from "../../Deployments/components/ProdFpTable";

interface Props {
  fpSlug: string;
  /** name del registry item cuando difiere del slug; `null` si coinciden.
   *  Fallback cuando no hay `remote.domain` para el subtitle. */
  displayName: string | null;
  remote: ProdStatusItem["remote"] | null;
}

/** Banner Producción del FE Tab. Espeja la estructura de
 *  `SbxFeSnapshotSubheader` fila-a-fila (misma `h-8` en la row de
 *  acciones, misma padding y gap) para garantizar altura idéntica
 *  cuando ambos viven side-by-side en un grid. Cuando `remote` es null
 *  muestra "sin datos" via `StatusChip`. */
export function ProdFeSnapshotSubheader({
  fpSlug,
  displayName,
  remote,
}: Props) {
  const subtitle = remote?.domain
    ? `${remote.domain} · puerto ${remote.host_port}`
    : displayName;
  return (
    <div className="p-3 bg-success-50/30 flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2 h-8">
        <span className="inline-flex items-center gap-1 font-semibold text-success-700 text-xs">
          <Rocket size={12} className="text-success" />
          Producción
        </span>
        <div className="flex-shrink-0">
          <StatusChip remote={remote} />
        </div>
      </div>
      <div className="min-w-0 flex items-baseline gap-2">
        <h2 className="text-sm font-semibold text-foreground truncate">
          {fpSlug}
        </h2>
        {subtitle && (
          <span className="text-[11px] text-default-500 truncate">
            {subtitle}
          </span>
        )}
      </div>
    </div>
  );
}
