# BackendOpsModal — sub-vista de la tab BE

**Ubicación**: `src/pages/Infraestructura/views/be-unified/ops/`
**Padre**: `views/be-unified/BeUnifiedView` (levanta `useProdStatus` y guarda el `useState<BackendOpsModalState | null>`)
**Plan MCP**: #2528 (creación de la ex-tab Operativa) + refactor Ops→BE (esta iteración, 2026-08-03)

## Motivación

`?stack=operativa` era la 4ta tab top-level de `/infraestructura`. Convivía como una
página aparte con una tabla de columnas fijas (`Backend | Versión | Auto-Migrate |
Última migración | Último deploy | Acciones`), un drawer con 3 sub-tabs
(`ctab=status|commands`, `dtab=live|history|orders`) y modales de confirmación
propios.

Pedido del user (2026-08-03):

> "Sacame las columnas redundantes (`Backend`, `Versión`, `Auto-Migrate` — el slug
> ya lo dice la fila seleccionada, la versión el banner Prod, y `Auto-Migrate` no
> se cambia desde acá). Un botón por BE que abra un modal con las acciones y los
> selectores. **NO toquen `ExecCommandModal` ni los comandos disponibles** —
> los presets curados y la denylist se los pedí a Giuliano directo."

El refactor colapsa la 4ta tab dentro de la tab **BE** ya existente. Sus 3 acciones
(migrar / reiniciar / ejecutar comando) + el drift live + el historial + las
órdenes locales viven ahora dentro de un modal 4xl con dos entry points, sin
página propia ni URL params.

## Dos entry points, un solo state

El `useState<BackendOpsModalState | null>` vive en `BeUnifiedView`; **los dos
entry points lo comparten** (single-modal-state pattern, `estructura-logica`
§16 + peculiaridad §5 del `CLAUDE.md` del proyecto):

| # | Dónde vive el trigger | Componente | Item pasado |
|:-:|---|---|---|
| A | Header del banner Prod del detail panel (`ProdBannerCell`) | `Button variant="flat" startContent={<Terminal 14>}` con label `Operativa` | El item del slug seleccionado, resuelto por `prodStatusBySlug.get(filters.slug)` |
| B | Cada minicard de la lista (`SbxBeMinicardList`) | `IconAction` icon-only (`Terminal 13`) con `color = computeTint(item)` (danger > warning > success > default) | El item de esa card, resuelto por `prodStatusBySlug.get(slug)` |

**Regla**: NO se usa `RowStatusBadges` (§12 de `CLAUDE.md`) — esas pastillas
son de overhang para filas de tabla; acá el chip vive dentro del bounding box
de la card. El color del `IconAction` transporta el tint sin necesitar la
pastilla colgante.

**Cuándo NO hay item en cache**: `useProdStatus` puede estar cargando por
primera vez o el slug puede no estar en el response. En ambos casos:
- Botón "Operativa" en el banner → `isDisabled` + tooltip "Cargando estado prod…".
- Chip en la minicard → `isDisabled` (con el mismo hint via `IconAction.hint`).

## `BackendOpsModalState` — la union del estado del modal

```ts
// ops/types/backendOpsUi.ts
type BackendOpsModalState =
  | { kind: "menu"; item: BeProdStatusItem }
  | { kind: "migrate"; item: BeProdStatusItem }
  | { kind: "restart"; item: BeProdStatusItem }
  | { kind: "exec"; item: BeProdStatusItem };
```

- `kind === "menu"` = **estado idle del padre** (bloque resumen + tabs + fila
  de 3 acciones visible). Los dos entry points arrancan en este kind.
- Los otros tres montan su **sub-modal** encima. HeroUI apila (`Modal`
  encadenados con sus propios backdrops); el padre queda montado, sólo cambia
  el `kind`, así que al cancelar el user vuelve al `menu` sin recargar nada.
- `state = null` = modal cerrado entero (state del padre en `BeUnifiedView`).

## `useProdStatus` — una llamada, N consumers

