import { defineConfig } from "drizzle-kit";
import { existsSync } from "fs";
import { resolve } from "path";

// Support loading from pos/.env.local or .env.local regardless of where command is executed
const envPaths = [
  resolve(__dirname, ".env.local"),
  resolve(process.cwd(), ".env.local"),
  resolve(__dirname, ".env"),
  resolve(process.cwd(), ".env"),
];

for (const p of envPaths) {
  if (existsSync(p)) {
    try {
      process.loadEnvFile(p);
      break;
    } catch {
      // Continue trying next path
    }
  }
}

export default defineConfig({
  schema: "./db/schema/index.ts",
  out: "./db/migrations",
  dialect: "postgresql",
  schemaFilter: ["public"],
  dbCredentials: {
    url:
      process.env.DATABASE_URL ||
      "postgresql://postgres:postgres@localhost:5432/distribution_pos_saas",
  },
  verbose: true,
  strict: true,
});
