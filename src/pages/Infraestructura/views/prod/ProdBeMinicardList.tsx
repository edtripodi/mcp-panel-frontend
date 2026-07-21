import { Chip } from "@heroui/chip";
import type {
  BeDeployRequest,
  BeDeploysListItem,
} from "../../../../api/types";
import { formatRelative } from "../../../Sandbox/utils/formatRelative";
import { DEPLOY_STATUS_COLOR } from "../../types/beStatusColors";

interface Props {
  items: BeDeploysListItem[];
  selectedSlug: string | null;
  onSelect: (slug: string) => void;
}

/** Col 1 (1/3) del layout Prod/BE. Minicards de backends con al menos un
 *  deploy request. Un service sin deploys no aparece — el listado sale del
 *  historial local del MCP, no del catálogo de services. */
export function ProdBeMinicardList({ items, selectedSlug, onSelect }: Props) {
  if (items.length === 0) {
    return (
      <p className="text-sm text-default-500 p-4">
        Sin backends con deploys registrados.
      </p>
    );
  }

  return (
    <ul role="listbox" aria-label="Backends" className="flex flex-col">
      {items.map((item) => {
        const isSelected = item.service_slug === selectedSlug;
        const last: BeDeployRequest | null = item.last;
        return (
          <li key={item.service_slug}>
            <button
              type="button"
              role="option"
              aria-selected={isSelected}
              onClick={() => onSelect(item.service_slug)}
              className={[
                "w-full text-left p-3 flex flex-col gap-1.5 border-b border-divider transition-colors",
                isSelected
                  ? "bg-primary-50 border-l-2 border-l-primary"
                  : "hover:bg-default-50 border-l-2 border-l-transparent",
              ].join(" ")}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-foreground truncate">
                  {item.service_slug}
                </span>
                {last ? (
                  <Chip
                    size="sm"
                    color={DEPLOY_STATUS_COLOR[last.status]}
                    variant="flat"
                  >
                    {last.status}
                  </Chip>
                ) : (
                  <Chip size="sm" color="default" variant="flat">
                    sin deploys
                  </Chip>
                )}
              </div>
              {last && (
                <>
                  <div className="text-xs text-default-500 truncate">
                    <span className="font-mono text-foreground">
                      {last.version}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-default-400">
                    <span>{item.history.length} deploy{item.history.length === 1 ? "" : "s"}</span>
                    <span>·</span>
                    <span>hace {formatRelative(last.created_at)}</span>
                  </div>
                </>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
