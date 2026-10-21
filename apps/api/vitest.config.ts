import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // unit tests never connect; config.ts only needs the variable to exist
    env: { DATABASE_URL: "postgresql://unit-tests@localhost/none" },
  },
});
