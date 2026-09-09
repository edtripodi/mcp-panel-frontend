// Presets fijos para el `ExecCommandModal`. El BE no expone hoy ni la
// lista de compose services por proyecto, ni la allowlist real del hook,
// ni los args válidos por comando — pero el user exige que "nada se
// escriba a mano". Esto es la curación manual que sostiene esa regla.
//
// ⚠ Si el hook agrega `/be/exec` (hoy devuelve 502 request_failed) y
// empieza a exponer una `services/{slug}/exec/manifest`, este archivo se
// reemplaza por una query — no lo edites como fuente de verdad estable.

/** Servicios del compose habituales. Aplican a la mayoría de los backends
 *  Django del catálogo (`gunicorn` sirve HTTP; `celery_worker` corre
 *  tasks; `celery_beat` schedule; `daphne` ASGI para WS; `nginx` reverse
 *  proxy — este último raramente objetivo de `exec` pero incluido por
 *  completitud). */
export const EXEC_SERVICES: readonly string[] = [
  "gunicorn",
  "celery_worker",
  "celery_beat",
  "daphne",
  "nginx",
];

/** Comando safe para pre-seleccionar. Alineado con el default del hook. */
export const EXEC_SERVICE_DEFAULT = "gunicorn";

/** Definición de un comando con sus flags disponibles. `docHint` es una
 *  línea corta que va como description del Select. `args` es la lista de
 *  flags posibles como preset — el user marca los que quiere activar. */
export interface ExecCommandDef {
  name: string;
  docHint: string;
  args: readonly string[];
}

/** Allowlist de comandos ejecutables. Coincide con los que Giuliano
 *  enumera como "safe" en el EndpointDoc (`check`, `showmigrations`,
 *  `clearsessions`) más otros management commands útiles y no
 *  disruptivos. NO incluye los que estén en el denylist duro
 *  (`migrate`, `makemigrations`, `shell`, `dbshell`, `flush`, `sqlflush`)
 *  — ver `ExecCommandModal.DENYLIST`. */
export const EXEC_COMMANDS: readonly ExecCommandDef[] = [
  {
    name: "check",
    docHint: "Chequea que la config del proyecto no tenga errores.",
    args: ["--deploy", "--fail-level=WARNING", "--fail-level=ERROR", "--tag=security", "--tag=models"],
  },
  {
    name: "showmigrations",
    docHint: "Lista migraciones y su estado applied/pending por app.",
    args: ["--plan", "--list", "--verbosity=2"],
  },
  {
    name: "clearsessions",
    docHint: "Borra sessions expiradas del backend de sessions.",
    args: ["--verbosity=2"],
  },
  {
    name: "collectstatic",
    docHint: "Recolecta static files al STATIC_ROOT.",
    args: ["--noinput", "--clear", "--dry-run", "--verbosity=2"],
  },
  {
    name: "compilemessages",
    docHint: "Compila los .po → .mo del i18n.",
    args: ["--verbosity=2"],
  },
  {
    name: "createcachetable",
    docHint: "Crea la tabla del cache DB backend (idempotente).",
    args: ["--dry-run", "--verbosity=2"],
  },
  {
    name: "dbshell",
    docHint: "⚠ Bloqueado en denylist — no seleccionable, va como advertencia.",
    args: [],
  },
  {
    name: "diffsettings",
    docHint: "Diff entre los settings actuales y los defaults de Django.",
    args: ["--all", "--default", "--output=hash"],
  },
  {
    name: "inspectdb",
    docHint: "Genera models Python inspeccionando la DB.",
    args: ["--include-views", "--include-partitions"],
  },
  {
    name: "sendtestemail",
    docHint: "Manda un mail de prueba al recipient dado en args.",
    args: [],
  },
];

/** Nombre → def, para lookup rápido en el modal. */
export const EXEC_COMMANDS_BY_NAME: Record<string, ExecCommandDef> =
  Object.fromEntries(EXEC_COMMANDS.map((c) => [c.name, c]));
