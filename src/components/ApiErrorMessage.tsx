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
      <Chip size="sm" color="danger" variant="flat">
        {apiErr.message}
      </Chip>
    );
  }
  return (
    <div className="bg-danger-50 border border-danger-200 rounded-md p-3 space-y-1">
      <p className="text-sm text-danger font-medium">{apiErr.message}</p>
      {apiErr.hint && (
        <p className="text-xs text-default-600">{apiErr.hint}</p>
      )}
    </div>
  );
}
