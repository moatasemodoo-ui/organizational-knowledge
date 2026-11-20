<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A stored file (Module 3). Named StoredFile because the metadata row —
 * not the bytes — is what the application manages; the bytes live in
 * object storage under `stored_name` (an internal UUID name).
 * Named "files" in the API and UI.
 *
 * States: checking → available ⇄ archived; trashed → purged.
 */
class StoredFile extends Model
{
    use HasFactory;

    protected $table = 'files';

    public const STATE_CHECKING = 'checking';
    public const STATE_AVAILABLE = 'available';
    public const STATE_ARCHIVED = 'archived';
    public const STATE_TRASHED = 'trashed';
    public const STATE_PURGED = 'purged';

    public const PREVIEW_CLASS_PREVIEW = 'preview';
    public const PREVIEW_CLASS_DOWNLOAD = 'download';

    /** Phase 4 — Apache Tika extraction states (see the migration). */
    public const EXTRACTION_PENDING = 'pending';
    public const EXTRACTION_DONE = 'done';
    public const EXTRACTION_NO_TEXT = 'no_text';
    public const EXTRACTION_FAILED = 'failed';
    public const EXTRACTION_UNSUPPORTED = 'unsupported';

    /**
     * Message key the UI translates when a file has no searchable text
     * (a scanned image / photo): "هذا الملف صورة، لا يمكن البحث داخل نصه".
     */
    public const NO_TEXT_MESSAGE_KEY = 'file_scanned_no_text';

    protected $fillable = [
        'original_name', 'stored_name', 'disk', 'folder_path',
        'department_id', 'project_id', 'owner_id', 'confidentiality_level',
        'category', 'size', 'mime_type', 'extension', 'state',
        'preview_class', 'extracted_text', 'extraction_status',
        'trashed_at', 'archived_at',
    ];

    protected function casts(): array
    {
        return [
            'trashed_at' => 'datetime',
            'archived_at' => 'datetime',
        ];
    }

    public function department(): BelongsTo
    {
        return $this->belongsTo(Department::class);
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_id');
    }

    public function versions(): HasMany
    {
        return $this->hasMany(FileVersion::class, 'file_id')->orderBy('version_number');
    }

    /** Full path inside the storage disk. */
    public function storagePath(): string
    {
        return 'files/'.$this->stored_name;
    }
}
