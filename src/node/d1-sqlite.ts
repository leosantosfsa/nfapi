// Adaptador D1Database sobre node:sqlite (SQLite nativo do Node.js 24).
// Permite rodar o cofre fora da Cloudflare mantendo 100% das queries e
// migrations originais em SQLite sem alterações.

import fs from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";

export interface SqliteD1Handle {
	db: D1Database;
	raw: DatabaseSync;
	close: () => void;
}

function normalizeParam(value: unknown): SQLInputValue {
	if (value === undefined || value === null) return null;
	if (typeof value === "boolean") return value ? 1n : 0n;
	if (typeof value === "number") return Number.isSafeInteger(value) ? BigInt(value) : value;
	if (typeof value === "string" || typeof value === "bigint") return value;
	if (value instanceof ArrayBuffer) return new Uint8Array(value);
	if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
	throw new TypeError(`Parâmetro SQL não suportado: ${typeof value}`);
}

function toPlainRow<T>(row: Record<string, unknown>): T {
	return Object.assign({}, row) as T;
}

function makeMeta(changes: number, lastRowId: number, rowsRead: number): D1Meta & Record<string, unknown> {
	return {
		duration: 0,
		size_after: 0,
		rows_read: rowsRead,
		rows_written: changes,
		last_row_id: lastRowId,
		changed_db: changes > 0,
		changes,
	};
}

class SqlitePreparedStatement implements D1PreparedStatement {
	private readonly sqlite: DatabaseSync;
	private readonly query: string;
	private readonly params: SQLInputValue[];

	constructor(sqlite: DatabaseSync, query: string, params: SQLInputValue[] = []) {
		this.sqlite = sqlite;
		this.query = query;
		this.params = params;
	}

	bind(...values: unknown[]): D1PreparedStatement {
		return new SqlitePreparedStatement(this.sqlite, this.query, values.map(normalizeParam));
	}

	private runSync(): { results: Record<string, unknown>[]; changes: number; lastRowId: number } {
		const stmt = this.sqlite.prepare(this.query);
		if (stmt.columns().length > 0) {
			const rows = stmt.all(...this.params) as Record<string, unknown>[];
			return { results: rows.map((r) => toPlainRow<Record<string, unknown>>(r)), changes: 0, lastRowId: 0 };
		}
		const info = stmt.run(...this.params);
		return {
			results: [],
			changes: Number(info.changes),
			lastRowId: Number(info.lastInsertRowid),
		};
	}

	async first<T = unknown>(colName?: string): Promise<T | null> {
		const stmt = this.sqlite.prepare(this.query);
		const row = stmt.get(...this.params) as Record<string, unknown> | undefined;
		if (!row) return null;
		const plain = toPlainRow<Record<string, unknown>>(row);
		if (colName !== undefined) {
			return (colName in plain ? (plain[colName] as T) : null);
		}
		return plain as T;
	}

	async run<T = Record<string, unknown>>(): Promise<D1Result<T>> {
		const { results, changes, lastRowId } = this.runSync();
		return {
			results: results as T[],
			success: true,
			meta: makeMeta(changes, lastRowId, results.length),
		};
	}

	async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
		const stmt = this.sqlite.prepare(this.query);
		if (stmt.columns().length === 0) {
			const info = stmt.run(...this.params);
			const changes = Number(info.changes);
			return {
				results: [] as T[],
				success: true,
				meta: makeMeta(changes, Number(info.lastInsertRowid), 0),
			};
		}
		const rows = stmt.all(...this.params) as Record<string, unknown>[];
		const results = rows.map((r) => toPlainRow<T>(r));
		return {
			results,
			success: true,
			meta: makeMeta(0, 0, results.length),
		};
	}

	raw<T = unknown[]>(options: { columnNames: true }): Promise<[string[], ...T[]]>;
	raw<T = unknown[]>(options?: { columnNames?: false }): Promise<T[]>;
	async raw<T = unknown[]>(options?: { columnNames?: boolean }): Promise<T[] | [string[], ...T[]]> {
		const stmt = this.sqlite.prepare(this.query);
		const cols = stmt.columns();
		if (cols.length === 0) {
			stmt.run(...this.params);
			return [];
		}
		const rows = stmt.all(...this.params) as Record<string, unknown>[];
		const names = cols.map((c) => c.name);
		const values = rows.map((row) => names.map((name) => row[name]));
		if (options?.columnNames) {
			return [names, ...values] as unknown as [string[], ...T[]];
		}
		return values as unknown as T[];
	}
}

/** Aplica migrations SQL pendentes em ordem lexicográfica dentro de transações. */
export function applyMigrations(raw: DatabaseSync, migrationsDir: string): string[] {
	raw.exec(
		`CREATE TABLE IF NOT EXISTS _nfapi_migrations (
			name TEXT PRIMARY KEY,
			applied_at INTEGER NOT NULL
		);`,
	);
	const files = fs
		.readdirSync(migrationsDir)
		.filter((name) => name.endsWith(".sql"))
		.sort();

	const appliedRows = raw.prepare("SELECT name FROM _nfapi_migrations").all() as Array<{ name: string }>;
	const applied = new Set(appliedRows.map((r) => r.name));
	const newlyApplied: string[] = [];

	for (const file of files) {
		if (applied.has(file)) continue;
		const sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");
		raw.exec("BEGIN");
		try {
			raw.exec(sql);
			raw
				.prepare("INSERT INTO _nfapi_migrations (name, applied_at) VALUES (?, ?)")
				.run(file, Date.now());
			raw.exec("COMMIT");
			newlyApplied.push(file);
		} catch (err) {
			try {
				raw.exec("ROLLBACK");
			} catch {
				// Ignora falha de rollback caso a transação já tenha sido encerrada.
			}
			throw new Error(
				`Falha ao aplicar migration ${file}: ${err instanceof Error ? err.message : String(err)}`,
				{ cause: err },
			);
		}
	}

	return newlyApplied;
}

/** Abre um banco SQLite local com interface compatível com D1Database. */
export function openSqliteD1(dbPath: string, migrationsDir?: string): SqliteD1Handle {
	if (dbPath !== ":memory:") {
		fs.mkdirSync(path.dirname(dbPath), { recursive: true });
	}
	const raw = new DatabaseSync(dbPath);
	if (dbPath !== ":memory:") {
		raw.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;");
	}
	raw.exec("PRAGMA busy_timeout = 5000;");

	if (migrationsDir) {
		applyMigrations(raw, migrationsDir);
	}

	const db: Pick<D1Database, "prepare" | "batch" | "exec"> = {
		prepare(query: string): D1PreparedStatement {
			return new SqlitePreparedStatement(raw, query);
		},
		async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
			const results: D1Result<T>[] = [];
			raw.exec("BEGIN");
			try {
				for (const stmt of statements) {
					results.push(await stmt.all<T>());
				}
				raw.exec("COMMIT");
				return results;
			} catch (err) {
				try {
					raw.exec("ROLLBACK");
				} catch {
					// Ignora falha de rollback.
				}
				throw err;
			}
		},
		async exec(query: string): Promise<D1ExecResult> {
			const started = Date.now();
			raw.exec(query);
			return { count: 1, duration: Date.now() - started };
		},
	};

	let closed = false;
	return {
		db: db as D1Database,
		raw,
		close: () => {
			if (closed) return;
			closed = true;
			if (raw.isOpen) raw.close();
		},
	};
}
