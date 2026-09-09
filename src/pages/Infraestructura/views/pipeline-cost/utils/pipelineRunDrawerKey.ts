/** Prefijo de la key de drawer de esta vista, en el `?drawer=` compartido de
 *  `useInfraFilters`.
 *
 *  Convive con las keys de las otras tabs (`logs:`, `sbx:img:`) sin riesgo de
 *  colisión: el `onChange` de `InfraStackSubTabs` ya limpia `drawer` al cambiar
 *  de stack, así que nunca hay una key de otra tab vigente acá. */
const PREFIX = "run:";

export function buildPipelineRunDrawerKey(planId: number): string {
  return `${PREFIX}${planId}`;
}

/** Devuelve el `plan_id` si la key es de esta vista, o `null` si es de otra
 *  tab (o basura de un link viejo). Nunca lanza. */
export function parsePipelineRunDrawerKey(
  drawer: string | null | undefined,
): number | null {
  if (!drawer || !drawer.startsWith(PREFIX)) return null;
  const raw = drawer.slice(PREFIX.length);
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}
