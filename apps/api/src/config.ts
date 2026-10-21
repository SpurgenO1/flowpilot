/* Environment, read once. Secrets only come from .env files (never committed). */

const env = (key: string, fallback?: string) => {
  const v = process.env[key] ?? fallback;
  if (v === undefined) throw new Error(`Missing environment variable ${key}`);
  return v;
};

export const config = {
  port: Number(env("PORT", "4000")),
  production: process.env.NODE_ENV === "production",
  databaseUrl: env("DATABASE_URL"),
  redisUrl: env("REDIS_URL", "redis://localhost:6379"),
  jwtSecret: env("JWT_SECRET", "dev-access-secret-change-me"),
  jwtRefreshSecret: env("JWT_REFRESH_SECRET", "dev-refresh-secret-change-me"),
  webOrigin: env("WEB_ORIGIN", "http://localhost:3000"),
  s3: {
    endpoint: env("S3_ENDPOINT", "http://localhost:9000"),
    /** what the browser uses for signed links (behind nginx in Docker) */
    publicEndpoint: env("S3_PUBLIC_ENDPOINT", process.env.S3_ENDPOINT ?? "http://localhost:9000"),
    region: env("S3_REGION", "us-east-1"),
    accessKey: env("S3_ACCESS_KEY", "flowpilot"),
    secretKey: env("S3_SECRET_KEY", "flowpilot-secret"),
    bucket: env("S3_BUCKET", "flowpilot-documents"),
  },
  smtp: {
    host: env("SMTP_HOST", "localhost"),
    port: Number(env("SMTP_PORT", "1025")),
    from: env("MAIL_FROM", "FlowPilot <no-reply@flowpilot.local>"),
  },
  aiServiceUrl: env("AI_SERVICE_URL", "http://localhost:8000"),
  demoPassword: env("DEMO_PASSWORD", "FlowPilot@2026"),
  /** one-click demo links, "rebuild demo data", simulated DB edit — never on in a real deployment */
  demoTools: process.env.DEMO_TOOLS === "on",
  seedIfEmpty: process.env.SEED_IF_EMPTY === "on",
};
