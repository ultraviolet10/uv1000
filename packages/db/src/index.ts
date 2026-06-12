import { DatabaseSync } from "node:sqlite";
import {
  CompiledQuery,
  Kysely,
  SqliteAdapter,
  SqliteIntrospector,
  SqliteQueryCompiler,
  type DatabaseConnection,
  type Dialect,
  type Driver,
  type QueryResult,
  type TransactionSettings,
} from "kysely";
import { DatabaseError } from "./errors.js";

export { DatabaseError, MigrationError } from "./errors.js";

type SqliteParameter = null | number | bigint | string | Uint8Array;

/** Statements that produce rows: SELECT/WITH/PRAGMA/EXPLAIN or anything with RETURNING. */
function returnsRows(sql: string): boolean {
  return /^\s*(select|with|pragma|explain)\b/i.test(sql) || /\breturning\b/i.test(sql);
}

class NodeSqliteConnection implements DatabaseConnection {
  readonly #sqlite: DatabaseSync;

  constructor(sqlite: DatabaseSync) {
    this.#sqlite = sqlite;
  }

  executeQuery<R>(compiledQuery: CompiledQuery): Promise<QueryResult<R>> {
    const { sql, parameters } = compiledQuery;
    try {
      const statement = this.#sqlite.prepare(sql);
      const params = parameters as SqliteParameter[];

      if (returnsRows(sql)) {
        const rows = statement.all(...params) as R[];
        return Promise.resolve({ rows });
      }

      const { changes, lastInsertRowid } = statement.run(...params);
      return Promise.resolve({
        rows: [],
        numAffectedRows: BigInt(changes),
        insertId: BigInt(lastInsertRowid),
      });
    } catch (error) {
      return Promise.reject(new DatabaseError(`query failed: ${sql}`, { cause: error }));
    }
  }

  // eslint-disable-next-line require-yield -- node:sqlite is synchronous; streaming is unsupported.
  async *streamQuery<R>(): AsyncIterableIterator<QueryResult<R>> {
    throw new DatabaseError("streamQuery is not supported by the node:sqlite driver");
  }
}

class NodeSqliteDriver implements Driver {
  readonly #sqlite: DatabaseSync;
  #connection: NodeSqliteConnection | undefined;

  constructor(sqlite: DatabaseSync) {
    this.#sqlite = sqlite;
  }

  async init(): Promise<void> {}

  async acquireConnection(): Promise<DatabaseConnection> {
    this.#connection ??= new NodeSqliteConnection(this.#sqlite);
    return this.#connection;
  }

  async beginTransaction(
    connection: DatabaseConnection,
    _settings: TransactionSettings,
  ): Promise<void> {
    await connection.executeQuery(CompiledQuery.raw("begin"));
  }

  async commitTransaction(connection: DatabaseConnection): Promise<void> {
    await connection.executeQuery(CompiledQuery.raw("commit"));
  }

  async rollbackTransaction(connection: DatabaseConnection): Promise<void> {
    await connection.executeQuery(CompiledQuery.raw("rollback"));
  }

  async releaseConnection(): Promise<void> {}

  async destroy(): Promise<void> {
    this.#sqlite.close();
  }
}

class NodeSqliteDialect implements Dialect {
  readonly #sqlite: DatabaseSync;

  constructor(sqlite: DatabaseSync) {
    this.#sqlite = sqlite;
  }

  createAdapter() {
    return new SqliteAdapter();
  }

  createDriver() {
    return new NodeSqliteDriver(this.#sqlite);
  }

  createIntrospector(db: Kysely<unknown>) {
    return new SqliteIntrospector(db);
  }

  createQueryCompiler() {
    return new SqliteQueryCompiler();
  }
}

export interface CreatedDb<T> {
  db: Kysely<T>;
  sqlite: DatabaseSync;
}

/**
 * Open (or create) a SQLite database and wrap it in Kysely.
 *
 * Every connection gets WAL journaling, a 5s busy timeout, and foreign keys
 * enforced. Pass ":memory:" for an in-memory database (used by test fixtures).
 *
 * Callers are responsible for `db.destroy()` on shutdown.
 */
export function createDb<T>(url: string): CreatedDb<T> {
  try {
    const sqlite = new DatabaseSync(url);
    sqlite.exec("PRAGMA journal_mode = WAL;");
    sqlite.exec("PRAGMA busy_timeout = 5000;");
    sqlite.exec("PRAGMA foreign_keys = ON;");
    const db = new Kysely<T>({ dialect: new NodeSqliteDialect(sqlite) });
    return { db, sqlite };
  } catch (error) {
    throw new DatabaseError(`failed to open database at "${url}"`, {
      cause: error,
    });
  }
}
