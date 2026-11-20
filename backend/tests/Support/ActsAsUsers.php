<?php

namespace Tests\Support;

use App\Models\User;

/**
 * Authenticate as a user with a REAL Sanctum token.
 *
 * Sanctum::actingAs() cannot be used here: tests/TestCase forgets the
 * auth guards before every request (so each request re-authenticates
 * from its own token, like production), which wipes actingAs state.
 * A real personal access token survives that, exactly like a client.
 */
trait ActsAsUsers
{
    protected function asUser(User $user): static
    {
        $token = $user->createToken('test')->plainTextToken;

        return $this->withHeader('Authorization', 'Bearer '.$token);
    }
}
