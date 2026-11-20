<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Phase 4 (Module 4): Apache Tika text extraction tracking.
 *
 * extraction_status lifecycle:
 *   pending     — not attempted yet (the default for every upload)
 *   done        — text extracted into extracted_text, file is searchable
 *   no_text     — Tika found no text layer (a scanned image / photo):
 *                 the file stays usable, search just cannot see inside
 *                 it — NO OCR is ever attempted (product decision).
 *   failed      — Tika could not be reached / errored after retries;
 *                 the file stays Available, only its inner text is lost.
 *   unsupported — the file type carries no extractable text (archives,
 *                 audio, video); extraction is skipped entirely.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('files', function (Blueprint $table) {
            $table->string('extraction_status')->default('pending')->index();
        });
    }

    public function down(): void
    {
        Schema::table('files', function (Blueprint $table) {
            $table->dropColumn('extraction_status');
        });
    }
};
