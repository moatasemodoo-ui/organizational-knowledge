<?php

namespace App\Services;

use App\Exceptions\NameConflictException;
use App\Exceptions\UploadRejectedException;
use App\Models\StoredFile;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * Business rules for files (Module 3): upload + scan + states.
 *
 * Bytes are stored under an internal UUID name via the Storage facade
 * (MinIO/S3 in Docker, local disk in dev/tests) — the original name is
 * metadata only. A file becomes Available only after a clean ClamAV
 * scan; an infected file is rejected outright (no quarantine).
 */
class FileService
{
    public function __construct(
        private ClamAvService $scanner,
        private SettingsService $settings,
    ) {
    }

    public function extensionOf(string $filename): string
    {
        return strtolower(pathinfo($filename, PATHINFO_EXTENSION));
    }

    /** preview | download | blocked — the user-facing preview classes. */
    public function previewClassFor(string $extension): string
    {
        if (in_array($extension, config('files.blocked_extensions', []), true)) {
            return 'blocked';
        }
        if (in_array($extension, config('files.preview_extensions', []), true)) {
            return StoredFile::PREVIEW_CLASS_PREVIEW;
        }

        return StoredFile::PREVIEW_CLASS_DOWNLOAD;
    }

    /** Normalize a client folder path: forward slashes, no leading/trailing slash. */
    public function normalizeFolderPath(?string $path): string
    {
        $path = str_replace('\\', '/', (string) $path);
        $parts = array_filter(explode('/', $path), fn ($p) => $p !== '' && $p !== '.' && $p !== '..');

        return implode('/', $parts);
    }

    public function sanitizeOriginalName(string $raw): string
    {
        $base = basename(str_replace('\\', '/', $raw));
        $clean = preg_replace('/[\x00-\x1F\x7F<>:"\/\\\\|?*]+/u', '', $base) ?? '';

        return trim($clean);
    }

    /**
     * @throws UploadRejectedException blocked type / infected / invalid name
     * @throws NameConflictException   same name in the folder, no decision given
     */
    public function upload(User $user, UploadedFile $upload, array $data): StoredFile
    {
        $originalName = $this->sanitizeOriginalName((string) ($data['original_name'] ?? $upload->getClientOriginalName()));
        if ($originalName === '' || trim($originalName, '.') === '') {
            throw new UploadRejectedException(
                'اسم الملف غير صالح.',
                'invalid_file_name',
            );
        }
        $extension = $this->extensionOf($originalName);
        $folderPath = $this->normalizeFolderPath($data['folder_path'] ?? '');

        if ($this->previewClassFor($extension) === 'blocked') {
            throw new UploadRejectedException(
                'هذا النوع من الملفات غير مسموح برفعه.',
                'blocked_extension',
            );
        }

        $existing = StoredFile::where('department_id', $data['department_id'])
            ->where('folder_path', $folderPath)
            ->where('original_name', $originalName)
            ->whereNotIn('state', [StoredFile::STATE_TRASHED, StoredFile::STATE_PURGED])
            ->first();

        $conflict = $data['conflict'] ?? null;

        if ($existing !== null && $conflict === null) {
            throw new NameConflictException($existing->id);
        }
        if ($conflict === 'cancel') {
            throw new UploadRejectedException('تم إلغاء الرفع.', 'upload_cancelled');
        }

        $disk = (string) config('filesystems.default', 'local');
        $storedName = (string) Str::uuid().($extension !== '' ? '.'.$extension : '');
        $contents = file_get_contents($upload->getRealPath());
        Storage::disk($disk)->put('files/'.$storedName, $contents);

        if ($existing !== null && $conflict === 'replace') {
            // The old copy becomes a previous version of the same file.
            $existing->versions()->create([
                'version_number' => (int) $existing->versions()->max('version_number') + 1,
                'stored_name' => $existing->stored_name,
                'size' => $existing->size,
                'mime_type' => $existing->mime_type,
                'created_by' => $user->id,
            ]);

            $existing->update([
                'stored_name' => $storedName,
                'disk' => $disk,
                'size' => strlen($contents),
                'mime_type' => $upload->getMimeType(),
                'extension' => $extension,
                'preview_class' => $this->previewClassFor($extension),
                'state' => StoredFile::STATE_CHECKING,
                'category' => $data['category'] ?? $existing->category,
                'project_id' => $data['project_id'] ?? $existing->project_id,
                'confidentiality_level' => $data['confidentiality_level'] ?? $existing->confidentiality_level,
                'extracted_text' => null,
                'extraction_status' => StoredFile::EXTRACTION_PENDING,
            ]);

            $file = $existing->fresh();
            // Back in "checking": the previous text leaves the index
            // until the new bytes are scanned, settled and extracted.
            \App\Jobs\SyncSearchIndexJob::dispatch('file', $file->id);
        } else {
            if ($existing !== null && $conflict === 'keep_both') {
                $originalName = $this->nextFreeName($data['department_id'], $folderPath, $originalName);
            }

            $file = StoredFile::create([
                'original_name' => $originalName,
                'stored_name' => $storedName,
                'disk' => $disk,
                'folder_path' => $folderPath,
                'department_id' => $data['department_id'],
                'project_id' => $data['project_id'] ?? null,
                'owner_id' => $user->id,
                'confidentiality_level' => $data['confidentiality_level'] ?? User::CLEARANCE_INTERNAL,
                'category' => $data['category'] ?? 'other',
                'size' => strlen($contents),
                'mime_type' => $upload->getMimeType(),
                'extension' => $extension,
                'state' => StoredFile::STATE_CHECKING,
                'preview_class' => $this->previewClassFor($extension),
            ]);
        }

        return $this->scanAndSettle($file, $contents);
    }

