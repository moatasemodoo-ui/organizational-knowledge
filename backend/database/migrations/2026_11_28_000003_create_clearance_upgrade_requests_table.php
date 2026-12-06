<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('clearance_upgrade_requests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('departing_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('successor_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('requested_by')->constrained('users')->cascadeOnDelete();
            $table->string('item_type', 30);
            $table->unsignedBigInteger('item_id');
            $table->string('item_title');
            $table->string('required_clearance', 20);
            $table->string('status', 20)->default('pending'); // pending | approved | rejected
            $table->text('reason')->nullable();
            $table->foreignId('decided_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('decided_at')->nullable();
            $table->timestamps();
            $table->index(['status', 'successor_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('clearance_upgrade_requests');
    }
};
