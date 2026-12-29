import { defineConfig, mergeConfig } from "vitest/config";
import rootConfig from "../../vitest.config";

// Reads the server and the relay from source, so the tests need no earlier build.
export default mergeConfig(
  rootConfig,
  defineConfig({
    resolve: { conditions: ["source"] },
    ssr: { resolve: { conditions: ["source"] } },
  }),
);
