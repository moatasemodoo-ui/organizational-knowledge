<?php

namespace App\Console\Commands;

use App\Services\ReviewService;
use Illuminate\Console\Command;

/**
 * `php artisan reviews:escalate` — documents waiting in review for
 * 7+ days are escalated once to the Knowledge Managers / Admins of
 * their department (and the claimer, if any, is reminded). Scheduled
 * daily. All timing comes from the clock (ReviewService), so tests
 * travel time instead of waiting.
 */
class EscalateReviewsCommand extends Command
{
    protected $signature = 'reviews:escalate';

    protected $description = 'Escalate documents that have waited in review for 7+ days';

    public function handle(ReviewService $reviews): int
    {
        $count = $reviews->escalateOverdue();
        $this->info("Escalated {$count} overdue document(s).");

        return self::SUCCESS;
    }
}
