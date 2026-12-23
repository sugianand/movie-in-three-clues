/* A Cloudflare D1-shaped database over a libSQL client (Turso), so the API routes written for D1
   (app/api/game, app/api/daily, app/api/leaderboard) run unchanged on Vercel.

   Only the surface those routes use is implemented: prepare(sql).bind(...).first()/all()/run()/raw(),
   batch(), and withSession() returning the same database. The client is injected (or created lazily),
   so this file never imports @libsql/client and stays testable with any libSQL-compatible client.

   Errors are re-thrown as "D1_ERROR (libSQL …): …" so the routes' existing infrastructure checks
   (/D1|SQLITE|database|binding/) classify them as "temporarily unavailable" exactly as on Cloudflare. */

export type LibsqlValue = null | string | number | bigint | boolean | ArrayBuffer | Uint8Array;
export type LibsqlStatement = {sql: string; args: LibsqlValue[]};
export type LibsqlResult = {columns: string[]; rows: ArrayLike<unknown>[]; rowsAffected: number; lastInsertRowid?: bigint | number};
export type LibsqlLike = {
 execute(stmt: LibsqlStatement): Promise<LibsqlResult>;
 batch?(stmts: LibsqlStatement[], mode?: 'write' | 'read' | 'deferred'): Promise<LibsqlResult[]>;
};
type ClientSource = LibsqlLike | (() => LibsqlLike | Promise<LibsqlLike>);
export type D1Options = {
 /** Awaited before every query, e.g. the once-per-cold-start schema bootstrap. */
 ready?: () => Promise<unknown>;
};

export type D1Meta = {changes: number; last_row_id: number; changed_db: boolean; duration: number; rows_read: number; rows_written: number};
export type D1Result<T> = {success: true; results: T[]; meta: D1Meta};
export type D1Statement = {
 bind(...values: unknown[]): D1Statement;
 first<T = Record<string, unknown>>(column?: string): Promise<T | null>;
 all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
 run<T = Record<string, unknown>>(): Promise<D1Result<T>>;
 raw<T = unknown[]>(): Promise<T[]>;
 readonly statement: LibsqlStatement;
};
export type D1Like = {
 prepare(sql: string): D1Statement;
 batch<T = Record<string, unknown>>(statements: D1Statement[]): Promise<D1Result<T>[]>;
 withSession(constraint?: string): D1Like & {getBookmark(): string | null};
};

