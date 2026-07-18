import { heroui } from "@heroui/theme";
import light from "./src/themes/light.json" with { type: "json" };
import dark from "./src/themes/dark.json" with { type: "json" };

// Paletas editables en src/themes/*.json. Cada archivo define `extend`
// (base de HeroUI a heredar) y `colors` (overrides). Editá el JSON y
// reiniciá Vite — no hay build step para los tokens.
export default heroui({
  themes: {
    light,
    dark,
  },
});