    /**
     * Scan the stored bytes and settle the state: clean → available;
     * infected → the file is rejected outright (row + bytes removed);
     * scan unavailable → stays in checking (never silently available).
     */
    public function scanAndSettle(StoredFile $file, ?string $contents = null): StoredFile
    {
        $contents ??= Storage::disk($file->disk)->get($file->storagePath());
        $result = $this->scanner->scan((string) $contents);

        if ($result === ClamAvService::RESULT_INFECTED) {
            Storage::disk($file->disk)->delete($file->storagePath());
            $file->delete();
            throw new UploadRejectedException(
                'تم رفض الملف لأنه لم يجتز فحص السلامة. أصلح الملف ثم ارفعه من جديد.',
                'file_infected',
            );
        }

        if ($result === ClamAvService::RESULT_OK || $result === ClamAvService::RESULT_SKIPPED) {
            $file->update(['state' => StoredFile::STATE_AVAILABLE]);

            // Phase 4: a settled file joins the search index (title
            // first), and Tika extraction starts so its inner text
            // becomes searchable too; the extraction job reindexes
            // when the text lands.
            \App\Jobs\SyncSearchIndexJob::dispatch('file', $file->id);
            \App\Jobs\ExtractFileTextJob::dispatch($file->id);
        }

        return $file->fresh();
    }

    /** "name (2).ext", "name (3).ext", … — first name that is free. */
    public function nextFreeName(int $departmentId, string $folderPath, string $originalName): string
    {
        $base = pathinfo($originalName, PATHINFO_FILENAME);
        $extension = $this->extensionOf($originalName);
        $suffix = $extension !== '' ? '.'.$extension : '';
        $i = 2;
        do {
            $candidate = "{$base} ({$i}){$suffix}";
            $i++;
        } while (StoredFile::where('department_id', $departmentId)
            ->where('folder_path', $folderPath)
            ->where('original_name', $candidate)
            ->whereNotIn('state', [StoredFile::STATE_TRASHED, StoredFile::STATE_PURGED])
            ->exists());

        return $candidate;
    }

    public function trash(StoredFile $file): StoredFile
    {
        $file->update(['state' => StoredFile::STATE_TRASHED, 'trashed_at' => now()]);
        \App\Jobs\SyncSearchIndexJob::dispatch('file', $file->id); // leaves the index

        return $file->fresh();
    }

    public function restore(StoredFile $file): StoredFile
    {
        $file->update(['state' => StoredFile::STATE_AVAILABLE, 'trashed_at' => null]);
        \App\Jobs\SyncSearchIndexJob::dispatch('file', $file->id); // back into the index
        if ($file->extraction_status === StoredFile::EXTRACTION_PENDING) {
            \App\Jobs\ExtractFileTextJob::dispatch($file->id);
        }

        return $file->fresh();
    }

    /** Permanent delete of the bytes; the row stays as a "purged" record. */
    public function purge(StoredFile $file): StoredFile
    {
        Storage::disk($file->disk)->delete($file->storagePath());
        foreach ($file->versions as $version) {
            Storage::disk($file->disk)->delete($version->storagePath());
        }
        $file->update(['state' => StoredFile::STATE_PURGED]);
        \App\Jobs\SyncSearchIndexJob::dispatch('file', $file->id); // leaves the index

        return $file->fresh();
    }

    /** Archive (or un-archive) every settled file in one folder. */
    public function setFolderArchived(int $departmentId, string $folderPath, bool $archive): int
    {
        $from = $archive ? StoredFile::STATE_AVAILABLE : StoredFile::STATE_ARCHIVED;
        $files = StoredFile::where('department_id', $departmentId)
            ->where('folder_path', $folderPath)
            ->where('state', $from)
            ->get();

        foreach ($files as $file) {
            $file->update([
                'state' => $archive ? StoredFile::STATE_ARCHIVED : StoredFile::STATE_AVAILABLE,
                'archived_at' => $archive ? now() : null,
            ]);

            // Phase 4: archived files STAY searchable; an archived
            // file that still lacks text gets its extraction now.
            \App\Jobs\SyncSearchIndexJob::dispatch('file', $file->id);
            if ($archive && $file->extraction_status === StoredFile::EXTRACTION_PENDING) {
                \App\Jobs\ExtractFileTextJob::dispatch($file->id);
            }
        }

        return $files->count();
    }

    /** Purge trashed files older than the retention window (trash_days setting, default 30). Returns count. */
    public function purgeExpired(): int
    {
        $expired = StoredFile::where('state', StoredFile::STATE_TRASHED)
            ->where('trashed_at', '<', now()->subDays($this->settings->getInt('trash_days')))
            ->get();

        foreach ($expired as $file) {
            $this->purge($file);
        }

        return $expired->count();
    }
}
