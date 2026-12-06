import { resolve } from 'node:path';
import { config } from 'dotenv';
import { database } from './data-source';

config({ path: resolve(process.cwd(), '.env') });
config({ path: resolve(process.cwd(), '../../.env'), override: false });

async function migrate(): Promise<void> {
  await database.initialize();
  const migrations = await database.runMigrations();
  console.info(`Migraciones aplicadas: ${migrations.length}.`);
  await database.destroy();
}

void migrate().catch(async (error: unknown) => {
  console.error('No se pudieron aplicar las migraciones.', error);
  if (database.isInitialized) await database.destroy();
  process.exitCode = 1;
});