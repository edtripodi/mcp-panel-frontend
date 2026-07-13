// classNames para Table de HeroUI con look-feel consistente al resto del
// panel (DevsPage / TeamsPage). Mantenido local a Plans para no acoplar:
// si otra página quiere otro estilo, no se la condiciona.

export const PLANS_TABLE_CLASS_NAMES = {
  th: "sticky top-0 z-10 text-left bg-default-100 text-default-700 " +
      "font-semibold uppercase text-xs tracking-wide " +
      "first:rounded-l-md last:rounded-r-md",
  td: "text-left py-3 align-top",
  tr: "border-b border-default-200 last:border-b-0",
};
