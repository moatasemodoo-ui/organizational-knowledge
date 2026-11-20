<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A previous copy of a file, kept when an upload replaces it. */
class FileVersion extends Model
{
    protected $fillable = [
        'file_id', 'version_number', 'stored_name', 'size', 'mime_type', 'created_by',
    ];

    public function file(): BelongsTo
    {
        return $this->belongsTo(StoredFile::class, 'file_id');
    }

    public function storagePath(): string
    {
        return 'files/'.$this->stored_name;
    }
}
