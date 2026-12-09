// The one way to the database: a pg pool on DATABASE_URL. Every query takes request data as parameters ($1, $2),
// never inside the SQL text (S1, CLAUDE.md NEVER 17).
import pg from 'pg';

// DATE columns come back as 'YYYY-MM-DD' strings, as the contract writes them, not as Date objects at midnight UTC.
pg.types.setTypeParser(pg.types.builtins.DATE, (value) => value);
// TIME columns come back as 'HH:MM', as the contract writes times (the database keeps 'HH:MM:SS').
pg.types.setTypeParser(pg.types.builtins.TIME, (value) => value.slice(0, 5));

export function createPool(databaseUrl) {
  return new pg.Pool({ connectionString: databaseUrl, max: 10 });
}

// Runs fn(client) inside one transaction: all of it is stored, or none of it.
export async function withTransaction(pool, fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
