// docs/api/02-catalogue.md: what a visitor reads before signing in. Every list has its order in the query.
export async function listServices(db) {
  const [services, packages] = await Promise.all([
    db.query('SELECT id, name, summary, price_from, price_unit FROM services ORDER BY position, id'),
    db.query(
      `SELECT id, service_id, name, price, price_unit, duration_minutes, edited_photos, includes
       FROM packages ORDER BY position, id`,
    ),
  ]);
  return services.rows.map((s) => ({
    id: s.id,
    name: s.name,
    summary: s.summary,
    priceFrom: s.price_from,
    priceUnit: s.price_unit,
    packages: packages.rows
      .filter((p) => p.service_id === s.id)
      .map((p) => ({
        id: p.id,
        name: p.name,
        price: p.price,
        priceUnit: p.price_unit,
        durationMinutes: p.duration_minutes,
        editedPhotos: p.edited_photos,
        includes: p.includes,
      })),
  }));
}

export async function listExtras(db) {
  const { rows } = await db.query('SELECT id, name, kind, note, models FROM extras ORDER BY position, id');
  return rows;
}

// Compared here, not in SQL: the value comes from the query string and may be one PostgreSQL refuses (a NUL byte).
export async function hasService(db, id) {
  const { rows } = await db.query('SELECT id FROM services');
  return rows.some((row) => row.id === id);
}

export async function listPhotos(db, serviceId = null) {
  const { rows } = await db.query(
    `SELECT id, service_id AS "serviceId", src, src_small AS "srcSmall", small_width AS "smallWidth", width, height,
       alt, credit
     FROM photos WHERE $1::text IS NULL OR service_id = $1 ORDER BY position, id`,
    [serviceId],
  );
  return rows;
}

export async function listReviews(db) {
  const { rows } = await db.query(
    `SELECT id, customer_name AS "customerName", service_id AS "serviceId", rating, text, date
     FROM reviews ORDER BY date DESC, position, id`,
  );
  return rows;
}

export async function readOpeningHours(db) {
  const { rows } = await db.query('SELECT opening_hours AS days, exceptions FROM settings WHERE id = 1');
  return rows[0];
}
