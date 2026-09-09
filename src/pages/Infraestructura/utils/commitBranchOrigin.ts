/** Rama de origen de cada commit del log de un worktree.
 *
 *  **Por qué se deriva en el FE**: el BE no la manda. `GET
 *  /services/{slug}/worktrees/{label}/git` devuelve `log: MountCommit[]` con
 *  `parents[]` pero sin ninguna noción de "de qué rama vino este commit" — y
 *  no la puede mandar barato, porque en git eso no es un atributo del commit
 *  sino una propiedad de la topología. Lo que sí alcanza es `parents[]`, que
 *  ya viaja.
 *
 *  **El algoritmo** es el mismo criterio que usa `git log --first-parent`:
 *
 *  1. La **cadena de primeros padres** desde el HEAD es el tronco de la rama
 *     que estás mirando (`main`, `master`, la feature branch del worktree…).
 *     Todo lo que cae ahí es "de esta rama".
 *  2. Cada **merge** del tronco (`parents.length >= 2`) trajo una rama. Todo
 *     lo alcanzable desde `parents[1..]` que no esté ya en el tronco vino de
 *     esa rama, y el nombre sale del subject del merge.
 *
 *  **Límite conocido**: el log llega topeado (20-50 commits), así que un
 *  merge cuyo lado se extiende más allá del cap deja commits sin atribuir —
 *  quedan como `null`, o sea "del tronco", que es la lectura conservadora. Y
 *  los merges fast-forward no existen como commit, así que sus commits son
 *  indistinguibles de los del tronco: eso no es una limitación del algoritmo,
 *  es que en el repo ya no queda registro de la rama. */

export interface CommitBranchOriginInput {
  sha: string;
  subject: string;
  parents: string[];
}

/** Nombre de rama derivado de un subject de merge, o `null` cuando no se
 *  puede sacar nada mejor que el SHA. */
export function parseMergedBranchName(subject: string): string | null {
  const cleaned = subject
    .trim()
    .replace(
      /^Merge\s+(remote-tracking\s+branch\s+|branch\s+|pull\s+request\s+#?\d+\s+from\s+|commit\s+)?/i,
      "",
    )
    .replace(/^['"]/, "");

  // Corta en el primer separador que en la práctica arranca la descripción
  // del merge: `'` de cierre, ` + `, ` (#1234)`, `: `.
  const name = cleaned.split(/['"]|\s\+\s|\s\(#\d+\)|:\s/)[0]?.trim() ?? "";
  if (!name) return null;
  // `Merge commit '<sha40>'` no nombra ninguna rama — el SHA como "nombre de
  // rama" es peor que no agrupar.
  if (/^[0-9a-f]{7,40}$/i.test(name)) return null;
  // Un subject de merge razonable no es una frase entera.
  if (name.length > 60 || name.split(/\s+/).length > 4) return null;
  return name;
}

/** Mapa `sha → nombre de la rama de la que vino`. Los commits del tronco (la
 *  cadena de primeros padres desde el HEAD) **no** están en el mapa: son "de
 *  la rama que estás mirando" y no necesitan etiqueta.
 *
 *  Determinista y puro — lo consume un `useMemo`. */
export function deriveCommitBranchOrigin(
  log: readonly CommitBranchOriginInput[],
): Map<string, string> {
  const origin = new Map<string, string>();
  if (log.length === 0) return origin;

  const bySha = new Map(log.map((c) => [c.sha, c]));

  // 1 · tronco = cadena de primeros padres desde el HEAD.
  const trunk = new Set<string>();
  let cursor: CommitBranchOriginInput | undefined = log[0];
  while (cursor && !trunk.has(cursor.sha)) {
    trunk.add(cursor.sha);
    cursor = bySha.get(cursor.parents[0] ?? "");
  }

  // 2 · por cada merge del tronco, todo lo alcanzable por `parents[1..]` que
  //     no sea del tronco vino de la rama que nombra ese merge.
  for (const commit of log) {
    if (!trunk.has(commit.sha) || commit.parents.length < 2) continue;
    const name = parseMergedBranchName(commit.subject);
    if (!name) continue;
    const pending = [...commit.parents.slice(1)];
    while (pending.length > 0) {
      const sha = pending.pop() as string;
      // `origin.has` corta el recorrido y además fija el "primer merge gana":
      // recorremos los merges en orden del log (más nuevo primero), así un
      // commit que entró por dos caminos se atribuye al más reciente.
      if (trunk.has(sha) || origin.has(sha)) continue;
      const parent = bySha.get(sha);
      if (!parent) continue;
      origin.set(sha, name);
      pending.push(...parent.parents);
    }
  }

  return origin;
}
