import {
    vote_for_pet,
    list_leaderboard
} from '../db/pets.js';

/**
 * Parses a positive integer pet identifier.
 *
 * Rejects fractional, negative, malformed, and unsafe IDs.
 */
function parse_pet_id(value)
{
    if (!/^[1-9][0-9]*$/.test(value))
    {
        return null;
    }

    const id = Number(value);

    return Number.isSafeInteger(id) ? id : null;
}

/**
 * Casts an authenticated user's vote for a pet.
 */
function vote(ctx)
{
    const pet_id = parse_pet_id(ctx.params.id);

    if (pet_id === null)
    {
        ctx.throw(404, 'Pet not found.');
    }

    const pet = vote_for_pet(
        ctx.db,
        ctx.state.user.id,
        pet_id
    );

    if (!pet)
    {
        ctx.throw(404, 'Pet not found.');
    }

    ctx.status = 200;
    ctx.body = pet;
}

/**
 * Returns the current top ten pets.
 */
function leaderboard(ctx)
{
    ctx.body = {
        items: list_leaderboard(ctx.db)
    };
}

/**
 * Registers the voting and leaderboard endpoints.
 */
export function register_voting_routes(router)
{
    router.put('/api/pets/:id/vote', vote);

    router.get('/api/leaderboard', leaderboard);
}
