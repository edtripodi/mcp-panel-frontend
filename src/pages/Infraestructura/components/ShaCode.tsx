import { Check, X } from "lucide-react";
import { useState } from "react";
import { AppTooltip } from "../../../components/ChartTooltipCard";

/** `navigator.clipboard` con fallback a `execCommand("copy")`.
 *
 *  El async API falla en contextos donde el permiso `clipboard-write` no está
 *  concedido o el documento no tiene foco (pasa con la pestaña en background y
 *  con automatización). El fallback del textarea no depende del permiso, sólo
 *  del gesto del usuario — que acá siempre existe, porque esto se dispara
 *  desde un click. */
async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // sigue al fallback
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

/** Dónde está corriendo el commit. Define el resalte del SHA — el canon de
 *  color del panel: Sandbox = `secondary`, Producción = `success`. */
export type ShaEnvEmphasis = "none" | "sbx" | "prod" | "both";

export interface ShaCodeProps {
  /** SHA completo (40) o corto (7). Se muestra corto y se copia **completo**
   *  cuando lo hay: pegarlo en un `git checkout` tiene que funcionar. */
  sha: string;
  emphasis?: ShaEnvEmphasis;
  /** Tamaño del texto. `sm` para la col 1, `xs` para metadata de banners. */
  size?: "sm" | "xs";
  className?: string;
}

/** SHA de git clickeable: copia al portapapeles y se resalta según dónde está
 *  corriendo ese commit.
 *
 *  Es un `<button>` y no un `<code>` con `onClick` para que llegue por teclado
 *  y se anuncie como acción. El feedback es local (check + verde 1.5s), sin
 *  toasts — peculiaridad #1 del proyecto.
 *
 *  El resalte responde al pedido de "que se vea cuál corre en los dos lados":
 *  `both` combina el fondo de Producción con el anillo de Sandbox, así que es
 *  el único estado con dos señales de color y no se confunde con los otros. */
export function ShaCode({
  sha,
  emphasis = "none",
  size = "sm",
  className = "",
}: ShaCodeProps) {
  const [state, setState] = useState<"idle" | "copied" | "error">("idle");
  const short = sha.slice(0, 7);
  const copied = state === "copied";

  const copy = async () => {
    const ok = await copyToClipboard(sha);
    setState(ok ? "copied" : "error");
    setTimeout(() => setState("idle"), ok ? 1500 : 2500);
  };

  return (
    <AppTooltip
      variant="dense"
      title={sha}
      footer={
        state === "copied"
          ? "Copiado"
          : state === "error"
            ? "No se pudo copiar — el SHA completo está en este tooltip"
            : emphasisHint(emphasis)
      }
      placement="top"
    >
      <button
        type="button"
        onClick={copy}
        aria-label={`Copiar SHA ${short}`}
        className={[
          "inline-flex items-center gap-1 rounded px-1 font-mono transition-colors",
          size === "sm" ? "text-sm font-medium" : "text-[11px]",
          emphasisClass(emphasis),
          className,
        ]
          .filter(Boolean)
          .join(" ")}
      >
        {short}
        {copied && (
          <Check size={11} className="text-success" aria-hidden="true" />
        )}
        {state === "error" && (
          <X size={11} className="text-danger" aria-hidden="true" />
        )}
      </button>
    </AppTooltip>
  );
}

function emphasisClass(emphasis: ShaEnvEmphasis): string {
  switch (emphasis) {
    case "both":
      return "bg-success-100 text-success-800 ring-2 ring-secondary font-semibold hover:bg-success-200";
    case "prod":
      return "bg-success-100 text-success-800 font-semibold hover:bg-success-200";
    case "sbx":
      return "bg-secondary-100 text-secondary-800 font-semibold hover:bg-secondary-200";
    default:
      return "text-foreground hover:bg-default-100";
  }
}

function emphasisHint(emphasis: ShaEnvEmphasis): string {
  switch (emphasis) {
    case "both":
      return "Corre en Sandbox y en Producción · click para copiar";
    case "prod":
      return "Corre en Producción · click para copiar";
    case "sbx":
      return "Corre en el Sandbox · click para copiar";
    default:
      return "Click para copiar";
  }
}

/** Helper compartido: traduce los dos flags de una fila al `emphasis`. */
export function shaEmphasisOf(
  isRunningInSbx: boolean,
  isRunningInProd: boolean,
): ShaEnvEmphasis {
  if (isRunningInSbx && isRunningInProd) return "both";
  if (isRunningInProd) return "prod";
  if (isRunningInSbx) return "sbx";
  return "none";
}
