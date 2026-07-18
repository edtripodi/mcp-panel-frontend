import { heroui } from "@heroui/theme";
import light from "./src/themes/light.json" with { type: "json" };
import dark from "./src/themes/dark.json" with { type: "json" };
import draculaLight from "./src/themes/dracula-light.json" with { type: "json" };
import draculaDark from "./src/themes/dracula-dark.json" with { type: "json" };
import polaroidLight from "./src/themes/polaroid-light.json" with { type: "json" };
import polaroidDark from "./src/themes/polaroid-dark.json" with { type: "json" };
import solarizedLight from "./src/themes/solarized-light.json" with { type: "json" };
import solarizedDark from "./src/themes/solarized-dark.json" with { type: "json" };
import monokaiLight from "./src/themes/monokai-light.json" with { type: "json" };
import monokaiDark from "./src/themes/monokai-dark.json" with { type: "json" };
import onedarkLight from "./src/themes/onedark-light.json" with { type: "json" };
import onedarkDark from "./src/themes/onedark-dark.json" with { type: "json" };
import narutoLight from "./src/themes/naruto-light.json" with { type: "json" };
import narutoDark from "./src/themes/naruto-dark.json" with { type: "json" };
import customLight from "./src/themes/custom-light.json" with { type: "json" };
import customDark from "./src/themes/custom-dark.json" with { type: "json" };

// Paletas editables en src/themes/*.json. Cada archivo define `extend`
// (base de HeroUI a heredar) y `colors` (overrides). Editá el JSON y
// reiniciá Vite — no hay build step para los tokens.
//
// El tema "custom-*" es sepia-fallback: en runtime `customPalette.ts`
// pisa las `--heroui-*` sobre el <html> según el color base que elija
// el user desde el selector.
export default heroui({
  themes: {
    light,
    dark,
    "dracula-light": draculaLight,
    "dracula-dark": draculaDark,
    "polaroid-light": polaroidLight,
    "polaroid-dark": polaroidDark,
    "solarized-light": solarizedLight,
    "solarized-dark": solarizedDark,
    "monokai-light": monokaiLight,
    "monokai-dark": monokaiDark,
    "onedark-light": onedarkLight,
    "onedark-dark": onedarkDark,
    "naruto-light": narutoLight,
    "naruto-dark": narutoDark,
    "custom-light": customLight,
    "custom-dark": customDark,
  },
});
