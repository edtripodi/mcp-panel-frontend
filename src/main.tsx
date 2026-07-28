import ReactDOM from "react-dom/client";
import { App } from "./App";
import "./styles.css";

// Sin React.StrictMode. Originalmente era por el bootstrap SSO del submódulo
// de auth (el double-run del useEffect rompía el canje del ticket). Ese
// submódulo ya no está: el `LoginProvider` local es idempotente y toleraría
// StrictMode sin problemas. Se mantiene apagado para no cambiar el
// comportamiento de montaje de las vistas (varias asumen un solo mount en
// dev, sobre todo las que abren WebSocket o miden layout).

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
