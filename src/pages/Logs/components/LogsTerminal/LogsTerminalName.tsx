import { Input } from "@heroui/input";
import { useEffect, useRef, useState } from "react";

export interface LogsTerminalNameProps {
  /** Nombre efectivo (custom o default por posición). Se muestra tal cual. */
  name: string;
  /** Commit del nombre nuevo. Vacío ⇒ el consumidor debería revertir al
   *  default; la lógica vive en `paneState.renamePane`, no acá. */
  onRename: (next: string) => void;
  /** Foco visual del terminal. Cambia el color del texto, no la caja. */
  isActive?: boolean;
}

/** Nombre del terminal en modo display / edit. Doble-click abre el input;
 *  Enter commit, Escape cancela, blur commit. No se rendea con `contentEditable`
 *  porque perdemos control del cursor y del IME; un `<Input>` con `autoFocus`
 *  y select-on-mount es lo mismo con menos trampas. */
export function LogsTerminalName({
  name, onRename, isActive = false,
}: LogsTerminalNameProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Semilla del draft cada vez que arranca el modo edit: si el nombre cambió
  // por afuera (rename desde otra pestaña con la misma URL) el input no
  // arrancaría con el valor visible.
  useEffect(() => {
    if (editing) {
      setDraft(name);
      // `autoFocus` no selecciona el texto — lo hacemos a mano para que
      // renombrar sea reemplazar (patrón nativo de "F2" en explorer / VSCode).
      queueMicrotask(() => inputRef.current?.select());
    }
  }, [editing, name]);

  const commit = () => {
    onRename(draft);
    setEditing(false);
  };

  const cancel = () => {
    setDraft(name);
    setEditing(false);
  };

  if (editing) {
    return (
      <Input
        ref={inputRef}
        size="sm"
        variant="bordered"
        autoFocus
        aria-label="Nombre del terminal"
        value={draft}
        onValueChange={setDraft}
        onKeyDown={(e) => {
          // El chord `Esc Esc` de la página no debe cerrar el terminal
          // mientras se está editando: `stopPropagation` corta la burbuja.
          if (e.key === "Enter") {
            e.preventDefault();
            e.stopPropagation();
            commit();
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            cancel();
          }
        }}
        onBlur={commit}
        classNames={{
          base: "min-w-0 max-w-[200px]",
          inputWrapper: "h-5 min-h-5 px-1.5",
          input: "text-xs",
        }}
      />
    );
  }

  return (
    <span
      role="button"
      tabIndex={0}
      onDoubleClick={(e) => {
        // La barra de ventana usa doble-click para toggle del zoom; sin
        // stopPropagation, renombrar gatillaría zoom por accidente.
        e.stopPropagation();
        setEditing(true);
      }}
      onKeyDown={(e) => {
        // Sólo `F2` — Enter en la barra abriría el edit por cualquier click.
        if (e.key === "F2") {
          e.preventDefault();
          setEditing(true);
        }
      }}
      title={`${name} · doble-click para renombrar`}
      className={`truncate min-w-0 max-w-[200px] cursor-text rounded px-1 select-none outline-none focus-visible:ring-2 focus-visible:ring-primary ${
        isActive ? "text-primary" : "text-default-700"
      }`}
    >
      {name}
    </span>
  );
}
