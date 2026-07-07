/** Toggle superior de /sandbox: alterna entre la vista gráfica de services y
 *  la vista de bandejas del pipeline del auto-fixer (triage / design /
 *  feature / actividad). Se serializa en URL como `?view=`. */
export type SandboxViewMode = "services" | "pipeline";

export const DEFAULT_SANDBOX_VIEW: SandboxViewMode = "services";

export function parseSandboxView(raw: string | null): SandboxViewMode {
  return raw === "pipeline" ? "pipeline" : "services";
}
