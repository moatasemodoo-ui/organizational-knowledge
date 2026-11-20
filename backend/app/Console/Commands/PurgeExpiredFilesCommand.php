<?php

namespace App\Console\Commands;

use App\Services\FileService;
use Illuminate\Console\Command;

/**
 * `php artisan files:purge-expired` — permanently removes files that
 * have been in the trash longer than the retention window
 * (config files.trash_days, default 30). Scheduled daily.
 */
class PurgeExpiredFilesCommand extends Command
{
    protected $signature = 'files:purge-expired';

    protected $description = 'Purge files that have been trashed longer than the retention window';

    public function handle(FileService $files): int
    {
        $count = $files->purgeExpired();
        $this->info("Purged {$count} expired file(s).");

        return self::SUCCESS;
    }
}
