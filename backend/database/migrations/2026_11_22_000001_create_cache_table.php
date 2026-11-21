<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Cache tables — the app uses the database cache store
 * (CACHE_STORE=database, the Laravel default): the login throttle and
 * the queue worker's restart timestamp both read and write here.
 *
 * The hand-written Phase 0 skeleton kept the jobs tables but missed
 * this stock migration, which broke every fresh Docker install
 * (login returned HTTP 500 and the worker crash-looped on
 * "relation \"cache\" does not exist") until it was added 2026-11-22.
 * Existing installs are repaired by a plain `php artisan migrate`.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('cache', function (Blueprint $table) {
            $table->string('key')->primary();
            $table->mediumText('value');
            $table->integer('expiration');
        });

        Schema::create('cache_locks', function (Blueprint $table) {
            $table->string('key')->primary();
            $table->string('owner');
            $table->integer('expiration');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('cache_locks');
        Schema::dropIfExists('cache');
    }
};
