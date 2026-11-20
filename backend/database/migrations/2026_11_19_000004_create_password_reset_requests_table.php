<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Offline password-reset requests (Module 1, UA-06). The user submits
     * username + full name + phone; all three must match the stored data.
     * A request is created only when the data matches — a mismatch only
     * increments the user's reset_failed_attempts counter (3 fails = 30
     * minute block, 6 fails = permanent block). The API answer is always
     * the same generic 202, so nothing here ever leaks to the requester.
     */
    public function up(): void
    {
        Schema::create('password_reset_requests', function (Blueprint $table) {
            $table->id();
            $table->string('username');
            $table->string('full_name');
            $table->string('phone');
            $table->string('status')->default('pending'); // pending|approved|rejected
            $table->unsignedInteger('attempts')->default(0); // failed attempts counted on the user at creation
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('resolved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('resolved_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('password_reset_requests');
    }
};
