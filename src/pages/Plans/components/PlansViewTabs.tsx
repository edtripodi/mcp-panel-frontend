import { Pin } from "lucide-react";
import type { PlansView } from "../types/filters";

export interface PlansViewTabsProps {
  value: PlansView;
  onChange: (next: PlansView) => void;
  /** Tab fijada como vista por defecto (localStorage). `null` = sin pin. */
  pinnedView: PlansView | null;
  /** Toggle del pin sobre una tab. No cambia la vista actual: solo fija el
   *  default del próximo load. */
  onTogglePin: (view: PlansView) => void;
  /** Counter por tab. `undefined` (o key ausente) = no se pinta el badge
   *  (loading o el dato todavía no llegó). El count `0` sí se pinta —
   *  comunica "esta vista está vacía con tus filtros actuales". */
  counts?: Partial<Record<PlansView, number>>;
}

const TABS: ReadonlyArray<{ view: PlansView; label: string }> = [
  { view: "all", label: "Todos" },
  { view: "active", label: "Activos" },
  { view: "awaiting_human", label: "Acción pendiente" },
  { view: "finalized", label: "Finalizados" },
  { view: "mine_urgent", label: "Mis urgentes" },
  { view: "mine_overdue", label: "Mis vencidos" },
];

/** Segmented control de views (Todos / Activos / Acción pendiente /
 *  Finalizados / Mis urgentes / Mis vencidos). Cada tab cambia el data
 *  source y/o el filtro de la tabla, expone un ícono de pin para fijarla
 *  como vista por defecto, y opcionalmente muestra un contador (badge) al
 *  lado del label. */
export function PlansViewTabs({
  value, onChange, pinnedView, onTogglePin, counts,
}: PlansViewTabsProps) {
  return (
    <nav
      role="tablist"
      aria-label="Vista de plans"
      className="flex flex-wrap gap-1 border-b border-divider"
    >
      {TABS.map((t) => (
        <ViewTab
          key={t.view}
          label={t.label}
          count={counts?.[t.view]}
          active={value === t.view}
          isPinned={pinnedView === t.view}
          onSelect={() => onChange(t.view)}
          onTogglePin={() => onTogglePin(t.view)}
        />
      ))}
    </nav>
  );
}

function ViewTab({
  label, count, active, isPinned, onSelect, onTogglePin,
}: {
  label: string;
  count: number | undefined;
  active: boolean;
  isPinned: boolean;
  onSelect: () => void;
  onTogglePin: () => void;
}) {
  return (
    <div
      className={
        "inline-flex items-center border-b-2 " + (
          active ? "border-primary" : "border-transparent"
        )
      }
    >
      <button
        type="button"
        role="tab"
        aria-selected={active}
        onClick={onSelect}
        className={
          "min-h-11 pl-4 pr-1 text-sm transition inline-flex items-center gap-1.5 " + (
            active
              ? "text-primary font-medium"
              : "text-default-500 hover:text-foreground"
          )
        }
      >
        {label}
        {count !== undefined && (
          <span
            className={
              "inline-flex items-center justify-center min-w-[1.25rem] h-4 "
              + "px-1 rounded-full text-[10px] font-semibold tabular-nums "
              + (active
                ? "bg-primary/15 text-primary"
                : "bg-default-100 text-default-600")
            }
            aria-label={`${count} items`}
          >
            {count}
          </span>
        )}
      </button>
      <button
        type="button"
        aria-pressed={isPinned}
        aria-label={
          isPinned
            ? `Quitar "${label}" como vista por defecto`
            : `Fijar "${label}" como vista por defecto`
        }
        title={isPinned ? "Vista por defecto" : "Fijar como vista por defecto"}
        onClick={onTogglePin}
        className={
          "min-h-11 pr-3 pl-1 transition " + (
            isPinned
              ? "text-primary"
              : "text-default-300 hover:text-default-500"
          )
        }
      >
        <Pin size={12} className={isPinned ? "fill-current" : ""} />
      </button>
    </div>
  );
}
