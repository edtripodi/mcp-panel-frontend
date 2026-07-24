# LogsTerminal — submódulo

## Identificación

- **Path**: `src/pages/Logs/components/LogsTerminal/`
- **Consumidores**: `LogsWorkspace` (uno por entry de `TerminalIdentity[]`, con `key={id}`); embebido en `/logs` y en `/infraestructura` vía el mismo `LogsWorkspace`.
- **Última revisión**: 2026-07-24 · plan MCP **#2253** (identidad estable + chrome de ventana propio + minimizar como estado propio).

## Propósito

UN terminal de la consola, autónomo y agnóstico al contenedor. Combina backfill histórico propio (`GET /api/management/logs`) con una vista derivada del ring buffer del vivo que le pasa `LogsWorkspace`. Cada instancia tiene su `useState<ConsoleState>` — el aislamiento entre terminales es por diseño, no por convención.

**Es la unidad de identidad de la consola** desde el #2253: cada terminal existe en la URL con un `TerminalId` estable (letra corta `a`, `b`, …), su nombre opcional editable, su flag `minimized`, y sus filtros. La posición visible se deriva del orden en `panes=…`; el nombre default (`Terminal N`) se recalcula en render con el índice actual, así reordenar renumera solo. Nombres custom se respetan.

## Árbol de archivos

```
components/LogsTerminal/
├── LogsTerminal.tsx              UN terminal (ex-LogsConsolePanel)
├── LogsTerminalWindowBar.tsx     chrome de 24px: [<id>] · nombre · drag · — □ ×
├── LogsTerminalName.tsx          nombre editable, F2/doble-click → input
├── LogsTerminalContextMenu.tsx   menú click-derecho: aplicar rango a otros terminales
└── _VIEW.md                      este archivo
```

## Menú contextual del rango

Click derecho sobre el feed —**cuando hay selección de líneas y hay otros
terminales**— abre un menú compacto con la lista de otros terminales
(por `[id]` estable + nombre) y una opción "Todos los otros terminales" al
pie. Al elegir, se copia el rango temporal actual del terminal fuente a los
destinos como preset `custom` con `since`/`until` **absolutos** (resueltos
contra el ancla del fuente): la intención del gesto es correlacionar el
mismo instante entre terminales, así que mandar el preset relativo daría
otra ventana. Sin selección o con un único terminal, el menú default del
navegador aparece como siempre.

El menú se portaliza al `body` y se posiciona con `fixed` en el cursor
(trampa K del `_VIEW.md` §5: un panel `absolute` queda recortado por el
`overflow-hidden` del `CardBody`).

## Chrome de ventana — `LogsTerminalWindowBar`

Layout de 24px de alto (`h-6`), tokens HeroUI (respeta `estructura-ui-ux` §4):

```
┌──────────────────────────────────────────────────────────────────────┐
│ [a] Prod errors     · · · drag zone · · ·                — □ ×      │
└──────────────────────────────────────────────────────────────────────┘
  ↑    ↑              ↑                                     ↑ ↑ ↑
  │    │              │                                     │ │ └── close (danger hover)
  │    │              │                                     │ └── maximize/restore toggle
  │    │              │                                     └── minimize toggle
  │    │              └── área draggable (cursor-grab, drag start emite el id)
  │    └── nombre editable (doble-click → input, F2 también)
  └── ID estable [<id>] (label puro, no clickable). Sobrevive al reorden.
```

| Estado | Fondo | Borde inferior |
|---|---|---|
| Inactive | `bg-default-100` | `border-divider` |
| Active (foco) | `bg-primary-50` | `border-primary` |

**El close queda deshabilitado si es único terminal** (tooltip explica). **Doble-click en el fondo de la barra** hace toggle del zoom (patrón nativo de titlebar); el nombre y los botones `stopPropagation` para no gatillar zoom por accidente.

