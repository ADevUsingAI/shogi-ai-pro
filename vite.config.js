import { defineConfig } from "vite";
import { resolve } from "node:path";

const root = process.cwd();

export default defineConfig({
  base: "./",
  server: { host: "0.0.0.0" },
  preview: { host: "0.0.0.0" },
  build: {
    target: "es2022",
    sourcemap: false,
    manifest: true,
    rollupOptions: {
      input: {
        app: resolve(root, "index.html"),
        gpuCheck: resolve(root, "gpu-check.html")
      }
    }
  }
});
