import { createContext, useContext, type ReactNode } from "react";

const OpenPlanDetailContext = createContext<((planId: number) => void) | null>(
  null,
);

/** Provee el "abrir la ficha del plan" a todo el árbol de la vista de costos.
 *
 *  **Context y no props** porque los `#id` no viven en un solo lugar: están en
 *  la celda de la tabla, en la lista de los más caros, en la prosa del banner
 *  de costo fantasma, en los hints del popover de filtros avanzados y en el
 *  cuerpo del drawer. Pasar el callback por props obligaría a atravesar
 *  `PipelineRunsTab` → `PipelineRunFiltersBar` → popover sólo para que un
 *  paréntesis sea clickeable.
 *
 *  Es un callback estable, **no estado**: no re-rendea a nadie al cambiar (no
 *  cambia), así que no aplica la razón por la que el hover de los charts es
 *  `useState` local y no Context. */
export function OpenPlanDetailProvider({
  onOpenPlan, children,
}: {
  onOpenPlan: (planId: number) => void;
  children: ReactNode;
}) {
  return (
    <OpenPlanDetailContext.Provider value={onOpenPlan}>
      {children}
    </OpenPlanDetailContext.Provider>
  );
}

interface Props {
  planId: number;
  /** Texto del link. Default `#<id>`. */
  label?: string;
  className?: string;
}

/** Referencia clickeable a un plan: abre su ficha en el `PlansModal`, igual
 *  que el `bug #N` de `FixJobCard` en la tab Auto-fix de `/bugs`.
 *
 *  `stopPropagation` no es opcional: casi todos los sitios donde se monta
 *  están adentro de una fila que ya tiene su propio `onClick` (abrir el
 *  desglose por etapa). Sin frenar el burbujeo, un click en el `#id` abriría
 *  las dos cosas a la vez.
 *
 *  Sin provider degrada a texto plano en vez de romper — así se puede montar
 *  en componentes que también se usan fuera de esta vista. */
export function PlanRefLink({ planId, label, className = "" }: Props) {
  const openPlan = useContext(OpenPlanDetailContext);
  const text = label ?? `#${planId}`;

  if (!openPlan) return <span className={className}>{text}</span>;

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        openPlan(planId);
      }}
      className={`text-primary hover:underline rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${className}`}
      aria-label={`Abrir la ficha del plan #${planId}`}
    >
      {text}
    </button>
  );
}
