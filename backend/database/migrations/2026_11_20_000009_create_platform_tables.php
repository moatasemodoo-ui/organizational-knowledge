<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Phase 5 (Platform) tables:
 * - settings (Module 11): admin-managed key/value settings in 5 sections
 *   (organization, departments, content, security, backup). Values are
 *   stored as plain strings; SettingsService casts and validates.
 * - user_notification_preferences (Module 9): per-user mute flags for
 *   the mutable notification types. Review + handover notifications are
 *   mandatory and never get a muting row honoured.
 * - user_preferences (Module 12): per-user display preferences —
 *   date calendar (gregorian | hijri) and numerals (western | eastern).
 *   UI language itself already lives client-side (i18next).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('settings', function (Blueprint $table) {
            $table->id();
            $table->string('key')->unique();
            $table->text('value')->nullable();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('user_notification_preferences', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('type');
            $table->boolean('muted')->default(false);
            $table->timestamps();
            $table->unique(['user_id', 'type']);
        });

        Schema::create('user_preferences', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained('users')->cascadeOnDelete();
            $table->string('date_calendar')->default('gregorian');
            $table->string('numerals')->default('western');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('user_preferences');
        Schema::dropIfExists('user_notification_preferences');
        Schema::dropIfExists('settings');
    }
};
