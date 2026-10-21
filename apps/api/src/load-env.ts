/* Imported first by every entry point: load apps/api/.env for local runs (Docker passes real env vars). */
try {
  process.loadEnvFile(".env");
} catch {
  // no .env file: environment comes from the container
}
