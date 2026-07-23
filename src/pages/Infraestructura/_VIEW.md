# InfraestructuraPage

**Ruta**: `/infraestructura`
**Reemplazó a**: `/sandbox` (retirado en Fase 5 de #2114) y `/deployments` (retirado en Fase 5 de #2114) — los redirects siguen activos en `App.tsx` por compatibilidad con bookmarks.
**Planes MCP**: #2114 (rediseño inicial env×stack, done) + #2128 + #2146 + #2164 (rollout previo, ver historial abajo) + **#2180** (unificación Sbx+Prod por stack — este rediseño).
**Sprint**: #92 (bootstrap-del-mcp-admin-panel-fe-2026w27)

## Motivación

Tras el rediseño inicial (env × stack — 4 vistas) y las mejoras iterativas #2128/#2146/#2164, el user pidió colapsar el eje `env`:

> "El problema hoy es que tengo que hacer muchos clicks para poder hacer la trazabilidad de los commits y ramas que están corriendo en uno y otro, así como también poder ejecutar las acciones y ver las respuestas en tiempo 'real' (ejecuto el cambio y lo veo en el momento sin tener que viajar a la otra tab para buscarlo)."

Plan #2180 unifica Sbx+Prod dentro de cada stack:

- **Solo 2 tabs top-level**: `fe` y `be`.
- FE se resuelve con **split 2 columnas** (Sbx-izq / Prod-der) — opción FE-A.
- BE se resuelve con **vista rama-céntrica** — opción BE-2: canónico card + N branch cards + registry footer. Cada branch card fusiona Sandbox (worktree/lease) + Registry (última build success) + Prod (deploy actual si corre en Prod). Border-success + chip "corre en Prod" en la rama que corre.

## URL params

| Param     | Tipo              | Default | Semántica                                       |
|-----------|-------------------|---------|-------------------------------------------------|
| stack     | `fe \| be`        | `be`    | Tab principal FE o BE                           |
| slug      | string            | null    | Ítem seleccionado en col 1                      |
| drawer    | string            | null    | Sub-ítem abierto en drawer                      |
| q         | string            | ""      | Búsqueda libre col 1 (`inputText` local+commit) |
| leased    | "1"               | absent  | Solo BE: filtrar por con-lease                  |
| tab       | string            | null    | Legacy — sin consumidor actual                  |
| svc_stack | string            | ""      | Solo BE: filtrar por stack del service          |

**Backwards-compat `?env=`**: si entra un link viejo con `?env=sandbox|prod`, `useInfraFilters` lo limpia sin redirect (`useEffect` de mount → `setSp` funcional). La selección se ignora — la vista unificada muestra ambos entornos siempre.

### Namespace del `drawer` key por vista

| Prefijo               | Vista       | Contenido                                             |
|-----------------------|-------------|-------------------------------------------------------|
| `sbx:img:<repo>:<tag>`| FE unificado| Detalle imagen desde el lado Sandbox (registry)       |
| `prod:img:<tag>`      | FE unificado| Detalle imagen desde el lado Producción               |
| `prod:promo:<id>`     | FE unificado| Detalle de una promoción histórica en Prod            |
| `wt:<label>`          | BE unificado| Detalle worktree (git + últimos 10 commits)           |
| `build:<id>`          | BE unificado| Detalle build de un `BuildRequest`                    |
| `branch:<name>`       | BE unificado| Hint "sin worktree — creá uno para ver diff"          |
| `history`             | BE unificado| `MountHistoryTable` completo con infinite scroll      |
| `logs:<slug>`         | BE y FE     | Consola de logs del proyecto en **sandbox** (#2231)   |
| `logs:<slug>:<comp>`  | BE unificado| Idem, acotada a un componente (`gunicorn`, `celery_worker`, …) |

**`logs:` (plan #2231)** — `InfraLogsDrawerBody` resuelve el `log_key` contra `GET /api/management/logs/sources` (misma query key que `/logs` ⇒ dedup) y embebe `LogsConsolePanel variant="embedded"` con `preset=15m` y `live=1`. Es la única key del namespace que **no depende del mount**: los logs existen aunque no haya worktree aplicado, así que el drawer abre con el mount todavía en vuelo. El CTA "Abrir consola completa" navega a `/logs` con el contexto serializado por `filtersToUrl`. Botón de entrada: banner Sandbox (`SbxSnapshotSubheader`) del `BeUnifiedDetailPanel` (BE) y `SbxFeSnapshotSubheader` (FE, icon-only).

## Vistas por stack (post-#2180)

| Stack | Vista           | Detail panel                                    | Endpoints principales                           |
|-------|-----------------|-------------------------------------------------|-------------------------------------------------|
| fe    | `FeUnifiedView` | `FeUnifiedDetailPanel` (split 2 cols Sbx\|Prod) | `getRegistryRepos`, `getProdStatus`, `postRegistryMount`, `promoteProdMount` |
| be    | `BeUnifiedView` | `BeUnifiedDetailPanel` (**8-col split 5+3**, Fase 9) | `getMountState`, `getMountsBulk`, `listServiceBuilds`, `listBeDeploys`, `postServiceBuild`, `postBeDeploy`, `getBeDeploy` |

Cada panel embebe/coordina los sub-paneles Sbx y Prod internamente sin exponer el eje env al user.

**BE Fase 9 layout** (`xl:grid-cols-8` = 5/8 Sbx + 3/8 Prod). Header único fijo arriba (los banners **son** el encabezado, espeja al FE — sin `<header>` aparte que duplicaba altura):

```
┌── SbxSnapshotSubheader (col-span-5) ──────────┬── ProdSnapshotSubheader + BeDriftChip ─┐  ← header fijo
│ Sandbox · slug · FJ · [Logs][ActionStrip][X]  │ Producción · slug · git info           │
├───────────────────────────────────────────────┼────────────────────────────────────────┤
│ N × BeUnifiedBranchCard (Sbx + Registry only) │ Deploy activo banner (opt)             │  ← body (scroll)
│ BeUnifiedRegistrySection (Estado en Sbx/Prod) │ Historial deploys accordion            │
│ BeUnifiedCanonicalCard (al pie)               │  ↳ Rollback per row                    │
│                                               │  ↳ Chevron: steps compose              │
└───────────────────────────────────────────────┴────────────────────────────────────────┘
```

**FE layout** también `xl:grid-cols-8` (5+3): SbxFeDetailPanel `col-span-5`, ProdFeDetailPanel `col-span-3`. Ratio 5/8-3/8 uniforme para FE y BE.

## Árbol de componentes

```
InfraestructuraPage
├─ header
│  ├─ h1 + descripción
│  └─ [InfraStackSubTabs ─── slot filtros portal]  ← ya no hay InfraEnvTabs/InfraEnvBanner
└─ view (según stack)
   ├─ FeUnifiedView
   │  ├─ SbxFeMinicardList (col 1) — reusa lista de FrontendProjects del registry
   │  └─ FeUnifiedDetailPanel (col 2 - 4/5)
   │     ├─ header: h2 slug + FeDriftChip (en sync / sbx ≠ prod / sin push)
   │     ├─ xl:grid-cols-2
   │     │  ├─ SbxFeDetailPanel (izq)
   │     │  │  └─ push-guide/FeRegistryPushGuide (modal 3xl — pasos + tokens)
   │     │  └─ ProdFeDetailPanel (der)
   │     ├─ InfraDetailDrawer (sbx:img:*/prod:img:*/prod:promo:* con dispatcher interno)
   │     ├─ ConfirmMountModal (mount manual sandbox, hoisted)
   │     ├─ ProdConfirmPromoteModal (reusado 1:1 de Deployments/)
   │     └─ ProdDeployProgressModal (reusado 1:1)
   └─ BeUnifiedView
      ├─ InfraHeaderFiltersSlot → SbxBeFilters
      ├─ SbxBeMinicardList (col 1) + SbxBeBuildsHint (popover)
      └─ BeUnifiedDetailPanel (col 2 - 4/5)
         ├─ slug=null → SandboxAuditView (empty state con 3 sub-tabs)
         └─ slug=X →
            header fijo (banners = encabezado): SbxSnapshotSubheader (slug + chip FJ + Logs + SandboxActionStrip) | ProdSnapshotSubheader (slug + BeDriftChip)
            ├─ N × BeUnifiedBranchCard       (una por rama activa)
            │   └─ CommitDetailAccordion (expandible por card)
            ├─ BeUnifiedRegistrySection      (tabla con toggle "Incluir huérfanas")
            │   └─ CommitDetailAccordion (expandible por row)
            ├─ BeUnifiedCanonicalCard        (al pie de la columna Sandbox)
            ├─ InfraDetailDrawer (wt:<label> | build:<id> | branch:<name> | history)
            ├─ BuildConfirmModal (Sandbox/components/builds, reusado)
            ├─ shared/BeDeployConfirmModal + shared/BeDeployProgressModal
            └─ PlansModal (hoisted, para PlanChip del CommitDetailAccordion)
```

## Modelo rama-céntrico BE-2 (#2180 Fase 3)

`types/beBranchModel.ts` + `views/be-unified/hooks/useBeBranchModel.ts`.

**Input**:
```ts
useBeBranchModel({
  mount: MountState | null,           // GET /services/{slug}/mount
  builds: BuildRequest[],             // history del service (filter de listServiceBuilds)
  deploys: BeDeploysListItem | null,  // item del service en listBeDeploys
})
```

**Output**:
```ts
{
  canonical: CanonicalCard,      // ref + sha + isAppliedNow + overriddenByLabel
  branches: BranchCard[],        // fusion Sbx/Registry/Prod por rama
  orphanBuilds: BuildRequest[],  // builds cuya rama no aparece como card
}
```

**Reglas de aggregation** (documentadas inline):
- Alias `git_ref === "latest"` → resuelve al ref del canónico (`resolveRefAlias`).
- Rama activa = ≥ 1 señal: worktree en el mount, deploy prod success actual, o build success en últimos 30 días (`ACTIVE_BUILD_WINDOW_MS`).
- La rama que "corre en Prod" = la del último deploy success (via `buildByVersion` cross-lookup version → git_ref).
- Sort: canonical primero, luego la que corre en Prod, luego por `lastSuccessBuild.created_at` desc.
- **Huérfanos**: builds cuya `git_ref` (post-alias) no está en `branches[].name`. Hidden por default en la registry section (toggle `[ ] Incluir huérfanas`, persistido en localStorage `infra-be-registry:include-orphans`).

## Lenguaje de color de entorno

Regla única de toda la página (y replicada en `Logs/components/LogsEnvTabs`):

| Entorno | Color | Dónde |
|---|---|---|
| **Sandbox** | `secondary` | banner `Sbx*SnapshotSubheader`, chip del tag montado, chip `montada` / `aplicado ahora`, badge `sbx` de fila, fondo de fila `corre en sbx`, botones que montan sandbox (`Volver a esta versión`, `Cómo pushear`, confirm del `ConfirmMountModal`). |
| **Producción** | `success` | banner `Prod*SnapshotSubheader`, chip del tag/version corriendo, badge `prod` de fila, fondo de fila `corre en prod`, botones que tocan prod (`Deploy`, `Promover`, `Rollback`), banner "Deploy activo", mini-tabs de los paneles Prod. |
| **Ambos a la vez** | degradado `secondary → success` | fila de imagen/build que corre en sandbox **y** en prod (`SbxFeDetailPanel`, `BeUnifiedRegistrySection`). Evita la colisión con los dos casos simples. |

Quedan **fuera** del lenguaje de entorno (no se recolorean): escalas de status de job (`DEPLOY_STATUS_COLOR`, `BuildStatusChip`, steps del compose — `running` sigue `primary`), chips de drift (`BeDriftChip`, `FeDriftDividerIcon`: `success` = en sync / `warning` = drift), cajas de advertencia de los confirm modals, y el color de rama canónica (`primary`). Después de este cambio `primary` y `warning` ya no significan entorno, así que un chip `running` azul dentro de la columna Prod no se lee como "sandbox".

## Componentes nuevos (#2180)

### `components/FeDriftChip.tsx`
Chip compacto que resume drift Sbx↔Prod para un FP. Estados: "sin push" (default) | "en sync" (success) | "sbx ≠ prod" (warning con tooltip mostrando ambos tags). Vive en el header del `FeUnifiedDetailPanel`.

### `components/BeDriftChip.tsx` + `components/SbxSnapshotSubheader.tsx` + `components/ProdSnapshotSubheader.tsx`
Post-Fase 9 el ex-`BeCurrentSnapshotStrip` se splitea en 2 sub-headers reusables, uno por columna del layout 4-col.

- **`BeDriftChip`**: 5 estados computados por `computeBeDriftState({sbxSha, prodSha, sbxRef, prodRef})`:
  - `sync` (success) — mismo SHA en Sbx y Prod.
  - `drift-same-ref` (warning) — misma rama, distinto SHA.
  - `drift-diff-ref` (warning) — ramas distintas.
  - `no-prod` (default) — sin deploy prod registrado.
  - `no-sbx` (default) — sin worktree aplicado en Sbx.
  - Tooltip contextual por estado con los refs y shorts.
- **`SbxSnapshotSubheader`**: header único del lado Sandbox (espeja al FE). Row 1 = icono Server (secondary) + label + `actions` (Logs + `SandboxActionStrip`). Row 2 = `slug` (h2 prominente) + `badge` (link FJ) + git info (ref + short SHA tooltip full + contexto autor/commit-timestamp/label). Fondo `bg-secondary-50/30`, `h-full` para llenar la celda del grid. Placeholder cuando `sandbox sin worktree aplicado`.
- **`ProdSnapshotSubheader`**: header único del lado Producción. Row 1 = icono Rocket (success) + label + `BeDriftChip`. Row 2 = `slug` + git info (ref + short SHA + contexto version/deployedBy/timestamp). Fondo `bg-success-50/30`, `h-full`. Placeholder cuando `sin deploy de producción registrado`. Recibe `sbxForDrift` para computar el drift respecto de Sandbox.

### `views/fe-unified/FeUnifiedDetailPanel.tsx`
Split 2 cols embebiendo `SbxFeDetailPanel` (izq, mismo shape) + `ProdFeDetailPanel` (der, mismo shape). Divider vertical en xl, apila en < xl. Cuando el FP no tiene deploy prod → placeholder "Promové una versión desde la sandbox para arrancar el ciclo" en la col der.

### `views/fe-unified/FeUnifiedView.tsx`
Orquesta selección + fetch (dedup `["getRegistryRepos"]` + `["getProdStatus"]`) + modales prod (promote + progress) + `ConfirmMountModal` (mount sbx) + drawer con dispatcher que rutea por prefijo `sbx:`/`prod:`.

### `views/be-unified/BeUnifiedCanonicalCard.tsx`
Card destacada del tope. Chip `aplicado ahora` (secondary — es estado de Sandbox) cuando `canonical.isAppliedNow`, chip `pisado por wt:<label>` (warning) cuando `overriddenByLabel != null`. Expandible → `CommitDetailAccordion` con `worktreeLabel="canonical"`.

### `views/be-unified/BeUnifiedBranchCard.tsx`
Una card por `BranchCard`. Header: nombre + chips condicionales (corre en Prod | canonical | dirty | count builds). Botonera: Hammer (build+push) + Rocket (deploy prod) + "Ver diff" + chevron expand. Tri-columna interna (`md:grid-cols-3`): `SbxCell` | `RegistryCell` | `ProdCell`. Border-success + tint cuando `isRunningInProd`.

### `views/be-unified/BeUnifiedRegistrySection.tsx`
Footer con tabla completa de builds registry. Toggle `Incluir huérfanas` (persist localStorage). Row en italic + chip "huérfana" para builds cuya rama no aparece arriba.

**Columna Estado** (Gap #1 Opción A):
- Badge `sbx` (secondary) cuando `build.result.sha === appliedShaLong`.
- Badge `prod` (success) cuando `build.result.version === prodCurrentVersion`.
- Ambos coexisten si el build está en Sbx y Prod (in sync) — la fila usa el degradado `secondary → success`. Fallback: `BuildStatusChip` original si no está en ninguno.

**Sort priority**:
1. `en Prod` primero.
2. `en Sbx` (y no en Prod).
3. Resto (por `created_at` desc).
4. Huérfanas al fondo (solo visibles con el toggle).

**Botón Deploy con énfasis** cuando el build está `en Sbx` pero no `en Prod` y hay `canPromoteProd`: `variant="solid" color="success"` con texto "Deploy" (en vez del icono Rocket suelto). Es el candidato natural para el siguiente deploy.

### `views/be-unified/BeUnifiedProdColumn.tsx` (Fase 9)
Columna Producción `col-span-1` del layout 4-col. Vertical compacto (~1/4 del ancho del panel). El `ProdSnapshotSubheader` (con drift chip) ya **no** vive acá: subió al header fijo del panel para no duplicar encabezado.

1. **Banner "Deploy activo"** cuando `lastDeploy.status ∈ {running, requested}`. Copy: version + requestor + iniciado hace X + link "Ver steps" (abre drawer `deploy:<id>`).
2. **Historial de deploys** con `<ul>` compacto:
   - Row: version + status chip + dev + when + `ConfirmationChip` (webhook confirmed).
   - Chevron por row abre sub-row con **steps del compose** (`getBeDeploy` fetch on-demand, cache key `["infra","prod","be","deploy-detail", slug, remoteDeployId]`). Cada step muestra name + status + exit_code + output (pre-formateado con `max-h-32` scroll).
   - **Rollback per row** (icono `RotateCcw`): mismo endpoint `postBeDeploy` con la version del row. Gated por `canPromoteProd && !isCurrent && d.status === "success"`. Tooltip explica qué habilita/deshabilita.
   - Cap 10 rows visibles + hint `+N deploys anteriores no listados` (los viejos siguen accesibles por drawer via cliqueo).

**Rollback = Deploy = mismo endpoint** — la doc del `POST /services/{slug}/deploy` explicita "misma llamada, tag distinto" para rollback. El modal `BeDeployConfirmModal` funciona identity para ambos casos.

### `views/be-unified/BeUnifiedRegistrySection.tsx` (post-Fase 9)
Vive dentro de `col-span-5` (Sandbox area). Sort priority prod → sbx → resto + chips `en Sbx` / `en Prod` + botón énfasis para el candidato natural.

**Nueva columna SHA** (post-#2180 iteración): `<button>` con el hash short (8 chars) por row. Hover → `AppTooltip` variant=dense con sha full + ref + version + timestamp de build + hint "Click para ver commit + plan asociado". Click → dispara `onOpenCommitDrawer({sha, ref, worktreeLabel})` que abre el `InfraDetailDrawer side="left"` con `<CommitDrawerContent>`.

### Left-side commit drawer (post-#2180 iteración)
`InfraDetailDrawer` recibió `side?: "left" | "right"` (default `right` para retro-compat) + `widthClass?` (default `xl:w-[62%]`). El BE panel abre un segundo drawer `side="left" widthClass="xl:w-[40%]"` desde el hash de la registry table:

- **`CommitDrawerContent`** (inline en `BeUnifiedDetailPanel`): fetcha `mount/recent_commits` para el worktree del ref (dedup con `CommitDetailAccordion` via query key `["mountRecentCommits", slug, worktreeLabel, 10]`), busca el commit por `sha` exacto o prefixed.
- Renderiza: SHA full + ref + subject + author + committed_at (absoluto + relativo) + parents.
- **Sección "Plan / Bug / FR / Directive origen"** con `PlanChip` cuando `commit.linked_plan_ref` está presente. Click en el chip abre el modal embebido del plan via `onOpenPlan` (hoisteado en el panel).
- Forward-compat con FR #2163: sin `linked_plan_ref` emitido por el BE, la sección muestra un hint claro ("El BE aún no emite el campo `linked_plan_ref`, FR #2163 pendiente"). Cuando la FR mergee, el chip aparece automáticamente sin cambio FE.

**Coexistencia de drawers**: right drawer (drawerKey del panel — build/wt/deploy/history) y left drawer (commit-only) tienen state independiente. Ambos son `absolute inset-y-0` dentro del wrapper `relative` del panel del outer view; se pueden abrir simultáneamente si el user quiere comparar. El z-index (`z-10`) es igual para los 2 — se apilan por orden DOM (el segundo montado gana).

### `BeDeployAssistantSection` (eliminado en Fase 9)
El CTA "deploy candidato" quedó absorbido por (a) el botón énfasis solid success en la registry table, y (b) el banner deploy activo + rollback en la col Prod.

### `views/be-unified/BeUnifiedDetailPanel.tsx`
Orquesta el layout BE-2 completo. Fetch de mount + builds + deploys (dedup con keys existentes). Modales hoisteados: `BuildConfirmModal`, `BeDeployConfirmModal`, `BeDeployProgressModal`, `PlansModal`. Drawer dispatcher para `wt:` / `build:` / `branch:` / `history`.

**Altura acotada — sin scroll general del panel**: la cadena `Layout main (h-screen) → InfraestructuraPage (h-full min-h-0 overflow-hidden) → BeUnifiedView (flex-1 min-h-0) → grid (grid-rows-[auto_minmax(0,1fr)] xl:grid-rows-[minmax(0,1fr)]) → col detalle (min-h-0 overflow-hidden) → panel (h-full max-h-full overflow-hidden)` deja al panel exactamente con el alto del viewport.

El `minmax(0,…)` en las filas de ambos grids es obligatorio: las filas de un grid **no encogen** ante déficit, así que con `auto` el contenido empujaba el alto hacia arriba en la cadena.

En `xl` el body del panel **no scrollea** (`xl:overflow-hidden`) — scrollean las dos columnas del split 5+3 por separado (`xl:min-h-0 xl:overflow-y-auto xl:overflow-x-hidden`). Así recorrer un canonical con muchos commits o un registry largo no arrastra la columna Producción fuera de vista. El `xl:overflow-x-hidden` es necesario: fijar sólo `overflow-y` fuerza el eje X a `auto` y aparece una barra horizontal espuria.

Debajo de `xl` las columnas apilan y el scroll vuelve al body del panel; la columna de minicards de `BeUnifiedView` se capa con `max-h-[40vh]` para que la fila del panel conserve altura.

### `views/be-unified/BeUnifiedView.tsx`
Shell del BE unificado. Reusa queries del ex-`SbxBeView` (services + devs + mounts bulk + feature jobs) + minicards + filters. Empty state (slug=null) = `SandboxAuditView`.

## Componentes retirados en #2180

Estos vivían en el modelo env×stack y quedaron obsoletos con la unificación:

- `components/InfraEnvBanner.tsx` — el banner env desapareció.
- `components/InfraEnvTabs.tsx` — reemplazado por solo `InfraStackSubTabs`.
- `components/InfraEmptySelection.tsx` — con las 2 tabs siempre activas, el fallback no es reachable.
- `views/sbx/SbxFeView.tsx` — reemplazado por `FeUnifiedView`.
- `views/sbx/SbxBeView.tsx` — reemplazado por `BeUnifiedView`.
- `views/sbx/SbxBeDetailPanel.tsx` — reemplazado por `BeUnifiedDetailPanel`.
- `views/sbx/sections/BeCanonicalSection.tsx` — reemplazado por `BeUnifiedCanonicalCard`.
- `views/sbx/sections/BeWorktreesSection.tsx` — absorbido en las branch cards.
- `views/sbx/sections/BeBuildsSection.tsx` — absorbido en la registry section.
- `views/sbx/sections/BeMountHistorySection.tsx` — el drawer del panel unificado cubre history.
- `views/prod/ProdBeView.tsx`, `views/prod/ProdBeDetailPanel.tsx`, `views/prod/ProdBeMinicardList.tsx`.
- `views/prod/ProdFeView.tsx`, `views/prod/ProdFeMinicardList.tsx`.
- Charts hand-rolled: `BeDeployStatusDonut`, `BeBuildFrequencyStrip`, `BeWorktreeTimelineStrip` (sin consumidor en el layout nuevo — se agregarán stripes solo si aparece necesidad concreta).

`ProdFeDetailPanel.tsx` y `SbxFeDetailPanel.tsx` **se preservan** (los embebe `FeUnifiedDetailPanel`).

## Rollout completo (todas las fases done)

| Plan  | Alcance                                                          |
|:-----:|-------------------------------------------------------------------|
| #2114 Fase 0-5 | Rediseño inicial env × stack + 4 vistas                   |
| #2128 Fases A/B/C | BE ramas como pivote + charts hand-rolled              |
| #2146 + #2147 (BE) | CommitPickerList + Deploy-to-prod inline + SHA en header |
| #2146 + #2148 (FE) | FeRegistryPushGuide + chip "corre en prod" + banda-warning |
| #2164 Fases 1-3    | `CommitDetailAccordion` en Sbx/BE + Prod/BE            |
| **#2180 Fases 1-8** | **Unificación Sbx+Prod por stack (esta iteración)**   |

### `Pipeline/components/PlanChip.tsx` (enriquecido en Fase 9)

Chip del plan de origen — se usa en JobDetail headers y en el `CommitDetailAccordion` cuando el BE emite `linked_plan_ref` (FR #2163 abierta).

- **Click** → `onOpen(planId)`, típicamente abre `PlansModal` embebido.
- **Hover** → `AppTooltip` variant=dense con:
  - **Title**: `<kindLabel> #<id>`.
  - **Subtitle**: `plan.title`.
  - **Rows**: Creador (author.name), Cuándo (relativo), Asignado (assignee.name o "sin asignar"), Scope (`scope_type:scope_id`).
  - **Footer**: `Creado <absolute>` + hint "Click para abrir" si `onOpen`.
- Fetch via `["getPlan", id]`, cache compartida con `JobPlanSummary` y `PlanDetail`. Post-Fase 9 el fetch es siempre habilitado (antes se skippeaba con `planKindHint`) — el hover requiere data completa.

Cuando el BE emita `linked_plan_ref` en `MountRecentCommitsResponse.commits[]` (FR #2163), el chip aparece automáticamente en cada commit del `CommitDetailAccordion` con el tooltip funcionando sin cambios adicionales.

## Dependencias BE abiertas (heredadas de #2164)

Registradas como FRs contra `service:mcp`:

- **FR #2163** — Agregar `linked_plan_ref?: {id, kind, title} | null` a `MountRecentCommitsResponse.commits[]`. Sin este campo el `PlanChip` del `CommitDetailAccordion` queda oculto. Cuando el BE lo agregue, aparece automáticamente en todos los consumers sin cambio de código FE.
- **FR #2165** — Agregar `built_from_sha` (y `built_from_ref`) a `RegistryImage`. Habilitará el accordion de commits en el FE (Sbx/FE + Prod/FE tablas de imágenes) — hoy no correlacionable.

## Decisiones congeladas

- **2 tabs top-level** (`fe` | `be`) sin eje env. La info de ambos entornos vive dentro de cada tab.
- **FE unificado con split vertical 2 cols** (`xl:grid-cols-2`) — sub-paneles preservados sin refactor mayor.
- **BE unificado rama-céntrico**: canonical card siempre visible + N branch cards + registry footer. Cada branch card fusiona Sbx/Registry/Prod. La rama que corre en Prod: `border-success` + chip.
- **Huérfanos ocultos por default** en la registry section, toggle opt-in con localStorage.
- **Canonical siempre visible arriba**: la card canonical se muestra aunque un worktree la pise (chip `pisado por wt:X`).
- **Backwards-compat `?env=`**: se limpia al mount sin redirect. No rompe bookmarks viejos.
- **Redirects `/sandbox` → `?stack=be` y `/deployments` → `?stack=fe`** activos en `App.tsx`.
- **Drawer derecho** con `position: absolute` dentro de col 2 + sin backdrop — excepción documentada al patrón modal canónico.
- **Query keys legacy preservadas** (`["getProdStatus"]`, `["getRegistryRepos"]`, `["getMountsBulk", …]`, `["listServiceBuilds"]`, `["getMountState", slug]`, `["infra","prod","be","deploys"]`) — dedup automático cross-view.
- **Extract `beStatusColors.ts`** para `DEPLOY_STATUS_COLOR` + `mountLeaseColor`.

## Componentes reusados desde Infraestructura

**Sandbox/** (activos):
- `Sandbox/components/*`: `CompactServiceCard`, `SandboxActionStrip`, `RequestMountModal`, `CreateWorktreeModal`, `MountHistoryTable`, `MountRecentActivityBlock`, `builds/*` (incl. `BuildConfirmModal` + `BuildStatusChip`), `audit/*`, `lease-graph/*`, `SandboxEmptyState`.
- `Sandbox/hooks/useMountsSse.ts`.
- `Sandbox/views/SandboxAuditView.tsx` (empty state BE unificado).
- `Sandbox/types/{modalView,serviceDetailTab,auditFilters}.ts`.
- `Sandbox/utils/{formatRelative,leaseTokenStorage,mountCaps,buildCaps,auditMetrics,auditRows,formatLeaseTtl}.ts`.

**Deployments/** (activos):
- `Deployments/components/ProdFpTable.tsx` — exporta `StatusChip` + `ConfirmationChip`.
- `Deployments/components/ProdConfirmPromoteModal.tsx`.
- `Deployments/components/ProdDeployProgressModal.tsx`.
- `Deployments/types/modalView.ts`.

## Peculiaridades del CLAUDE.md aplicadas

| # | Cómo se aplica |
|:-:|---|
| 1 | `ApiErrorMessage` inline en cada mutation/query — sin toasts. |
| 4 | Aliases `@core`/`@auth` vía `vite.config.ts` únicamente. |
| 5 | `inputText` local + commit en `SbxBeFilters` (Enter/blur/clear). |
| 6 | `setSp((prev) => …)` centralizado en `useInfraFilters.patchFilters` + en `BeUnifiedView.setSvcStack`. |
| 7 | Charts hand-rolled: se removieron los 3 anteriores por falta de consumidor en el layout unificado; se re-agregarán solo si la ergonomía lo requiere. |
| 9 | Layout 1/5-4/5 = cabecera 2 columnas canónica en las 2 vistas actuales. |
| 11 | `<thead>` sticky en TODAS las tablas de detail panels (helpers `<ThSticky>` locales). |

## Directivas integradas

- **#2081** — Prod/FE registry + promote → Fase 1 de #2114 (hoy absorbido por `FeUnifiedDetailPanel`).
- **#2091** — BE deploy a prod → Fase 2 de #2114 (hoy absorbido por `BeUnifiedBranchCard` + `BeUnifiedRegistrySection`).

## Rutas legacy con redirect

- `/sandbox` → `/infraestructura?stack=be` (replace)
- `/deployments` → `/infraestructura?stack=fe` (replace)
