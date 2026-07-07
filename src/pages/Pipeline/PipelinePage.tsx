import { Navigate, useLocation } from "react-router-dom";

/** `/pipeline` fue absorbido dentro de `/sandbox?view=pipeline` (plan #1765).
 *  Este componente hace redirect permanente preservando cualquier querystring
 *  que el usuario haya bookmarkeado (ej. `?tab=activity`), sumándole
 *  `view=pipeline` para que SandboxPage renderice el modo correcto. */
export function PipelinePage() {
  const loc = useLocation();
  const search = new URLSearchParams(loc.search);
  search.set("view", "pipeline");
  return <Navigate to={`/sandbox?${search.toString()}`} replace />;
}
