import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// El panel se sirve desde nginx en https://mcp-admin.indetec.com.ar/
// (root). Si en algún futuro lo movemos a un sub-path tipo /admin-panel/,
// cambiar `base` acá y rebuildear.
export default defineConfig({
  plugins: [react()],
  base: "/",
  server: {
    port: 5173,
    host: true,
  },
  build: {
    outDir: "dist",
    sourcemap: false,
  },
});
