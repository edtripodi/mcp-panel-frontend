/** Etiqueta LARGA por `validator_key`, pensada para los headings que el
 *  executor/designer meten dentro del `questions_md` (o el `design_md`).
 *  En chips usamos el mapa corto `FEATURE_VERDICT_KEY_LABELS` para no
 *  bloatear las pills; acá va la forma extendida ("Validador de …")
 *  porque los headings son estructura de prosa. */
const VALIDATOR_HEADING_LABELS: Record<string, string> = {
  diff: "Validador de diff",
  conventions: "Validador de convenciones",
  e2e: "Validador de extremo a extremo",
  e2e_feature: "Validador de extremo a extremo",
  e2e_design: "Validador de extremo a extremo",
  security: "Validador de seguridad",
  blast_radius: "Validador de radio de impacto",
  global: "Validador global",
  design_fidelity: "Validador de fidelidad al diseño",
  merge_conflict: "Validador de conflicto de merge",
};

/** El executor y el designer suelen estructurar el `questions_md` con
 *  headings que llevan el `validator_key` crudo (`## blast_radius`,
 *  `## e2e_feature`, `## security`, `## global`, …). Este helper
 *  reescribe esos headings a la etiqueta humana de
 *  `VALIDATOR_HEADING_LABELS` antes de mandar el markdown al
 *  `MarkdownView`. No toca headings que no matcheen un validator
 *  conocido — el resto del markdown queda intacto, tolerante a nuevos
 *  validators que sume el bot. */
export function humanizeValidatorHeadings(md: string): string {
  if (!md) return md;
  return md.replace(
    /^(#{1,6})[ \t]+([a-z][a-z0-9_]*)[ \t]*$/gm,
    (match, hashes: string, key: string) => {
      const label = VALIDATOR_HEADING_LABELS[key];
      return label ? `${hashes} ${label}` : match;
    },
  );
}
