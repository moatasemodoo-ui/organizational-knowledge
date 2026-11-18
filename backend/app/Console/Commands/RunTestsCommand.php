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

        $process = new Process($command, base_path());
        $process->setTimeout(null);
        $process->run(function ($type, $buffer): void {
            $this->output->write($buffer);
        });

        return $process->getExitCode() ?? 1;
    }
}
