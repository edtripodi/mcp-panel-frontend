import { Button } from "@heroui/button";
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from "@heroui/modal";
import { useEffect, useRef, useState } from "react";
import {
  LOGS_SHORTCUTS,
  defaultShortcuts,
  eventToBinding,
  parseBinding,
  type LogsShortcutId,
  type LogsShortcutMap,
} from "../utils/shortcuts";

export interface LogsShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
  value: LogsShortcutMap;
  onChange: (next: LogsShortcutMap) => void;
}

/** Editor de los atajos de teclado del logs workspace. Muestra cada acción
 *  con su binding actual (o "sin atajo") y una casilla para capturar la
 *  nueva combinación.
 *
 *  **La captura escucha keydown crudos** — no un input de texto: pedir que
 *  se escriba "Ctrl+Shift+C" a mano invita a typos y a bindings que después
 *  no matchean con lo que el browser reporta. Con captura directa, lo que se
 *  guarda es EXACTAMENTE lo que el matcher va a comparar en runtime.
 *
 *  Los conflictos (misma combinación asignada a dos acciones) se marcan
 *  visualmente pero no se bloquean: es el usuario el que decide si tiene
 *  sentido. */
export function LogsShortcutsModal({
  isOpen,
  onClose,
  value,
  onChange,
}: LogsShortcutsModalProps) {
  const [draft, setDraft] = useState<LogsShortcutMap>(value);
  /** Qué acción está capturando input. `null` = ninguna. Con chords, se
   *  arma la primera tecla y el segundo `keydown` completa el binding. */
  const [capturing, setCapturing] = useState<LogsShortcutId | null>(null);
  const chordFirst = useRef<string | null>(null);

  // Cada vez que se abre el modal, resetear el draft contra los valores
  // recibidos: si el usuario canceló la sesión anterior, no debe reaparecer
  // su intento.
  useEffect(() => {
    if (isOpen) {
      setDraft(value);
      setCapturing(null);
      chordFirst.current = null;
    }
  }, [isOpen, value]);

  const startCapture = (id: LogsShortcutId) => {
    setCapturing(id);
    chordFirst.current = null;
  };

  const finishCapture = (id: LogsShortcutId, binding: string) => {
    setDraft((prev) => ({ ...prev, [id]: binding }));
    setCapturing(null);
    chordFirst.current = null;
  };

  const clearBinding = (id: LogsShortcutId) => {
    setDraft((prev) => ({ ...prev, [id]: "" }));
    setCapturing(null);
    chordFirst.current = null;
  };

  // El listener global vive mientras hay una acción capturando. En modal
  // abierto sin capturing activo, el Escape cierra el modal (comportamiento
  // default de HeroUI); con capturing activo, Escape cancela la captura sin
  // cerrar.
  useEffect(() => {
    if (capturing === null) return;
    const onKey = (e: KeyboardEvent) => {
      // Cancelar captura sin pisar el binding actual.
      if (e.key === "Escape" && chordFirst.current === null) {
        e.preventDefault();
        e.stopPropagation();
        setCapturing(null);
        return;
      }
      const part = eventToBinding(e);
      if (!part) return; // Modifier solo — esperar la tecla completa.
      e.preventDefault();
      e.stopPropagation();
      if (chordFirst.current === null) {
        // Primera tecla del chord. Se dispara el bind SI el usuario no
        // arma un chord dentro de 700ms; sino se completa a dos pasos.
        chordFirst.current = part;
        const first = part;
        window.setTimeout(() => {
          // Si sigue armado con la misma primera tecla, tratarla como
          // binding de una sola tecla.
          if (chordFirst.current === first && capturing !== null) {
            finishCapture(capturing, first);
          }
        }, 700);
        return;
      }
      // Segunda tecla dentro de la ventana → chord de dos.
      const chord = `${chordFirst.current} ${part}`;
      finishCapture(capturing, chord);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [capturing]);

  const handleAccept = () => {
    onChange(draft);
    onClose();
  };

  const handleReset = () => setDraft(defaultShortcuts());

  // Detectar conflictos: mismo binding asignado a >1 acciones.
  const conflicts = new Map<string, number>();
  for (const id of Object.keys(draft) as LogsShortcutId[]) {
    const b = draft[id];
    if (!b) continue;
    conflicts.set(b, (conflicts.get(b) ?? 0) + 1);
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="2xl" scrollBehavior="inside">
      <ModalContent className="max-h-[80vh] flex flex-col overflow-hidden">
        <ModalHeader className="flex-shrink-0 px-4 pt-4 pb-2 flex flex-col gap-1">
          <span className="text-base font-bold">Atajos de teclado</span>
          <span className="text-xs text-default-500 font-normal">
            Click en un binding para reasignarlo. Se acepta una tecla
            (opcional con modificadores) o un chord de dos (ej. `Escape
            Escape`). Vaciar un atajo deja la acción sin binding.
          </span>
        </ModalHeader>
        <ModalBody className="overflow-y-auto pt-2 pb-4">
          <div className="flex flex-col divide-y divide-divider">
            {LOGS_SHORTCUTS.map((s) => {
              const binding = draft[s.id];
              const isCapturing = capturing === s.id;
              const isDupe = binding !== "" && (conflicts.get(binding) ?? 0) > 1;
              return (
                <div
                  key={s.id}
                  className="flex items-center gap-3 py-2 min-w-0"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-foreground truncate">
                      {s.label}
                    </p>
                    <p className="text-[10px] uppercase tracking-wide text-default-400">
                      {s.scope === "workspace" ? "Global" : "En el terminal con foco"}
                      {isDupe && (
                        <span className="ml-2 text-warning">
                          · repetido con otra acción
                        </span>
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => (isCapturing ? setCapturing(null) : startCapture(s.id))}
                    className={`shrink-0 min-w-[180px] px-2 py-1 rounded border font-mono text-xs text-left ${
                      isCapturing
                        ? "border-primary bg-primary-50 text-primary animate-pulse"
                        : binding
                          ? "border-divider bg-content2 hover:bg-default-100"
                          : "border-dashed border-default-300 text-default-400 hover:bg-default-100"
                    }`}
                  >
                    {isCapturing
                      ? chordFirst.current
                        ? `${chordFirst.current} + …`
                        : "Presioná una tecla…"
                      : binding || "sin atajo"}
                  </button>
                  <Button
                    size="sm"
                    variant="light"
                    onPress={() => clearBinding(s.id)}
                    isDisabled={!binding}
                  >
                    Limpiar
                  </Button>
                </div>
              );
            })}
          </div>
        </ModalBody>
        <ModalFooter className="flex-shrink-0 px-4 py-3 flex items-center gap-2">
          <Button size="sm" variant="light" onPress={handleReset}>
            Restaurar defaults
          </Button>
          <span className="flex-1" />
          <Button size="sm" variant="light" onPress={onClose}>
            Cancelar
          </Button>
          <Button size="sm" color="primary" onPress={handleAccept}>
            Guardar
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
