/** Envuelve un cliente de postgres.js como SqlClient. */
export function fromPostgresJs(client) {
    return {
        async query(text, params = []) {
            return (await client.unsafe(text, [...params]));
        },
    };
}
/** Envuelve un Pool o Client de `pg` como SqlClient. */
export function fromPg(pool) {
    return {
        async query(text, params = []) {
            const result = await pool.query(text, [...params]);
            return result.rows;
        },
    };
}
/** Crea un SqlClient a partir de una función de consulta propia. */
export function createSqlClient(query) {
    return { query };
}
//# sourceMappingURL=sql.js.map