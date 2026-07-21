import type { LocalDev } from "../../../../api/types";
import { CompactServiceCard } from "../../../Sandbox/components/CompactServiceCard";
import type { ServiceRow } from "../../../Sandbox/components/ServiceRow";

interface Props {
  rows: ServiceRow[];
  selectedSlug: string | null;
  devsById: Map<number, LocalDev>;
  onSelect: (slug: string) => void;
}

/** Col 1 (1/3) del layout Sbx/BE. Reusa `CompactServiceCard` sin
 *  modificaciones (se mantiene 1:1 el look actual de cada card). El
 *  `role="listbox"` y `aria-selected` los agrega la `<ul>` acá. */
export function SbxBeMinicardList({
  rows,
  selectedSlug,
  devsById,
  onSelect,
}: Props) {
  if (rows.length === 0) {
    return (
      <p className="text-sm text-default-500 p-4">
        No hay services que coincidan con los filtros.
      </p>
    );
  }
  return (
    <ul
      role="listbox"
      aria-label="Sandbox de cada backend"
      className="flex flex-col divide-y divide-divider"
    >
      {rows.map((row) => (
        <li key={row.service.slug}>
          <CompactServiceCard
            row={row}
            isSelected={row.service.slug === selectedSlug}
            devsById={devsById}
            onClick={() => onSelect(row.service.slug)}
          />
        </li>
      ))}
    </ul>
  );
}
