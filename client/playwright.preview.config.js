import { defineConfig } from "@playwright/test";
import baseConfig from "./playwright.config.js";

const previewOrigin = "http://127.0.0.1:4174";
const previewDirectory = ".playwright-preview";

export default defineConfig({
  ...baseConfig,
  use: { ...baseConfig.use, baseURL: previewOrigin },
  outputDir: "./test-results-production",
  webServer: {
    command: `npm run build -- --outDir ${previewDirectory} && npm run preview -- --outDir ${previewDirectory} --host 127.0.0.1 --port 4174 --strictPort`,
    url: previewOrigin,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
