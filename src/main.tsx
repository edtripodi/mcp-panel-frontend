import ReactDOM from "react-dom/client";
import { App } from "./App";
import "./styles.css";

// Sin React.StrictMode a propósito. El `LoginProvider` del submódulo
// `@auth/context/LoginProvider` limpia los params SSO (`?ticket_id=&temp_code=`)
// con `history.replaceState` ANTES de que termine el canje async. En dev con
// StrictMode, el useEffect corre 2× y el segundo run ya no ve los params →
// dispatchea `SET_UNAUTHENTICATED` y `RequireAuth` redirige al login →
// loop infinito con pantalla en blanco. Los otros FEs del ecosistema Boxito
// tampoco usan StrictMode por la misma razón. Si el submódulo publica una
// versión StrictMode-safe, se puede reactivar.

// Tras un deploy, el index.html cacheado en el browser apunta a chunks con hash
// viejo que el server ya borró. El SPA fallback devuelve index.html con MIME
// "text/html" y el lazy import falla. Vite emite `vite:preloadError` ANTES del
// reject — interceptamos y forzamos reload una vez para que el navegador traiga
// el index.html nuevo con los hashes actuales. Guardia anti-loop por
// sessionStorage: si el deploy quedó mal o el chunk nuevo también falla, no
// recargamos infinitas veces — dejamos que el error burbujee.
const CHUNK_RELOAD_KEY = "chunk-reload-ts";
const CHUNK_RELOAD_WINDOW_MS = 30_000;

window.addEventListener("vite:preloadError", (event) => {
  event.preventDefault();
  try {
    const last = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY)) || 0;
    if (last && Date.now() - last < CHUNK_RELOAD_WINDOW_MS) {
      console.warn("[chunk-error] reload skipped (anti-loop guard active)");
      return;
    }
    sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
  } catch {
    // sessionStorage no disponible (modo privado, iframe sandboxed). Recargamos igual.
  }
  console.warn("[chunk-error] forcing reload to fetch fresh chunks");
  window.location.reload();
});

ReactDOM.createRoot(document.getElementById("root")!).render(<App />);
