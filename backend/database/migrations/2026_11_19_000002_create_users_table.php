<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Users — username-only identity (employee number). There is NO email
     * column anywhere in this system (Module 1, UA-01/UA-02): no email
     * field, no activation/reset token by email, no SMTP.
     *
     * Roles: exactly one base role per user (system_administrator,
     * knowledge_manager, contributor, viewer). The two extra capabilities
     * live in user_capabilities, not here.
     *
     * Status: pending (provisioned, never logged in) / active / locked
     * (15-minute login lockout) / disabled (permanent block, admin-only
     * unlock) / archived (kept for attribution, never reused username).
     */
    public function up(): void
    {
        Schema::create('users', function (Blueprint $table) {
            $table->id();
            $table->string('username')->unique(); // employee number
            $table->string('full_name');
            $table->string('phone'); // required: reset flow + temp password delivery
            $table->string('password'); // Argon2id hash
            $table->string('role'); // system_administrator|knowledge_manager|contributor|viewer
            $table->string('clearance')->default('internal'); // public|internal|confidential
            $table->foreignId('department_id')->nullable()->constrained('departments')->nullOnDelete();
            $table->foreignId('last_department_id')->nullable()->constrained('departments')->nullOnDelete();
            $table->string('status')->default('pending'); // pending|active|locked|disabled|archived
            $table->boolean('must_change_password')->default(false);
            $table->timestamp('temp_password_expires_at')->nullable();
            $table->unsignedInteger('failed_login_attempts')->default(0);
            $table->timestamp('locked_until')->nullable();
            $table->unsignedInteger('reset_failed_attempts')->default(0);
            $table->timestamp('reset_blocked_until')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('users');
    }
};
