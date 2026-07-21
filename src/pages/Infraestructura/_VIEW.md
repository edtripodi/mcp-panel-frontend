# InfraestructuraPage

**Ruta**: `/infraestructura`
**Reemplazó a**: `/sandbox` (retirado en Fase 5 de #2114) y `/deployments` (retirado en Fase 5 de #2114) — los redirects siguen activos en `App.tsx` por compatibilidad con bookmarks.
**Planes MCP**: #2114 (rediseño inicial, done) + #2128 (refacción BE al pattern de ramas, done) con sub-fases A/B/C (#2130/#2131/#2132) + #2146 (acciones commit→build→deploy, done) con sub-planes #2147 (BE) y #2148 (FE).
**Sprint**: #92 (bootstrap-del-mcp-admin-panel-fe-2026w27)

## Motivación

Unificar Sandbox y Deployments bajo un tablero ortogonal **env × stack** (Sandbox|Producción × FE|BE) — 4 vistas totales. El panel es "qué está pasando ahora, qué pasó y qué acciones tomar" sobre infraestructura FE/BE en ambos entornos.

Tras la unificación inicial (#2114), la tab BE fue refactorizada en #2128 para cumplir el requisito del prompt original del user:

> "Para el backend, haremos una extensión de todo esto, adaptándolo a la complejidad que el BE tiene por sobre el FE. **Necesitamos ver las ramas existentes y qué pasa en cada una de ellas (canonical como fuente de verdad).**"

Detail panels de BE ahora usan un layout lineal en secciones (como Prod/FE), con el canonical branch como pivote y worktrees como cards apiladas debajo.

## URL params

| Param     | Tipo              | Default                  | Semántica                                       |
|-----------|-------------------|--------------------------|-------------------------------------------------|
| env       | `sandbox \| prod` | `sandbox`                | Entorno operativo                               |
| stack     | `fe \| be`        | `be` (sbx) / `fe` (prod) | Sub-sección FE o BE                             |
| slug      | string            | null                     | Ítem seleccionado en col 1                      |
| drawer    | string            | null                     | Sub-ítem abierto en drawer                      |
| q         | string            | ""                       | Búsqueda libre col 1 (`inputText` local+commit) |
| leased    | "1"               | absent                   | Solo Sbx/BE: filtrar por con-lease              |
| tab       | string            | null                     | Legacy — Sbx/BE ya no lo consume post #2130     |
| svc_stack | string            | ""                       | Solo Sbx/BE: filtrar por stack del service      |

### Namespace del `drawer` key por vista

| Prefijo         | Vista        | Contenido                                             |
|-----------------|--------------|-------------------------------------------------------|
| `img:<tag>`     | Prod/FE      | Detalle imagen del registry                           |
| `promo:<id>`    | Prod/FE      | Detalle promoción histórica                           |
| `img:<repo>:<tag>` | Sbx/FE   | Detalle imagen del registry (2 componentes)           |
| `deploy:<id>`   | Prod/BE      | Detalle deploy con steps del compose                  |
| `wt:<label>`    | Sbx/BE       | Detalle worktree (git + últimos 10 commits)           |
| `build:<id>`    | Sbx/BE       | Placeholder (TBD futuro)                              |
| `history`       | Sbx/BE       | `MountHistoryTable` completo con infinite scroll      |

## Vistas por combinación (env × stack)

| Env / Stack   | Componente         | Detail panel                                       | Endpoints principales                                   |
|---------------|--------------------|----------------------------------------------------|---------------------------------------------------------|
| sandbox / be  | `SbxBeView`        | `SbxBeDetailPanel` (lineal: canonical + worktrees + builds + historial) | `getMountState`, `getMountsBulk`, `listServiceBuilds`, SSE |
| sandbox / fe  | `SbxFeView`        | `SbxFeDetailPanel` (sub-secciones por repo)         | `getRegistryRepos` (dedup con Prod/FE), `postRegistryMount`         |
| prod / fe     | `ProdFeView`       | `ProdFeDetailPanel` (estado remoto + imágenes + historial) | `getProdStatus`, `getRegistryRepos`, `promoteProdMount` |
| prod / be     | `ProdBeView`       | `ProdBeDetailPanel` (deploy activo + ramas + historial + donut) | `listBeDeploys`, `postBeDeploy`, `getBeDeploy`, `listServiceBuilds` |

## Árbol de componentes (final post-#2128)

```
InfraestructuraPage
├─ header
│  ├─ h1 + descripción
│  └─ [InfraEnvTabs › InfraStackSubTabs ────── slot filtros portal]
└─ view (según env + stack)
   ├─ SbxBeView
   │  ├─ InfraHeaderFiltersSlot → SbxBeFilters (search inputText + popover svc_stack + leased)
   │  ├─ SbxBeMinicardList (col 1) — reusa CompactServiceCard + SbxBeBuildsHint (popover)
   │  └─ SbxBeDetailPanel (col 2)
   │     ├─ slug=null → SandboxAuditView
   │     └─ slug=X →
   │        header sticky: slug + applied_label + [Rocket→Prod/BE] + SandboxActionStrip
   │        ├─ sections/BeCanonicalSection (bloque destacado primary)
   │        ├─ sections/BeWorktreesSection
   │        │   ├─ charts/BeWorktreeTimelineStrip (SVG hand-rolled)
   │        │   └─ ul de WorktreeCard (applied primero highlighted success)
   │        ├─ sections/BeBuildsSection (tabla + trigger self-contained + columna Deployar a prod)
   │        │   ├─ BuildConfirmModal (Sandbox/) — usa CommitPickerList (#2147 B1)
   │        │   ├─ shared/BeDeployConfirmModal (compartido con ProdBeView)
   │        │   └─ shared/BeDeployProgressModal (compartido; slot terminalExtraActions "Ver en Prod/BE")
   │        └─ sections/BeMountHistorySection (MountRecentActivityBlock reusado)
   │        └─ InfraDetailDrawer (wt:<label> | build:<id> | history)
   ├─ SbxFeView
   │  ├─ SbxFeMinicardList (col 1)
   │  ├─ SbxFeDetailPanel (col 2) — tabla imágenes + acciones inline + chip "corre en prod" (F2)
   │  │  ├─ header: h2 + chip tag actual + banda-warning si prod≠sbx + [Upload→push-guide]
   │  │  └─ push-guide/FeRegistryPushGuide (modal 3xl — 5 pasos + RegistryTokensSection inline)
   │  ├─ InfraDetailDrawer (detalle imagen)
   │  └─ ConfirmMountModal (mount manual sandbox)
   ├─ ProdFeView
   │  ├─ ProdFeMinicardList (col 1) — StatusChip remoto
   │  ├─ ProdFeDetailPanel (col 2) — imágenes + historial
   │  ├─ InfraDetailDrawer (detalle imagen / promoción)
   │  ├─ ProdConfirmPromoteModal (reusado 1:1)
   │  └─ ProdDeployProgressModal (reusado 1:1)
   └─ ProdBeView
      ├─ ProdBeMinicardList (col 1)
      ├─ ProdBeDetailPanel (col 2)
      │  ├─ header: slug + chip + [Server→Sbx/BE] + SHA short del commit deployado (B3)
      │  ├─ ActiveDeploySection (running/requested)
      │  ├─ BranchesAndBuildsSection (agrupa por git_ref; canonical primero)
      │  │   └─ BeBuildFrequencyStrip (SVG hand-rolled compartido)
      │  └─ HistorySection + BeDeployStatusDonut (SVG hand-rolled)
      ├─ InfraDetailDrawer (deploy:<id> con steps del compose)
      ├─ shared/BeDeployConfirmModal (warning de prod real; extraído en #2147 B2)
      └─ shared/BeDeployProgressModal (polling on-read getBeDeploy; extraído en #2147 B2)
```

## Rollout completo (todas las fases done)

| Plan | Alcance                                                          | Log progress |
|:-:|-------------------------------------------------------------------|--------------|
| #2114 Fase 0-5 | Rediseño inicial (shell + 4 vistas + cleanup)         | #6474, #6475, #6477, #6478, #6479, #6480 |
| #2128 Fase A (#2130) | Sbx/BE detail panel rediseñado con ramas como pivote | #6489        |
| #2128 Fase B (#2131) | Prod/BE "Ramas y builds" agrupada por git_ref        | #6524        |
| #2128 Fase C (#2132) | Cross-jumps + BeWorktreeTimelineStrip + retiro huérfanos | (esta) |
| #2146 + #2147 (BE) | CommitPickerList + Deploy-to-prod desde Sbx/BE + SHA en header Prod/BE | (esta) |
| #2146 + #2148 (FE) | FeRegistryPushGuide (5 pasos + tokens inline) + chip "corre en prod" + banda-warning | (esta) |

## Archivos retirados en Fase C

- `src/pages/Sandbox/components/ServiceDetailPanel.tsx` — sin consumidores tras Fase A.
- `src/pages/Sandbox/components/ServiceDetailTabs.tsx` — sin consumidores. El type `ServiceDetailTab` se extrajo a `src/pages/Sandbox/types/serviceDetailTab.ts` porque `SandboxEmptyState` y `SbxBeBuildsHint` siguen tipando el arg del callback.

## Componentes reusados desde Infraestructura

**Sandbox/** (activos):
- `Sandbox/components/*` (excepto los 2 retirados): `CompactServiceCard`, `SandboxActionStrip`, `RequestMountModal`, `CreateWorktreeModal`, `MountHistoryTable`, `MountRecentActivityBlock`, `builds/*`, `audit/*`, `lease-graph/*`, `SandboxEmptyState`, `SwitchWorktreePopover`, `WorktreesTable`, `WorktreeGitStatusPopover`, `WorktreeActivityTimeline`, `MountStatusCard`, `MountActionsBar`, `MountQueueList`, `WorktreeDiffChip`.
- `Sandbox/hooks/useMountsSse.ts`.
- `Sandbox/views/SandboxAuditView.tsx` (empty state Sbx/BE).
- `Sandbox/types/{modalView,serviceDetailTab,auditFilters}.ts`.
- `Sandbox/utils/{formatRelative,leaseTokenStorage,mountCaps,buildCaps,auditMetrics,auditRows,formatLeaseTtl}.ts`.

**Deployments/** (activos):
- `Deployments/components/ProdFpTable.tsx` (exporta `StatusChip` + `ConfirmationChip`, reusados por 4 archivos de Infraestructura).
- `Deployments/components/ProdConfirmPromoteModal.tsx`.
- `Deployments/components/ProdDeployProgressModal.tsx`.
- `Deployments/types/modalView.ts`.

## Decisiones congeladas

- **Tabs env con segmented control custom** (peculiaridad #8), no `<Tabs>` HeroUI. Acento `warning` en Producción.
- **Layout 4 vistas idéntico**: `xl:grid-cols-5` con col 1 (1/5) = minicards, col 2 (4/5) = detalle.
- **Drawer derecho** con `position: absolute` dentro de col 2 + sin backdrop — excepción documentada al patrón modal canónico.
- **Detail panel BE con secciones lineales** (no tabs internas) — coherente con Prod/FE y Prod/BE. `ServiceDetailPanel` (que tenía tabs) fue retirado en Fase C.
- **Canonical branch como fuente de verdad en Sbx/BE**: bloque destacado `border-primary-200 bg-primary-50/40` con SHA + commit subject + dirty. Worktrees non-canonical debajo como cards.
- **Cross-jump Sbx/BE ↔ Prod/BE** vive en el action strip del header del detail panel. Preserva `slug` (mismo namespace `service_slug`).
- **Extract `beStatusColors.ts`** para `DEPLOY_STATUS_COLOR` + `mountLeaseColor`. Regla OCP — dos consumidores justifican el extract, no duplicación local.
- **Query keys legacy preservadas** (`["getProdStatus"]`, `["getRegistryRepos"]`, `["getMountsBulk", …]`, `["listServiceBuilds"]`, `["getMountState", slug]`, etc.) — dedup automático con componentes reusados de Sandbox/. Rename total no aplicado, la interop está probada.
- **Redirects `/sandbox` y `/deployments`** activos en `App.tsx` indefinidamente.

## Charts hand-rolled (peculiaridad #7)

Todos SVG puro + tokens HeroUI, sin librerías (`recharts`, `d3`, `nivo` no están en `package.json`).

- `views/prod/charts/BeDeployStatusDonut.tsx` — donut de status de deploys (Prod/BE).
- `views/shared/charts/BeBuildFrequencyStrip.tsx` — dots proporcionales al tiempo entre builds, coloreados por status. Consumido en Prod/BE por rama y disponible para futuros consumidores.
- `views/sbx/charts/BeWorktreeTimelineStrip.tsx` — strip vertical con top N worktrees por recency del head commit. Applied → success, canonical → primary, resto → default.

## Contratos nuevos (#2146)

### `SbxFeDetailPanel.prodTagByRepo: Map<string, string>`

Map `image_repo → tag corriendo en prod`. Lo calcula `SbxFeView` cruzando `getProdStatus()` con las claves `image_repo` conocidas del FP seleccionado. Sin entry para un repo = no corre nada en prod (o `remote_reachable=false` en el response — defensivo con optional chaining). El `SbxFeDetailPanel` consume el map para:

1. Renderizar chip verde `<CheckCircle> corre en prod` por `ImageRow` cuya `image.tag` matchea el value del map.
2. Elegir un `primaryProdTag` (preferencia `<fp_slug>_web`) para armar la banda-warning del header cuando el tag prod ≠ tag sbx.

Query reusa la key `["getProdStatus"]` — dedup automático con `ProdFeView`. Nueva petición sólo si el user entra a Sbx/FE sin haber visitado Prod/FE antes.

### Wrappers de tokens de registry

Extraídos de `Profile/RegistryTokensSection` a `src/api/managementClient.ts` para ser reusables por `push-guide/RegistryTokensSection`:

- `postRegistryToken({ label? }) → RegistryTokenMintResponse` (plano una sola vez)
- `getRegistryTokens() → RegistryToken[]` (normaliza `{items}` / `{tokens}` / array)
- `deleteRegistryToken(id)` (idempotente)

Query key compartida: `["getRegistryTokens"]`. Invalida ambos consumers al mint/revoke.

## Peculiaridades del CLAUDE.md aplicadas

| # | Cómo se aplica |
|:-:|---|
| 1 | `ApiErrorMessage` inline en cada mutation/query — sin toasts. |
| 4 | Aliases `@core`/`@auth` vía `vite.config.ts` únicamente. |
| 5 | `inputText` local + commit en `SbxBeFilters` (Enter/blur/clear). |
| 6 | `setSp((prev) => …)` centralizado en `useInfraFilters.patchFilters` + en `SbxBeView.setSvcStack`. |
| 7 | 3 charts hand-rolled: `BeDeployStatusDonut`, `BeBuildFrequencyStrip`, `BeWorktreeTimelineStrip`. |
| 8 | `InfraEnvTabs` + `InfraStackSubTabs` = segmented control custom, no `<Tabs>` HeroUI. |
| 9 | Layout 1/5-4/5 = cabecera 2 columnas canónica en las 4 vistas. |
| 11 | `<thead>` sticky en TODAS las tablas de detail panels (helpers `<ThSticky>` locales). |

## Directivas integradas

- **#2081** — Prod/FE registry + promote → Fase 1 de #2114.
- **#2091** — BE deploy a prod → Fase 2 de #2114. Requiere grant explícito de `promote_prod` scoped a `service:<slug>`.

## Rutas legacy con redirect

- `/sandbox` → `/infraestructura?env=sandbox&stack=be` (replace)
- `/deployments` → `/infraestructura?env=prod&stack=fe` (replace)
