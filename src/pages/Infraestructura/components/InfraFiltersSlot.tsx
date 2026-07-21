import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

const InfraFiltersSlotContext = createContext<HTMLDivElement | null>(null);

interface ProviderProps {
  target: HTMLDivElement | null;
  children: ReactNode;
}

/** Provider del target DOM node donde las views pueden portear sus filtros
 *  vía `<InfraHeaderFiltersSlot>`. Lo monta `InfraestructuraPage` en el
 *  header, al lado de `InfraEnvTabs` + `InfraStackSubTabs`. */
export function InfraFiltersSlotProvider({ target, children }: ProviderProps) {
  return (
    <InfraFiltersSlotContext.Provider value={target}>
      {children}
    </InfraFiltersSlotContext.Provider>
  );
}

/** Wrappea tus filtros de view para que se rendericen en el slot del header
 *  de `InfraestructuraPage` — en la misma fila que env tabs y stack sub-tabs.
 *  Los DOM nodes van al portal pero React sigue tratando los hijos como
 *  descendientes del componente que los declara (state, effects, context
 *  funcionan normal). */
export function InfraHeaderFiltersSlot({ children }: { children: ReactNode }) {
  const slot = useContext(InfraFiltersSlotContext);
  if (!slot) return null;
  return createPortal(children, slot);
}
