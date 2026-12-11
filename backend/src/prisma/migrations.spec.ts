import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const prismaDirectory = join(__dirname, '../../prisma');
const migrationsDirectory = join(prismaDirectory, 'migrations');

function migrationIndexStatements() {
  const indexes = new Map<string, string>();
  const migrations = readdirSync(migrationsDirectory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  for (const migration of migrations) {
    const sql = readFileSync(join(migrationsDirectory, migration, 'migration.sql'), 'utf8');
    for (const statement of sql.replace(/--[^\r\n]*/g, '').split(';')) {
      const definition = statement.trim().replace(/\s+/g, ' ');
      const create = /^CREATE (?:UNIQUE )?INDEX (?:IF NOT EXISTS )?"([^"]+)"/i.exec(definition);
      if (create) indexes.set(create[1], definition);
      const drop = /^DROP INDEX (?:IF EXISTS )?"([^"]+)"/i.exec(definition);
      if (drop) indexes.delete(drop[1]);
    }
  }
  return indexes;
}

it('creates every schema-declared nonunique index in migration history', () => {
  const schema = readFileSync(join(prismaDirectory, 'schema.prisma'), 'utf8');
  const indexes = migrationIndexStatements();
  const missing: string[] = [];
  for (const [, table, model] of schema.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)) {
    for (const [, fields] of model.matchAll(/@@index\(\[([\w\s,]+)\]\)/g)) {
      const columns = fields.split(',').map((field) => field.trim());
      const name = [table, ...columns, 'idx'].join('_');
      if (!indexes.get(name)?.endsWith(`ON "${table}"(${columns.map((column) => `"${column}"`).join(', ')})`)) {
        missing.push(name);
      }
    }
  }
  expect(missing).toEqual([]);
});

it('reserves only one active sprint per project in migration SQL', () => {
  expect(migrationIndexStatements().get('Sprint_one_active_per_project_idx'))
    .toBe('CREATE UNIQUE INDEX "Sprint_one_active_per_project_idx" ON "Sprint"("projectId") WHERE "status" = \'active\'');
});
