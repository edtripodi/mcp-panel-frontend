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
ReactDOM.createRoot(document.getElementById("root")!).render(<App />);
