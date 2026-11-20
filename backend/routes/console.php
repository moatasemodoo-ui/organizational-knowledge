<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Module 3: trashed files are kept 30 days, then purged for good.
Schedule::command('files:purge-expired')->daily();

// Module 6: documents waiting in review 7+ days escalate to managers.
Schedule::command('reviews:escalate')->daily();

// Module 7: audit rows older than 5 years move to yearly archives.
Schedule::command('audit:archive-yearly')->yearly();
