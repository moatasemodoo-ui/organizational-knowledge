<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Handover transfer records (Module 5). Handover IS ownership transfer:
 * one row per transferred item, written next to the per-item audit_logs
 * row (action `ownership_transferred`). This table is the queryable
 * record behind "handovers I received" in My Tasks; the title is a
 * snapshot so the list still reads correctly after later renames.
 * Blocked items are NEVER written here — a blocked item simply stays
 * with the departing user, and the recipient never sees it anywhere.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('handover_transfers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('from_user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('to_user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('transferred_by')->constrained('users')->cascadeOnDelete();
            $table->string('item_type'); // note | file | document | project
            $table->unsignedBigInteger('item_id');
            $table->string('item_title');
            $table->timestamps();
            $table->index(['to_user_id', 'created_at']);
            $table->index(['from_user_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('handover_transfers');
    }
};