/** Never let a credential reach a log line or an error message. */
export function redactSecrets(message: string) {
 return message
  .replace(/(authToken|auth_token|token|jwt)=([^&\s"']+)/gi, '$1=[redacted]')
  .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [redacted]')
  .replace(/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]+/g, '[redacted-jwt]');
}

export function wrapDatabaseError(error: unknown): Error {
 if (error instanceof Error && error.message.startsWith('D1_ERROR')) return error;
 const raw = error instanceof Error ? error.message : String(error);
 const code = typeof (error as {code?: unknown})?.code === 'string' ? ` ${(error as {code: string}).code}` : '';
 return new Error(`D1_ERROR (libSQL${code}): ${redactSecrets(raw)}`.slice(0, 600));
}

function toArg(value: unknown): LibsqlValue {
 if (value === undefined) throw new Error(`D1_TYPE_ERROR: Type 'undefined' not supported for value 'undefined'`);
 if (value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'bigint' || typeof value === 'boolean') return value;
 if (value instanceof ArrayBuffer || value instanceof Uint8Array) return value;
 throw new Error(`D1_TYPE_ERROR: Type '${typeof value}' not supported for value '${String(value).slice(0, 40)}'`);
}

function toObject(columns: string[], row: ArrayLike<unknown>) {
 const out: Record<string, unknown> = {};
 columns.forEach((name, i) => {out[name] = row[i];});
 return out;
}

function meta(result: LibsqlResult, started: number): D1Meta {
 const id = result.lastInsertRowid;
 return {changes: result.rowsAffected, last_row_id: id === undefined ? 0 : Number(id), changed_db: result.rowsAffected > 0, duration: Date.now() - started, rows_read: result.rows.length, rows_written: result.rowsAffected};
}

export function d1FromLibsql(source: ClientSource, options: D1Options = {}): D1Like {
 let resolved: Promise<LibsqlLike> | undefined;
 const client = () => (resolved ??= Promise.resolve(typeof source === 'function' ? source() : source).catch(e => {resolved = undefined; throw e;}));
 async function execute(stmt: LibsqlStatement) {
  try {
   await options.ready?.();
   return await (await client()).execute(stmt);
  } catch (e) {throw wrapDatabaseError(e);}
 }
 function statement(sql: string, args: LibsqlValue[]): D1Statement {
  const stmt = {sql, args};
  return {
   statement: stmt,
   bind: (...values: unknown[]) => statement(sql, values.map(toArg)),
   async first<T>(column?: string) {
    const result = await execute(stmt);
    const row = result.rows[0];
    if (!row) return null;
    const object = toObject(result.columns, row);
    if (column === undefined) return object as T;
    if (!(column in object)) throw new Error(`D1_COLUMN_NOTFOUND: Column not found (${column})`);
    return object[column] as T;
   },
   async all<T>() {
    const started = Date.now(), result = await execute(stmt);
    return {success: true as const, results: result.rows.map(row => toObject(result.columns, row) as T), meta: meta(result, started)};
   },
   async run<T>() {
    const started = Date.now(), result = await execute(stmt);
    return {success: true as const, results: result.rows.map(row => toObject(result.columns, row) as T), meta: meta(result, started)};
   },
   async raw<T>() {
    const result = await execute(stmt);
    return result.rows.map(row => Array.from(row) as T);
   },
  };
 }
 const db: D1Like & {getBookmark(): string | null} = {
  prepare: sql => statement(sql, []),
  async batch<T>(statements: D1Statement[]) {
   const started = Date.now();
   try {
    await options.ready?.();
    const c = await client(), stmts = statements.map(s => s.statement);
    // A batch is one transaction, as on D1.
    const results = c.batch ? await c.batch(stmts, 'write') : await sequential(c, stmts);
    return results.map(result => ({success: true as const, results: result.rows.map(row => toObject(result.columns, row) as T), meta: meta(result, started)}));
   } catch (e) {throw wrapDatabaseError(e);}
  },
  withSession: () => db,
  getBookmark: () => null,
 };
 return db;
}

async function sequential(c: LibsqlLike, stmts: LibsqlStatement[]) {
 const out: LibsqlResult[] = [];
 for (const stmt of stmts) out.push(await c.execute(stmt));
 return out;
}

/* ---------- Schema bootstrap ---------- */

export type Migration = {name: string; sql: string};
export const migrationsTable = '_three_clues_migrations';

/** Splits a drizzle migration into statements and makes CREATE TABLE / CREATE INDEX idempotent. */
export function migrationStatements(sql: string) {
 return sql.split(/-->\s*statement-breakpoint/)
  .map(part => part.trim().replace(/;\s*$/, '').trim())
  .filter(Boolean)
  .map(part => part
   .replace(/^CREATE\s+TABLE\s+(?!IF\s+NOT\s+EXISTS)/i, 'CREATE TABLE IF NOT EXISTS ')
   .replace(/^CREATE\s+(UNIQUE\s+)?INDEX\s+(?!IF\s+NOT\s+EXISTS)/i, (_m, unique: string | undefined) => `CREATE ${unique ? 'UNIQUE ' : ''}INDEX IF NOT EXISTS `));
}

/** Applies every migration that this database has not recorded yet, each one atomically.
    Safe to run from several cold starts at once: the statements are idempotent and the record is INSERT OR IGNORE. */
export async function ensureSchema(client: LibsqlLike, migrations: Migration[], now = Date.now()) {
 await client.execute({sql: `CREATE TABLE IF NOT EXISTS ${migrationsTable} (name TEXT PRIMARY KEY NOT NULL, applied_at INTEGER NOT NULL)`, args: []});
 const done = new Set((await client.execute({sql: `SELECT name FROM ${migrationsTable}`, args: []})).rows.map(row => String(row[0])));
 const applied: string[] = [];
 for (const migration of [...migrations].sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
  if (done.has(migration.name)) continue;
  const stmts: LibsqlStatement[] = [...migrationStatements(migration.sql).map(sql => ({sql, args: []})), {sql: `INSERT OR IGNORE INTO ${migrationsTable} (name, applied_at) VALUES (?, ?)`, args: [migration.name, now]}];
  if (client.batch) await client.batch(stmts, 'write');
  else await sequential(client, stmts);
  applied.push(migration.name);
 }
 return applied;
}