`useProdStatus` (`views/be-unified/hooks/useProdStatus.ts`) se llama **una
sola vez** a nivel `BeUnifiedView` — nunca por row. Endpoint barato
(`GET /api/management/services/prod-status`, sólo lee SQLite +
`.deploy-history`), pollea a 30s, `staleTime: 15_000`, refetch on window
focus.

El response `BeProdStatusResponse.items[]` se indexa en un
`Map<string, BeProdStatusItem>` (por `service_slug`) y se baja por props:

- A `SbxBeMinicardList` como `prodStatusBySlug: Map<...>` — cada card resuelve
  su item con `prodStatusBySlug.get(slug) ?? null` y pinta el chip.
- A `BeUnifiedDetailPanel` como `prodStatusItem: BeProdStatusItem | null` —
  ya resuelto al slug abierto; se lo pasa a `ProdBannerCell` para el botón.

El `Map` es `useMemo` sobre `prodStatusQuery.data`. Sin Context, sin fan-out
por row, sin refetch dedicado por card.

## Estructura del `BackendOpsModal`

```
BackendOpsModal (HeroUI Modal size="4xl" scrollBehavior="inside")
├─ Header: "Operativa · <slug>" + "producción" + "versión corriendo: <ver>"
├─ Body
│  ├─ SummaryGrid (xl:grid-cols-3, apila mobile)
│  │  ├─ SummaryCard "Última migración"  → LastMigrationCell (prodStatusCells.tsx)
│  │  ├─ SummaryCard "Último deploy"     → LastDeployCell     (prodStatusCells.tsx)
│  │  └─ SummaryCard "Estado remoto"     → auto_migrate on|off · mode | "Host remoto no responde"
│  ├─ RemoteLastDeploySummary            → detalle full del último apply del hook
│  │                                        (id, version, source_ip, project, dir,
│  │                                         started/finished, duration, error msg)
│  ├─ Fila de 3 acciones (border-top)
│  │  ├─ [▶ Migrar]           → setState({ kind: "migrate", item })
│  │  ├─ [⟳ Reiniciar]        → setState({ kind: "restart", item })
│  │  └─ [⌨ Ejecutar comando] → setState({ kind: "exec", item })
│  │      (todos isDisabled cuando remote === null; leyenda explicativa al lado)
│  └─ Tabs internas (nav hand-rolled con role="tablist", state local NO en URL)
│     ├─ "live"    → MigrationsLiveTab      (default, drift EN VIVO on-demand)
│     ├─ "history" → MigrationsHistoryTab   (timeline paginado detect/apply)
│     └─ "orders"  → LocalOrdersTab         (BeDeployRequest local por slug)
│
├─ Sub-modales apilados (state.kind !== "menu")
│  ├─ MigrateConfirmModal   → POST /migrate
│  ├─ RestartConfirmModal   → POST /restart
│  └─ ExecCommandModal      → POST /exec (presets curados + denylist)
│
└─ BeDeployProgressModal (tercer nivel, cuando la mutation devuelve remote_deploy_id)
    poll `GET /be/deploys/{id}` cada 2s hasta terminal
```

**Por qué `isDismissable={state.kind === "menu" && progress === null}`**: HeroUI
trata cada modal con su propio backdrop, pero el default `isDismissable` del
padre sigue activo aunque haya un hijo encima. Sin este gate, el click afuera
del sub-modal cerraría **todo** en cascada. Con hijo o progress arriba el
click afuera no hace nada — hay que cerrar el hijo primero.

## Contratos y flow del `onQueued`

Los 3 sub-modales usan mutations que devuelven `PostBeOperationResponse` con
un `remote_deploy_id: number | null`. Ese id es lo que permite pollear el
avance:

```
sub-modal.mutation.onSuccess(res) → onQueued(res.remote_deploy_id)
                                     │
BackendOpsModal.handleQueued(kind, id):
  1. onSetState({ kind: "menu", item })    ← cierra el sub-modal, mantiene el padre
  2. setProgress({ serviceSlug, remoteDeployId: id, opKind: kind })
```

