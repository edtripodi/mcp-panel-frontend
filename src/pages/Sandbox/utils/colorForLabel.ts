/** Color determinístico HSL para un label del sandbox.
 *  - `canonical` recibe un steel-blue pálido, con contraste perceptible sobre
 *    fondos claros y oscuros (semánticamente es el "trunk").
 *  - Resto: hash del string → hue estable entre renders/sesiones. */

const CANONICAL_COLOR = "hsl(210, 25%, 78%)";

export function colorForLabel(label: string): string {
  if (label === "canonical") return CANONICAL_COLOR;
  let hash = 0;
  for (let i = 0; i < label.length; i++) {
    hash = ((hash << 5) - hash) + label.charCodeAt(i);
    hash = hash & hash; // fuerza a int32
  }
  const hue = Math.abs(hash) % 360;
  return `hsl(${hue}, 65%, 60%)`;
}
