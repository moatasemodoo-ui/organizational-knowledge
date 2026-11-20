<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Files (Module 3). The bytes live in object storage under an internal
 * UUID name (Storage facade: MinIO/S3 in Docker, local disk in dev);
 * the original file name is metadata only. Folders are a view/path
 * string — permission always comes from department + confidentiality.
 * States: checking → available ⇄ archived; trashed (30 days) → purged.
 * extracted_text stays empty until Phase 4 (Tika + Meilisearch).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('files', function (Blueprint $table) {
            $table->id();
            $table->string('original_name');
            $table->string('stored_name'); // internal UUID name in storage
            $table->string('disk')->default('local');
            $table->string('folder_path')->default('');
            $table->foreignId('department_id')->constrained('departments')->cascadeOnDelete();
            $table->foreignId('project_id')->nullable()->constrained('projects')->nullOnDelete();
            $table->foreignId('owner_id')->constrained('users')->cascadeOnDelete();
            $table->string('confidentiality_level')->default('internal');
            $table->string('category')->default('other'); // 7 fixed categories
            $table->unsignedBigInteger('size')->default(0);
            $table->string('mime_type')->nullable();
            $table->string('extension')->default('');
            $table->string('state')->default('checking'); // checking|available|archived|trashed|purged
            $table->string('preview_class')->default('download'); // preview|download
            // TODO Phase 4: filled by Apache Tika extraction, indexed by Meilisearch.
            $table->longText('extracted_text')->nullable();
            $table->timestamp('trashed_at')->nullable();
            $table->timestamp('archived_at')->nullable();
            $table->timestamps();
            $table->index(['department_id', 'folder_path', 'state']);
        });

        Schema::create('file_versions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('file_id')->constrained('files')->cascadeOnDelete();
            $table->unsignedInteger('version_number');
            $table->string('stored_name');
            $table->unsignedBigInteger('size')->default(0);
            $table->string('mime_type')->nullable();
            $table->foreignId('created_by')->constrained('users')->cascadeOnDelete();
            $table->timestamps();
            $table->unique(['file_id', 'version_number']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('file_versions');
        Schema::dropIfExists('files');
    }
};
