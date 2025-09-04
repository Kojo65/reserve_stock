import { Pool, neonConfig } from '@neondatabase/serverless';
import { drizzle, type DrizzleConfig, type NeonDatabase } from 'drizzle-orm/neon-serverless';
import ws from "ws";
import * as schema from "@shared/schema";

let db: NeonDatabase<typeof schema>, pool: Pool;

if (process.env.USE_MOCK_DB !== "true") {
  neonConfig.webSocketConstructor = ws;

  if (!process.env.DATABASE_URL) {
    throw new Error(
      "DATABASE_URL must be set. Did you forget to provision a database?",
    );
  }

  const drizzleConfig: DrizzleConfig<typeof schema> = { schema };

  // Enable detailed query logging in development for easier debugging
  if (process.env.NODE_ENV === 'development') {
    console.log('[DB] Enabling detailed query logging for development.');
    drizzleConfig.logger = true;
  }

  pool = new Pool({ connectionString: process.env.DATABASE_URL });
  db = drizzle(pool, drizzleConfig);
}

export { db, pool };