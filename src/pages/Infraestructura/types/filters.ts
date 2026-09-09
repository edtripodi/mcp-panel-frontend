export type InfraStack = "fe" | "be" | "pipeline";

export interface InfraFilters {
  stack: InfraStack;
  slug: string | null;
  drawer: string | null;
  q: string;
  leased: boolean;
  tab: string | null;
  /** Fila de commit expandida en la matriz BE (`row.key` = short SHA). Una
   *  sola a la vez, en la URL para que el estado sea linkeable (#2387). */
  c: string | null;
}

export type InfraFilterPatch = {
  stack?: InfraStack | null;
  slug?: string | null;
  drawer?: string | null;
  q?: string;
  leased?: boolean;
  tab?: string | null;
  c?: string | null;
};

/** Única fuente de los stacks válidos. La consumen `parseStack`/`readStoredStack`
 *  (`useInfraFilters`) y el `availableStacks` de `InfraStackSubTabs`.
 *
 *  ⚠ Hasta #2406 existía una segunda copia local en `InfraestructuraPage.tsx`.
 *  Agregar un valor a una sola de las dos daba **tab visible con el hook
 *  rechazando el stack** (o al revés): la vista caía al default y el síntoma
 *  era una pantalla plausible, no un error. Si sumás un stack, va acá y sólo
 *  acá. */
export const INFRA_STACK_VALUES: readonly InfraStack[] = [
  "fe",
  "be",
  "pipeline",
];
