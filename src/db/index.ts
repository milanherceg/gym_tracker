import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

const globalForDb = globalThis as unknown as {
  connectionString?: string;
  postgresClient?: ReturnType<typeof postgres>;
  drizzleDb?: PostgresJsDatabase<typeof schema>;
};

function getDb(): PostgresJsDatabase<typeof schema> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL environment variable is not set.');
  }

  if (globalForDb.drizzleDb && globalForDb.connectionString === connectionString) {
    return globalForDb.drizzleDb;
  }

  // Disable prepared statements for compatibility with Supabase Transaction Pooler (PgBouncer)
  const client = postgres(connectionString, {
    prepare: false,
  });

  const instance = drizzle(client, { schema });

  if (process.env.NODE_ENV !== 'production') {
    globalForDb.connectionString = connectionString;
    globalForDb.postgresClient = client;
    globalForDb.drizzleDb = instance;
  }

  return instance;
}

export const db = new Proxy({} as PostgresJsDatabase<typeof schema>, {
  get(_target, prop, receiver) {
    const instance = getDb();
    const value = Reflect.get(instance, prop, receiver);
    return typeof value === 'function' ? value.bind(instance) : value;
  },
});

export * from './schema';
