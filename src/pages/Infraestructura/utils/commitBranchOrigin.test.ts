import assert from "node:assert/strict";
import test from "node:test";
import {
  deriveCommitBranchOrigin,
  parseMergedBranchName,
  type CommitBranchOriginInput,
} from "./commitBranchOrigin";

function c(
  sha: string,
  subject: string,
  parents: string[] = [],
): CommitBranchOriginInput {
  return { sha, subject, parents };
}

test("parseMergedBranchName — formas reales del repo gotita", () => {
  assert.equal(
    parseMergedBranchName("Merge feat/2277-optimizar-puntos + guard de schema (#2310)"),
    "feat/2277-optimizar-puntos",
  );
  assert.equal(
    parseMergedBranchName("Merge refactor/iva-desde-abstract-stock: iva_service"),
    "refactor/iva-desde-abstract-stock",
  );
  assert.equal(
    parseMergedBranchName("Merge remote-tracking branch 'origin/auto-feature/2264'"),
    "origin/auto-feature/2264",
  );
  assert.equal(
    parseMergedBranchName("Merge branch 'feature/2242'"),
    "feature/2242",
  );
  assert.equal(
    parseMergedBranchName("Merge pull request #42 from fix/algo"),
    "fix/algo",
  );
});

test("parseMergedBranchName — descarta lo que no nombra una rama", () => {
  // `Merge commit '<sha>'`: el SHA como nombre de rama es peor que no agrupar.
  assert.equal(
    parseMergedBranchName("Merge commit '50464cac32225c3bd1c0646313daf9d36b5f4fa5'"),
    null,
  );
  // Una frase entera no es un nombre de rama.
  assert.equal(
    parseMergedBranchName("Merge de todas las cosas que estaban pendientes hoy"),
    null,
  );
});

test("log lineal — todo es tronco, nadie lleva etiqueta", () => {
  const origin = deriveCommitBranchOrigin([
    c("a", "tercero", ["b"]),
    c("b", "segundo", ["d"]),
    c("d", "primero", []),
  ]);
  assert.equal(origin.size, 0);
});

test("merge — el segundo padre y sus ancestros son de la rama mergeada", () => {
  //  a (HEAD, tronco)
  //  m (merge, tronco) ── parents: [t1, f2]
  //  f2 ← f1  (rama feat/x)
  //  t1 (tronco)
  const origin = deriveCommitBranchOrigin([
    c("a", "después del merge", ["m"]),
    c("m", "Merge branch 'feat/x'", ["t1", "f2"]),
    c("f2", "feat: dos", ["f1"]),
    c("f1", "feat: uno", ["t1"]),
    c("t1", "base", []),
  ]);
  assert.equal(origin.get("f2"), "feat/x");
  assert.equal(origin.get("f1"), "feat/x");
  // El tronco no se etiqueta.
  assert.equal(origin.has("a"), false);
  assert.equal(origin.has("m"), false);
  assert.equal(origin.has("t1"), false);
});

test("un commit que también está en el tronco NO se roba para la rama", () => {
  // `t1` es ancestro de `f1` y además del tronco: gana el tronco.
  const origin = deriveCommitBranchOrigin([
    c("m", "Merge branch 'feat/x'", ["t1", "f1"]),
    c("f1", "feat: uno", ["t1"]),
    c("t1", "base", []),
  ]);
  assert.equal(origin.get("f1"), "feat/x");
  assert.equal(origin.has("t1"), false);
});

test("dos merges — gana el más reciente para un commit compartido", () => {
  const origin = deriveCommitBranchOrigin([
    c("m2", "Merge branch 'nueva'", ["m1", "s1"]),
    c("m1", "Merge branch 'vieja'", ["t1", "s1"]),
    c("s1", "compartido", ["t1"]),
    c("t1", "base", []),
  ]);
  // `m2` se recorre primero (orden del log, más nuevo primero).
  assert.equal(origin.get("s1"), "nueva");
});

test("merge sin nombre parseable no etiqueta nada", () => {
  const origin = deriveCommitBranchOrigin([
    c("m", "Merge commit '50464cac32225c3bd1c0646313daf9d36b5f4fa5'", ["t1", "f1"]),
    c("f1", "algo", ["t1"]),
    c("t1", "base", []),
  ]);
  assert.equal(origin.size, 0);
});

test("commits fuera del cap del log no rompen el recorrido", () => {
  // `f1` referencia a `f0`, que no vino en la página del log.
  const origin = deriveCommitBranchOrigin([
    c("m", "Merge branch 'feat/x'", ["t1", "f1"]),
    c("f1", "feat: uno", ["f0"]),
    c("t1", "base", []),
  ]);
  assert.equal(origin.get("f1"), "feat/x");
  assert.equal(origin.has("f0"), false);
});

test("log vacío", () => {
  assert.equal(deriveCommitBranchOrigin([]).size, 0);
});