El `BeDeployProgressModal` monta como **tercer nivel** apilado. Al cerrar:
- `setProgress(null)`.
- `qc.invalidateQueries(["getProdStatus"])` — doble check por si el deploy
  avanzó mientras la modal estaba abierta. La mutation ya invalidó al
  queue-ar, pero el estado final puede haber cambiado (success/failed) por
  el poll, y el summary del padre tiene que reflejarlo cuando el user cierra
  y ve el modal padre otra vez.

**Los 3 hooks de mutation también invalidan cross-consumers**:
- `useMigrateMutation` → `["getProdStatus"]` + `["infra","prod","be","deploys"]` + `["getServiceMigrationsHistory", slug]`.
- `useRestartMutation` → `["getProdStatus"]` + `["infra","prod","be","deploys"]`.
- `useExecMutation` → `["getProdStatus"]` + `["listServiceCommands"]`.

Todos con `retry: false` (nunca reintentar órdenes de prod automáticamente).
Countdown 429 en cada uno via `parseRetryAfter` + `useThrottleCountdown`.

## Tabs internas — decisión de state local

Estado de la tab en `useState<InternalTab>("live")` local al `BackendOpsModal`.
**NO** vive en URL (decisión del user):

- El modal no tiene deep-link — se abre desde los entry points en cada
  sesión y su estado no vale la pena bookmark-ear.
- El párrafo de la peculiaridad §5 del `CLAUDE.md` del proyecto (patrón
  "estado local + commit" para URL params) no aplica: no hay Input de texto,
  no hay que preservar cursor. Un `useState` alcanza.
- Ex-URL params `ctab`/`dtab` de la tab Operativa se limpian silente en
  `useInfraFilters:64-89` (junto a `env`, y el rewrite de `?stack=operativa`
  → `?stack=be`). Los bookmarks viejos no rompen; abren el modal en el
  default (`live`).

Los 3 componentes de tab siguen recibiendo `item: BeProdStatusItem` idéntico
al modal, así son intercambiables con el ex-drawer si algún día se necesita
volver a montarlos como drawer.

## Endpoints consumidos

| Método + path | Hook | Consumer |
|---|---|---|
| `GET /api/management/services/prod-status` | `useProdStatus` (be-unified/hooks/) | Padre — alimenta los 2 entry points |
| `GET /api/management/services/{slug}/migrations` | `useServiceMigrations` | `MigrationsLiveTab` (on-demand, opt-in del user por el costo del endpoint) |
| `GET /api/management/services/{slug}/migrations/history` | `useServiceMigrationsHistory` | `MigrationsHistoryTab` (paginado, `keepPreviousData`) |
| `GET /api/management/services/deploys` | `listBeDeploys` (query key `["infra","prod","be","deploys"]`) | `LocalOrdersTab` — reusa cache del `useBeMatrixData` (dedup, filtra el mismo Map por slug) |
| `POST /api/management/services/{slug}/migrate` | `useMigrateMutation` | `MigrateConfirmModal` |
| `POST /api/management/services/{slug}/restart` | `useRestartMutation` | `RestartConfirmModal` |
| `POST /api/management/services/{slug}/exec` | `useExecMutation` | `ExecCommandModal` |
| `GET /api/management/services/{slug}/deploys/{id}` | `getBeDeploy` (dentro de `BeDeployProgressModal`) | Poll del progress modal cada 2s |

## Reglas heredadas del proyecto (`CLAUDE.md`)

- **§1 — Errores inline con `<ApiErrorMessage>`**: cada sub-modal tiene
  `<ApiErrorMessage error={mutation.error} />` arriba del action bar. Cero
  toasts. `useAlert` no existe en este repo.
- **§5 — URL params con "estado local + commit"**: no aplica acá (no hay
  Input de texto que persista a URL). Recordado por si se agrega uno.
- **§6 — `setSp((prev) => …)`**: aplica sólo al hook `useInfraFilters` que
  hace la migración silente de `?stack=operativa|?ctab|?dtab`. El modal no
  toca URL.
- **§7 — Charts hand-rolled**: no hay charts nuevos en el modal. El summary
  son cells de texto + chips HeroUI.
