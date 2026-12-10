/**
 * Cliente SQL mínimo del adaptador de Postgres. Cualquier driver puede
 * implementarlo: postgres.js, pg, Drizzle, Neon, Supabase…
 */
export interface SqlClient {
    query<Row = Record<string, unknown>>(text: string, params?: readonly unknown[]): Promise<Row[]>;
}
/** Estructura mínima de postgres.js (cliente de `postgres`). */
type PostgresJsLike = {
    unsafe<Row = Record<string, unknown>>(text: string, params?: unknown[]): PromiseLike<Row[]>;
};
/** Envuelve un cliente de postgres.js como SqlClient. */
export declare function fromPostgresJs(client: PostgresJsLike): SqlClient;
/** Estructura mínima de un Pool o Client de `pg`. */
type PgLike = {
    query<Row = Record<string, unknown>>(text: string, values?: unknown[]): PromiseLike<{
        rows: Row[];
    }>;
};
/** Envuelve un Pool o Client de `pg` como SqlClient. */
export declare function fromPg(pool: PgLike): SqlClient;
/** Crea un SqlClient a partir de una función de consulta propia. */
export declare function createSqlClient(query: <Row>(text: string, params: readonly unknown[]) => Promise<Row[]>): SqlClient;
export {};
//# sourceMappingURL=sql.d.ts.map