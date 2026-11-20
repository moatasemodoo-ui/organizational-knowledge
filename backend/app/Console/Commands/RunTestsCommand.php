<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Symfony\Component\Process\Process;

/**
 * `php artisan test` — runs the PHPUnit suite.
 *
 * Laravel 12 removed the framework's built-in `test` command, so this
 * project ships its own thin wrapper: it runs vendor/bin/phpunit and
 * streams the output, exiting with PHPUnit's exit code.
 * Usage: php artisan test [--filter=HealthTest] [--testsuite=Feature]
 */
class RunTestsCommand extends Command
{
    protected $signature = 'test
        {--filter= : Only run tests whose name matches the given pattern}
        {--testsuite= : Only run tests from the given suite}';

    protected $description = 'Run the PHPUnit test suite';

    public function handle(): int
    {
        $command = [PHP_BINARY, base_path('vendor/bin/phpunit')];

        if ($this->option('filter')) {
            $command[] = '--filter='.$this->option('filter');
        }

        if ($this->option('testsuite')) {
            $command[] = '--testsuite='.$this->option('testsuite');
        }

        // Unset the variables phpunit.xml controls before spawning PHPUnit.
        // `php artisan test` boots Laravel first, so the .env values (e.g.
        // DB_CONNECTION=pgsql) are already in this process's $_SERVER —
        // and Laravel 12's Env reads $_SERVER before $_ENV/putenv, so
        // PHPUnit's <env> values alone cannot override them. Removing them
        // here lets phpunit.xml be the only source for the test run.
        // (Symfony Process: a `false` value removes the variable.)
        $env = [];
        foreach (['APP_ENV', 'APP_KEY', 'BCRYPT_ROUNDS', 'CACHE_STORE', 'DB_CONNECTION', 'DB_HOST', 'DB_PORT', 'DB_DATABASE', 'DB_USERNAME', 'DB_PASSWORD', 'DB_URL', 'HASH_DRIVER', 'QUEUE_CONNECTION', 'SESSION_DRIVER', 'FILESYSTEM_DISK', 'MEILISEARCH_URL', 'MEILISEARCH_HOST', 'MEILISEARCH_KEY', 'MEILISEARCH_INDEX', 'TIKA_URL', 'TIKA_HOST'] as $key) {
            $env[$key] = false;
        }

        $process = new Process($command, base_path(), $env);
        $process->setTimeout(null);
        $process->run(function ($type, $buffer): void {
            $this->output->write($buffer);
        });

        return $process->getExitCode() ?? 1;
    }
}
