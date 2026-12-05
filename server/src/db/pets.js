/**
 * Shared query for retrieving complete pet records.
 *
 * Vote counts are derived from the votes table rather
 * than redundantly stored in the pets table.
 */
const pet_query = `
    SELECT
        p.id,
        p.name,
        p.image_path,
        p.created_at,
        u.id AS owner_id,
        u.username AS owner_username,
        (
            SELECT COUNT(*)
            FROM votes AS v
            WHERE v.pet_id = p.id
        ) AS vote_count
    FROM pets AS p
    INNER JOIN users AS u
        ON u.id = p.owner_id
`;

/**
 * Converts an SQLite result into the public API representation.
 */
function serialize_pet(row)
{
    return {
        id: row.id,
        name: row.name,
        imageUrl: `/uploads/${row.image_path}`,
        owner: {
            id: row.owner_id,
            username: row.owner_username
        },
        voteCount: row.vote_count,
        createdAt: row.created_at
    };
}

/**
 * Retrieves one pet by its primary key.
 */
export function get_pet(db, pet_id)
{
    const row = db.prepare(`
        ${pet_query}
        WHERE p.id = ?
    `).get(pet_id);

    return row ? serialize_pet(row) : null;
}

/**
 * Retrieves all pets in reverse chronological order.
 */
export function list_pets(db)
{
    const rows = db.prepare(`
        ${pet_query}
        ORDER BY p.created_at DESC, p.id DESC
    `).all();

    return rows.map(serialize_pet);
}

/**
 * Creates a pet record and returns its generated ID.
 */
export function insert_pet(db, owner_id, name, image_path)
{
    const row = db.prepare(`
        INSERT INTO pets (owner_id, name, image_path)
        VALUES (?, ?, ?)
        RETURNING id
    `).get(owner_id, name, image_path);

    return row.id;
}

/**
 * Records a vote for a pet.
 *
 * Repeated votes by the same user have no effect.
 * The database enforces uniqueness of the user/pet pair.
 *
 * Returns the updated pet, or null if it does not exist.
 */
export function vote_for_pet(db, user_id, pet_id)
{
    if (!get_pet(db, pet_id))
    {
        return null;
    }

    db.prepare(`
        INSERT INTO votes (user_id, pet_id)
        VALUES (?, ?)
        ON CONFLICT(user_id, pet_id) DO NOTHING
    `).run(user_id, pet_id);

    return get_pet(db, pet_id);
}

/**
 * Retrieves the ten highest-voted pets.
 *
 * Ties are resolved by upload time, with earlier uploads
 * ranking higher. The ID provides deterministic ordering
 * when two pets have identical timestamps.
 */
export function list_leaderboard(db)
{
    const rows = db.prepare(`
        ${pet_query}
        ORDER BY
            vote_count DESC,
            p.created_at ASC,
            p.id ASC
        LIMIT 10
    `).all();

    return rows.map(serialize_pet);
}
