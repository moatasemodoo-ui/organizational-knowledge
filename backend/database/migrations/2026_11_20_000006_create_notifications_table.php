<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * In-system notifications (Module 9 — minimal in Phase 3; the full
 * notification centre is Phase 5). In-system ONLY: there is no email
 * anywhere in this system. Phase 3 creates the records for the workflow
 * events (review requested / approved / rejected / escalated, handover
 * received) plus the read endpoints; the bell UI lands in Phase 5.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('notifications', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('type'); // document_for_review | document_approved | document_rejected | review_escalated | handover_received
            $table->string('title');
            $table->text('body')->nullable();
            $table->json('data')->nullable();
            $table->timestamp('read_at')->nullable();
            $table->timestamps();
            $table->index(['user_id', 'read_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('notifications');
    }
};
