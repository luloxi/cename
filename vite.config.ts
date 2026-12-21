import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
const stamp = "/*! cename */";
const rehash: Plugin = {
  name: "cename-rehash",
  enforce: "post",
  generateBundle(_, bundle) {
    for (const f of Object.values(bundle)) {
      if (f.type === "chunk") f.code = stamp + "\n" + f.code;
      else if (f.fileName.endsWith(".html") && typeof f.source === "string") f.source = f.source.replace("<head>", "<head><!--cename-->");
    }
  },
};
export default defineConfig({ plugins: [react(), rehash], build: { outDir: "dist", chunkSizeWarningLimit: 2000 } });
