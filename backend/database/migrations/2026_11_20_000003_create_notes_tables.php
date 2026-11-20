<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Notes (Module 2). The editor source is TipTap JSON; plain_text is kept
 * alongside for Phase 4 search. Versions are snapshots created ONLY on
 * explicit save-version / promotion / restore — never on autosave.
 * Drafts are ONE row per (note, user), upserted by the smart autosave.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('notes', function (Blueprint $table) {
            $table->id();
            $table->string('title');
            $table->foreignId('department_id')->constrained('departments')->cascadeOnDelete();
            $table->foreignId('project_id')->nullable()->constrained('projects')->nullOnDelete();
            $table->foreignId('owner_id')->constrained('users')->cascadeOnDelete();
            $table->string('confidentiality_level')->default('internal'); // public | internal | confidential
            $table->json('content');
            $table->longText('plain_text')->nullable();
            $table->timestamp('trashed_at')->nullable();
            $table->timestamps();
            $table->index(['department_id', 'title']);
        });

        Schema::create('note_versions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('note_id')->constrained('notes')->cascadeOnDelete();
            $table->unsignedInteger('version_number');
            $table->string('title');
            $table->json('content');
            $table->longText('plain_text')->nullable();
            $table->string('change_note')->nullable();
            $table->foreignId('created_by')->constrained('users')->cascadeOnDelete();
            $table->timestamps();
            $table->unique(['note_id', 'version_number']);
        });

        Schema::create('note_drafts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('note_id')->constrained('notes')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->json('content');
            $table->longText('plain_text')->nullable();
            $table->timestamps();
            $table->unique(['note_id', 'user_id']);
        });

        Schema::create('note_aliases', function (Blueprint $table) {
            $table->id();
            $table->foreignId('note_id')->constrained('notes')->cascadeOnDelete();
            $table->string('title');
            $table->timestamps();
            $table->index('title');
        });

        Schema::create('tags', function (Blueprint $table) {
            $table->id();
            $table->string('name')->unique();
            $table->timestamps();
        });

        Schema::create('note_tag', function (Blueprint $table) {
            $table->foreignId('note_id')->constrained('notes')->cascadeOnDelete();
            $table->foreignId('tag_id')->constrained('tags')->cascadeOnDelete();
            $table->primary(['note_id', 'tag_id']);
        });

        // [[Title]] links bind to the note's immutable id, so they survive
        // renames. Synced from the content whenever a version is saved.
        Schema::create('note_links', function (Blueprint $table) {
            $table->id();
            $table->foreignId('note_id')->constrained('notes')->cascadeOnDelete();
            $table->foreignId('target_note_id')->constrained('notes')->cascadeOnDelete();
            $table->timestamps();
            $table->unique(['note_id', 'target_note_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('note_links');
        Schema::dropIfExists('note_tag');
        Schema::dropIfExists('tags');
        Schema::dropIfExists('note_aliases');
        Schema::dropIfExists('note_drafts');
        Schema::dropIfExists('note_versions');
        Schema::dropIfExists('notes');
    }
};
