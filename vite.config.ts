import { defineConfig } from "vite";
import { resolve } from "path";
import dts from "vite-plugin-dts";

export default defineConfig({
  plugins: [
    dts({
      tsconfigPath: "./src/tsconfig.json",
      outDir: "dist/types",
      include: ["src/**/*.ts"],
      exclude: ["**/*.test.ts", "**/*.spec.ts"],
      rollupTypes: true,
      insertTypesEntry: true,
    }),
  ],
  build: {
    lib: {
      entry: resolve(__dirname, "src/main.ts"),
      name: "VibeAI",
      fileName: (format) => {
        if (format === "es") return "vibe-ai.es.js";
        if (format === "iife") return "vibe-ai.iife.min.js";
        if (format === "umd") return "vibe-ai.umd.min.js";
        return `vibe-ai.${format}.js`;
      },
      formats: ["es", "iife", "umd"],
    },
    rollupOptions: {
      output: {
        globals: {},
        compact: true,
        exports: "named",
        banner: `/*! VibeAI v${process.env.npm_package_version || "6.0.0"} - MIT License */`,
      },
    },
    sourcemap: true,
    emptyOutDir: true,
    outDir: "dist",
  },
  resolve: {
    alias: {
      "@": resolve(__dirname, "src"),
    },
  },
  server: {
    port: 5175,
  },
});
