/**
 * Cliente SQL mínimo del adaptador de Postgres. Cualquier driver puede
 * implementarlo: postgres.js, pg, Drizzle, Neon, Supabase…
 */
export interface SqlClient {
  query<Row = Record<string, unknown>>(
    text: string,
    params?: readonly unknown[],
  ): Promise<Row[]>;
}

/** Estructura mínima de postgres.js (cliente de `postgres`). */
type PostgresJsLike = {
  unsafe<Row = Record<string, unknown>>(
    text: string,
    params?: unknown[],
  ): PromiseLike<Row[]>;
};

/** Envuelve un cliente de postgres.js como SqlClient. */
export function fromPostgresJs(client: PostgresJsLike): SqlClient {
  return {
    async query<Row>(text: string, params: readonly unknown[] = []) {
      return (await client.unsafe<Row>(text, [...params])) as Row[];
    },
  };
}

/** Estructura mínima de un Pool o Client de `pg`. */
type PgLike = {
  query<Row = Record<string, unknown>>(
    text: string,
    values?: unknown[],
  ): PromiseLike<{ rows: Row[] }>;
};

/** Envuelve un Pool o Client de `pg` como SqlClient. */
export function fromPg(pool: PgLike): SqlClient {
  return {
    async query<Row>(text: string, params: readonly unknown[] = []) {
      const result = await pool.query<Row>(text, [...params]);
      return result.rows;
    },
  };
}

/** Crea un SqlClient a partir de una función de consulta propia. */
export function createSqlClient(
  query: <Row>(text: string, params: readonly unknown[]) => Promise<Row[]>,
): SqlClient {
  return { query };
}