**Drag payload = `id`** (no posición). El drop se resuelve en el outer container del terminal (que ya era drop-target desde el #2249) — la WindowBar sólo emite el `drag start`. Duplicar el drop en la barra dispararía `movePane` dos veces por bubbling.

## Nombre editable — `LogsTerminalName`

Modo display: `<span role=button>` con `title` = nombre completo, cursor-text. `truncate max-w-[200px]` para no derramar la barra con un nombre largo.

Modo edit (por doble-click o F2): `<Input autoFocus>` con select-on-mount (F2 nativo del explorer), Enter commit, Escape cancel, blur commit. **`stopPropagation` en Enter/Escape** para que el chord `Esc Esc` de la página no cierre el terminal mientras se edita. **`stopPropagation` en doble-click** para no gatillar el zoom toggle del contenedor.

Empty commit → `onRename("")`. La lógica de "vacío = default" vive en `paneState.renamePane`; el nombre efectivo se re-deriva en `LogsTerminal` con `effectiveName = name || defaultTerminalName(index)`.

## Estado — dónde vive qué

| Ubicación | Qué |
|---|---|
| URL (`paneState`) | `id`, `name` (si custom), `minimized`, `filters` completos |
| `LogsWorkspace` state | `activePane: TerminalId | null` (foco), ring buffer del vivo, `shortcuts` |
| `LogsTerminal.useState<ConsoleState>` | `detachedAt`, `pausedAt`, `wrap`, `hoveredSource`, `clearedAt`, `limit`, `anchorMs`, `selection` (rango de líneas) |
| `LogsTerminalName` local | `editing: bool`, `draft: string` |

**Al reordenar (`movePane`)**, `key={id}` en el `<LogsTerminal>` mantiene esta instancia viva y todo el `ConsoleState` sobrevive. Al **minimizar/restaurar** (`setMinimized`) igual: el componente sigue montado, sólo cambia lo que rendea (WindowBar sola vs WindowBar + filter bar + feed + status bar).

## Colapsado y minimizado — dos gestos, mismo render

`reducedToChrome = minimized || isCollapsed` — cuando cualquiera es true, sólo se rendea la WindowBar. Semánticas distintas:

- **`minimized`** — el usuario apretó el `—` de la WindowBar. Estado propio del terminal (URL: `min=<id>`), ortogonal al zoom.
- **`isCollapsed`** — otro terminal está zoomed y este cae a rail por ese motivo. Derivado en `LogsWorkspace` a partir de `view.zoom`.

**Mutuamente excluyentes en el mismo terminal**: `setMinimized(id, true)` saca del zoom si el minimizado era el zoomed; hacer zoom en un minimizado (`onToggleZoom`) primero lo restaura implícitamente en `paneState.setMinimized` — no, en realidad no, sólo el minimize-of-zoomed se cubre. Zoom-of-minimized es un edge irrelevante en la práctica (los botones de la WindowBar de un minimizado siguen activos, pero raramente alguien va a maximizar algo minimizado sin restaurarlo antes).

## Contrato de aislamiento

**Cada instancia de `LogsTerminal` tiene su propio `useState<ConsoleState>` y sus propios `useEffect`**, así por diseño no puede haber cross-talk. Un `patch({pausedAt: ...})` de un terminal no afecta al otro. Los `useRef` (`kbdState`, `chordArmedRef`, `boxRef`) también son por instancia.

Los shortcuts pane-scoped se resuelven **adentro** de cada `LogsTerminal` (con `paneCanReceive = isSingle || isActive`), no en un dispatcher central. El listener vive en `window` porque el foco DOM está en las filas del feed, no en el contenedor.

## Migración desde `LogsConsolePanel`

Este submódulo reemplaza al ex-`components/LogsConsolePanel.tsx`. El comportamiento del panel es idéntico; lo nuevo es:

- Props `id`, `name`, `onRename`, `minimized`, `onToggleMinimize`, `showWindowBar`.
- `onMove` cambia firma a `(from: TerminalId, to: TerminalId) => void` — el drop lee el ID del `dataTransfer` (no un número).
- Se removió el render `if (isCollapsed) return <button rail>` — ahora es la WindowBar la que hace el rail.
- Se removieron `isZoomed`/`onToggleZoom`/`onClose`/`closeShortcut` del contenido del menú Preferencias (ahora viven en la WindowBar).

`LogsFilterBar` conserva el `[N]` pero como label puro (el drag se mudó a la WindowBar).
