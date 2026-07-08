import { Chip } from "@heroui/chip";
import { useQueryClient } from "@tanstack/react-query";
import { KeyRound } from "lucide-react";
import { useCallback } from "react";
import { mcp } from "../../../../api/managementClient";
import type { LocalDev, MountState } from "../../../../api/types";
import { DevName } from "../../../../components/DevName";
import { formatLeaseTtl } from "../../utils/formatLeaseTtl";
import type { ServiceRow } from "../ServiceRow";
import type { HoveredEntity } from "./types";

/** Reusa la misma stale del `getMountState` global (5 min) para no
 *  cascadear fetches durante el hover. */
const MOUNT_STALE_MS = 5 * 60 * 1000;

export interface LeaseGraphSandboxListProps {
  sandboxes: ServiceRow[];
  devsById: Map<number, LocalDev>;
  hovered: HoveredEntity;
  onHover: (slug: string | null) => void;
  onSelect: (slug: string) => void;
}

/** Columna 1: lista vertical de sandboxes con lease activo. Cada card
 *  hover-resalta y click abre el detalle profundo (`ServiceDetailPanel`).
 *  Reglas 27b (hover-highlight con dim de opacidad) + 28d (focus-visible
 *  ring + aria-label). */
export function LeaseGraphSandboxList(
  { sandboxes, devsById, hovered, onHover, onSelect }: LeaseGraphSandboxListProps,
) {
  const qc = useQueryClient();
  const anyHovered = hovered.sandboxSlug != null;

  /** Cap del listado hovereable: hasta 4 cards visibles, el resto por
   *  scroll interno. Cada card ocupa ~72px (varía si tiene chip de cola).
   *  Cálculo: 4 * 72 + 3 gaps * 6 = 306. Redondeamos a 320 para que la
   *  4ª card entre completa incluso si trae chip. */
  const SANDBOX_LIST_MAX_H = "max-h-[320px]";

  const prefetchMount = useCallback(
    (slug: string) => {
      qc.prefetchQuery({
        queryKey: ["getMountState", slug],
        queryFn: async () => (
          await mcp.get<MountState>(
            `/api/management/services/${slug}/mount`,
          )
        ).data,
        staleTime: MOUNT_STALE_MS,
      });
    },
    [qc],
  );
  return (
    <div className="flex flex-col gap-2 rounded-md border border-divider bg-content1 p-2">
      <div className="flex items-center justify-between px-1 pb-1 border-b border-divider flex-shrink-0">
        <span className="text-[11px] uppercase tracking-wide font-semibold text-default-500 inline-flex items-center gap-1.5">
          <KeyRound size={12} />
          Sandboxes ({sandboxes.length})
        </span>
        {sandboxes.length > 4 && (
          <span className="text-[10px] text-default-400 italic">
            Scroll para ver {sandboxes.length - 4} más
          </span>
        )}
      </div>
      <ul className={"flex flex-col gap-1.5 overflow-y-auto " + SANDBOX_LIST_MAX_H}>
        {sandboxes.map((row) => {
          const mount = row.mount;
          const isActive = hovered.sandboxSlug === row.service.slug;
          const isDimmed = anyHovered && !isActive;
          const ttl = formatLeaseTtl(mount?.expires_in_sec);
          const queueLen = mount?.queue_length ?? 0;
          return (
            <li key={row.service.slug}>
              <button
                type="button"
                role="button"
                aria-pressed={isActive}
                aria-label={`Sandbox ${row.service.slug} — clickeá para abrir detalle`}
                onMouseEnter={() => {
                  onHover(row.service.slug);
                  prefetchMount(row.service.slug);
                }}
                onMouseLeave={() => onHover(null)}
                onFocus={() => {
                  onHover(row.service.slug);
                  prefetchMount(row.service.slug);
                }}
                onBlur={() => onHover(null)}
                onClick={() => onSelect(row.service.slug)}
                className={
                  "w-full text-left rounded-md border p-2.5 flex flex-col gap-1 " +
                  "transition-all duration-200 outline-none " +
                  "focus-visible:ring-2 focus-visible:ring-primary " +
                  (isActive
                    ? "border-warning-400 bg-warning-50 ring-1 ring-warning-300 shadow-sm"
                    : isDimmed
                      ? "border-divider bg-content1 opacity-40 hover:opacity-100"
                      : "border-divider bg-content1 hover:border-warning-300")
                }
              >
                <div className="flex items-center justify-between gap-2">
                  <code className="text-xs font-semibold text-foreground truncate">
                    {row.service.slug}
                  </code>
                  <Chip size="sm" variant="flat" color="warning">
                    {ttl}
                  </Chip>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-default-500 truncate min-w-0">
                    {row.service.name || "Service sin nombre"}
                  </span>
                  <DevName
                    devId={mount?.held_by_dev_id ?? null}
                    devsById={devsById}
                    placeholder="Holder desconocido"
                    className="text-[11px] flex-shrink-0"
                  />
                </div>
                {queueLen > 0 && (
                  <div className="flex items-center gap-1">
                    <Chip size="sm" variant="flat" color="danger">
                      Cola: {queueLen}
                    </Chip>
                  </div>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
