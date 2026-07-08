// Helpers para convertir el `git_repo_url` bruto del catálogo (formato GitLab
// self-hosted, `https://git.indetec.com.ar/<user>/<project>.git`) en URLs
// navegables a commit y branch. Sirve tanto para PlanProgressTab como para
// PlanCommitsTab.
//
// FR #1591: el BE NO enriquece el ProgressEntry con `git_repo_ref`. En su
// lugar, el FE deriva el repo del `scope_type`+`scope_id` del plan padre:
// - `frontend_project` → `list_frontend_projects.repo_path`.
// - `service` → `get_service({slug}).provisioning.git_remote_url`.
// Cuando ninguno resuelve (scope `cross`/`global`, catálogo sin URL, o fix
// cross-repo), los chips quedan en texto plano sin link (backward compat,
// regla 14).

export interface GitRepoUrls {
  base: string;
  commitUrl: (sha: string) => string;
  branchUrl: (branch: string) => string;
}

/** Normaliza el URL crudo del catálogo (le saca `.git` y slashes finales)
 *  y devuelve los builders de commit/branch bajo la convención GitLab. Null
 *  cuando el input es null/vacío o queda vacío después de normalizar. */
export function buildGitRepoUrls(
  rawUrl: string | null | undefined,
): GitRepoUrls | null {
  if (!rawUrl) return null;
  const base = rawUrl.replace(/\.git$/i, "").replace(/\/+$/, "");
  if (!base) return null;
  return {
    base,
    commitUrl: (sha) => `${base}/-/commit/${sha}`,
    branchUrl: (branch) => `${base}/-/tree/${encodeURIComponent(branch)}`,
  };
}