- **§11 — Tablas con `<thead>` sticky**: aplica sólo si `MigrationsHistoryTab`
  agrega una tabla con más de 10 filas (por ahora renderiza `<ul>`; el
  paginado v1 mantiene tamaño chico por página).

## Archivos

**Autónomos:**
- `BackendOpsModal.tsx` — orquestador del modal (~230 líneas). Header +
  summary + acciones + tabs + wire de los sub-modales + progress.
- `RemoteLastDeploySummary.tsx` — bloque hand-rolled con el detalle full
  del último apply del hook `.1`.
- `_VIEW.md` — este archivo.
- `backendOps.test.ts` — 7 casos de `computeTint` (prioridad danger >
  warning > success > null). Corre con `npx tsx --test <path>`. Testea el
  archivo puro `../utils/prodStatusTint.ts` (no `.tsx`) para no arrastrar
  HeroUI/react-aria.

**Subcarpetas:**
- `modals/` — `MigrateConfirmModal`, `RestartConfirmModal`,
  `ExecCommandModal`, `execPresets.ts` (los 3 modales de confirmación).
- `tabs/` — `MigrationsLiveTab`, `MigrationsHistoryTab`, `LocalOrdersTab`,
  `MigrationsPendingList` (helper).
- `hooks/` — `useServiceMigrations`, `useServiceMigrationsHistory`,
  `useMigrateMutation`, `useRestartMutation`, `useExecMutation`.
- `types/backendOpsUi.ts` — `BackendOpsModalState`, `ProgressModalState`,
  `ProdStatusRowTint`.

**Fuera de esta carpeta (pero parte del refactor):**
- `../hooks/useProdStatus.ts` — sube al nivel de `be-unified/` porque lo
  consume tanto el modal como los dos entry points de la tab BE.
- `../utils/prodStatusTint.ts` — lógica pura `computeTint` + `tintClass`.
- `../utils/prodStatusCells.tsx` — Cells con JSX (`MigrateModeChip`,
  `LastMigrationCell`, `LastDeployCell`). Split del `.tsx` original para
  poder testear la lógica pura con `node:test` sin importar HeroUI.

## Cómo se retiró la ex-página `?stack=operativa`

**Fase 1** (log MCP `#8020`, commit incluido en `748cc97`) —
limpieza estructural:
- Quitado `"operativa"` de `InfraStack`; borrados `OperativaSubTab`,
  `OperativaDrawerTab`, `OPERATIVA_SUB_TABS`, `OPERATIVA_DRAWER_TABS`,
  `ctab`, `dtab` de `types/filters.ts`.
- Migración silente `?stack=operativa` + purga de `env`/`ctab`/`dtab` en
  `useInfraFilters:64-89` con `setSp((prev) => …, { replace: true })`.
- 14 archivos borrados en `views/operativa/` (la ex-página + sus tabs y
  filtros de status).
- Sobrevivieron los 3 modales + drawer tabs + hooks + types para reciclar.

**Fase 2** (log MCP `#8080`) — entry points:
- `useProdStatus` centralizado en `BeUnifiedView`.
- Botón "Operativa" en `ProdBannerCell` + chip icon-only en cada minicard.
- Stub del modal para validar el wiring end-to-end antes de construir el real.

**Fase 3+5+6** (log MCP `#8084`, commit `748cc97`) — implementación:
- Construcción del `BackendOpsModal` real con sub-modales apilados +
  `BeDeployProgressModal` como tercer nivel.
- `git mv` de 15 archivos sobrevivientes a `views/be-unified/ops/…`; borrado
  de `views/operativa/` completa (+ `useServiceCommands.ts` sin consumers
  desde Fase 1 y `tabs/ProdStatusRow.tsx` ya migrado al `.tsx` de utils).
- Renombre `operativaUi.ts` → `backendOpsUi.ts` con el `kind: "menu"` nuevo.
- Split `prodStatusTint.tsx` en `.ts` (puro, testeable) + `prodStatusCells.tsx`
  (JSX).
- Housekeeping URL verificado (0 hits de `views/operativa` en `src/`).
- Test de `computeTint` con 7 casos, 7/7 pass.
