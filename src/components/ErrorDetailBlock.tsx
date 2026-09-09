import { Button } from "@heroui/button";
import { Check, ChevronDown, ChevronRight, Copy } from "lucide-react";
import { useState } from "react";

export interface ErrorDetailBlockProps {
  /** Texto crudo del error. Puede ser multilínea (tracebacks, salida de
   *  `docker compose`) — se preserva tal cual. */
  text: string;
  /** `xs` para celdas de tabla, `sm` para drawers y modales. */
  size?: "xs" | "sm";
}

/** A partir de acá el texto no entra en las 3 líneas del colapsado, así que
 *  vale la pena ofrecer el toggle. Cualquier salto de línea también lo activa:
 *  un traceback de 2 líneas cortas igual se lee mucho mejor completo. */
function isLong(text: string): boolean {
  return text.length > 160 || text.includes("\n");
}

/** Bloque de error **legible y completo**. Reemplaza al `truncate` que se
 *  comía la mitad del mensaje.
 *
 *  El problema que resuelve: los errores del pipeline BE son largos y
 *  estructurados (`RuntimeError("checkout <sha>…`, la salida de `docker
 *  compose build`), y truncarlos con `…` a una línea dejaba fuera justo la
 *  parte accionable — el user tenía que ir a los logs para leer algo que el
 *  panel ya tenía en memoria.
 *
 *  Reglas:
 *  - `whitespace-pre-wrap` — los saltos de línea del backend son información
 *    (una línea por paso del build), colapsarlos vuelve el texto ilegible.
 *  - `break-words` — un SHA de 40 chars o un path largo no puede desbordar la
 *    celda y disparar scroll horizontal (la matriz es `overflow-x-hidden`).
 *  - Colapsado a 3 líneas con toggle: la fila de la tabla no puede crecer sin
 *    control, pero el texto completo está a un click y **nunca** se pierde.
 *  - Copiar: pegar el error en un ticket es lo primero que se hace con él. */
export function ErrorDetailBlock({ text, size = "xs" }: ErrorDetailBlockProps) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const trimmed = text.trim();
  if (!trimmed) return null;

  const long = isLong(trimmed);
  const textSize = size === "sm" ? "text-xs" : "text-[10px]";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(trimmed);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Sin clipboard el texto igual está visible y seleccionable.
    }
  };

  return (
    <div className="min-w-0 rounded border border-danger-200 bg-danger-50/60 px-1.5 py-1 space-y-0.5">
      <div className="flex items-start gap-1 min-w-0">
        {long && (
          <button
            type="button"
            className="flex-shrink-0 mt-px text-danger-700 hover:text-danger"
            aria-expanded={expanded}
            aria-label={expanded ? "Colapsar el error" : "Ver el error completo"}
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          </button>
        )}
        <div className="min-w-0 flex-1">
          <pre
            className={[
              textSize,
              "font-mono text-danger-700 whitespace-pre-wrap break-words",
              expanded ? "max-h-64 overflow-y-auto" : "line-clamp-3",
            ].join(" ")}
          >
            {trimmed}
          </pre>
          {long && !expanded && (
            <button
              type="button"
              className={`${textSize} text-danger underline underline-offset-2`}
              onClick={() => setExpanded(true)}
            >
              Ver completo
            </button>
          )}
        </div>
        <Button
          size="sm"
          isIconOnly
          variant="light"
          className="flex-shrink-0 min-w-5 w-5 h-5"
          aria-label="Copiar el error"
          onPress={copy}
        >
          {copied ? (
            <Check size={11} className="text-success" />
          ) : (
            <Copy size={11} className="text-danger-600" />
          )}
        </Button>
      </div>
    </div>
  );
}
