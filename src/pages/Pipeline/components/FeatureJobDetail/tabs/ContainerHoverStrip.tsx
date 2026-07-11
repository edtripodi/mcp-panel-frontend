import { stripContainerRound } from "../../../utils/parseStats";
import { CONTAINER_SWATCHES } from "./ContainerResourcesLineChart";

export interface ContainerHoverStripProps {
  containers: string[];
  hovered: string | null;
  onHover: (c: string | null) => void;
}

/** Strip de chips clickables/hoverable arriba del chart. Al hover en uno se
 *  destaca su línea en el `ContainerResourcesLineChart` y se atenúan las
 *  demás. Estado `useState` local al parent (ResourcesTab) — no Context. */
export function ContainerHoverStrip({
  containers, hovered, onHover,
}: ContainerHoverStripProps) {
  if (containers.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5" role="list">
      {containers.map((c, i) => {
        const active = hovered === c;
        const dim = hovered !== null && hovered !== c;
        const swatch = CONTAINER_SWATCHES[i % CONTAINER_SWATCHES.length];
        return (
          <button
            key={c}
            type="button"
            role="listitem"
            onMouseEnter={() => onHover(c)}
            onMouseLeave={() => onHover(null)}
            onFocus={() => onHover(c)}
            onBlur={() => onHover(null)}
            className={
              "inline-flex items-center gap-1.5 px-2 py-1 rounded-full "
              + "text-[11px] font-mono transition border "
              + (active
                ? "bg-default-100 border-default-300 text-foreground"
                : dim
                ? "bg-content1 border-divider text-default-400"
                : "bg-content1 border-divider text-default-700 hover:bg-default-50")
            }
            aria-pressed={active}
          >
            <span
              className={`inline-block w-3 h-[2px] ${swatch}`}
              aria-hidden
            />
            {stripContainerRound(c)}
          </button>
        );
      })}
    </div>
  );
}
