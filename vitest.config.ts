import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "apps/web/src"),
      "@world-gen/scene-schema": path.resolve(__dirname, "packages/scene-schema/src/index.ts"),
      "@world-gen/asset-registry": path.resolve(__dirname, "packages/asset-registry/src/index.ts"),
      "@world-gen/world-engine": path.resolve(__dirname, "packages/world-engine/src/index.ts"),
    },
  },
  test: {
    environment: "node",
    include: ["**/*.test.ts"],
  },
});
