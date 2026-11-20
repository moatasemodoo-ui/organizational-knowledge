<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Managed Documents (Module 6). A document is born by promoting a note:
 * its content is a SNAPSHOT of the note's current saved version, and from
 * then on the document lives its own life — the note stays a note.
 *
 * Lifecycle (4 states only): draft → in_review → approved → archived.
 * An approved document is never edited: "new version" creates a NEW
 * document row (version_number + 1, supersedes_id → the old row) that
 * starts as a draft; when it is approved, the superseded row is archived
 * automatically. So each lifecycle version is one row, and the version
 * lineage is the supersedes chain — no separate versions table.
 *
 * The row holds its own TipTap JSON content: editable while draft,
 * frozen in every other state (enforced by AuthorizationService +
 * DocumentService, never by the client).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('documents', function (Blueprint $table) {
            $table->id();
            $table->foreignId('note_id')->nullable()->constrained('notes')->nullOnDelete();
            $table->string('title');
            $table->foreignId('author_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('department_id')->constrained('departments')->cascadeOnDelete();
            $table->foreignId('project_id')->nullable()->constrained('projects')->nullOnDelete();
            $table->string('confidentiality_level')->default('internal'); // public | internal | confidential
            $table->string('status')->default('draft'); // draft | in_review | approved | archived
            $table->unsignedInteger('version_number')->default(1);
            $table->foreignId('supersedes_id')->nullable()->constrained('documents')->nullOnDelete();
            $table->json('content');
            $table->longText('plain_text')->nullable();
            // Reviewer-pool claim: the first eligible reviewer to claim
            // decides alone. Null while the document waits in the queue.
            $table->foreignId('claimed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('claimed_at')->nullable();
            $table->timestamp('submitted_at')->nullable();
            $table->foreignId('decided_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('decided_at')->nullable();
            // Written reason of the latest rejection; shown to the author
            // and cleared when the document is submitted again.
            $table->text('rejection_reason')->nullable();
            // Set by `reviews:escalate` so a document escalates only once.
            $table->timestamp('escalated_at')->nullable();
            $table->timestamps();
            $table->index(['department_id', 'status']);
            $table->index(['author_id', 'status']);
            $table->index(['claimed_by']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('documents');
    }
};
