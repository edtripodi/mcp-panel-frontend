import { Chip } from "@heroui/chip";
import { extractApiError } from "../api/extractApiError";

export interface ApiErrorMessageProps {
  error: unknown;
  /** Tamaño visual: `inline` muestra un chip compacto; `block` muestra un
   *  bloque con mensaje principal + hint debajo. Default: `block`. */
  variant?: "inline" | "block";
}

/** Muestra un mensaje de error parseado a partir de un AxiosError, Error
 *  o payload arbitrario. Para errores estructurados del MCP
 *  (`scope_not_accessible`, etc.) decora con un hint accionable. */
export function ApiErrorMessage({
  error, variant = "block",
}: ApiErrorMessageProps) {
  const apiErr = extractApiError(error);
  if (variant === "inline") {
    return (
      <Chip size="sm" color="danger" variant="flat" title={apiErr.message}>
        {apiErr.message}
      </Chip>
    );
  }
  return (
    <div className="bg-danger-50 border border-danger-200 rounded-md p-3 space-y-1 min-w-0">
      {/* `whitespace-pre-wrap` + `break-words` + tope de alto con scroll: los
          mensajes del BE traen tracebacks multilínea y SHAs de 40 chars. Sin
          esto los saltos de línea se colapsaban (traceback ilegible en un
          párrafo) y un token largo desbordaba el contenedor. El tope evita que
          un error de 200 líneas empuje el layout. */}
      <p className="text-sm text-danger font-medium whitespace-pre-wrap break-words max-h-64 overflow-y-auto">
        {apiErr.message}
      </p>
      {apiErr.hint && (
        <p className="text-xs text-default-600 whitespace-pre-wrap break-words">
          {apiErr.hint}
        </p>
      )}
    </div>
  );
}
