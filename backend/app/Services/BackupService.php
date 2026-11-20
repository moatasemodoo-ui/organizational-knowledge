<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use RuntimeException;
use ZipArchive;

/**
 * System backups (Module 11, SC-05): one .zip per backup in
 * storage/app/backups, listed by scanning that directory (so the list
 * survives a database restore — a backups TABLE would be wiped by the
 * very restore it describes).
 *
 * A backup zip contains:
 * - manifest.json — when, by whom, which dump method ran, file counts.
 * - the database, by the best method the host offers:
 *     SQLite with a real file → a copy of the file (database.sqlite);
 *     PostgreSQL with pg_dump on PATH → a pg_dump (database.sql);
 *     anything else (incl. in-memory SQLite) → a portable PDO JSON
 *     export of every table (database.json).
 * - storage/… — the uploaded file bytes from the default disk (the
 *   "files/" tree), skipped with a manifest note when the tree totals
 *   more than 500 MB.
 *
 * Restore limits (honest): a sqlite-file backup restores only onto a
 * file-backed SQLite install; a pg_dump restores only onto PostgreSQL;
 * a PDO-JSON backup restores onto any driver but is a data-level
 * restore (rows are re-inserted, schema must already exist — it always
 * does, because backups are restored into the same application).
 * Every restore first takes a pre-restore backup of the CURRENT state.
 */
class BackupService
{
    public const MAX_FILES_BYTES = 500 * 1024 * 1024;

    public function directory(): string
    {
        $dir = Storage::disk('local')->path('backups');
        if (! is_dir($dir)) {
            mkdir($dir, 0775, true);
        }

        return $dir;
    }

    /** @return array{name: string, size: int, created_at: string, manifest: array|null} */
    public function create(User $actor, string $prefix = 'backup'): array
    {
        $name = $prefix.'-'.now()->format('Ymd-His').'.zip';
        $path = $this->directory().DIRECTORY_SEPARATOR.$name;
        $suffix = 2;
        while (is_file($path)) {
            $name = $prefix.'-'.now()->format('Ymd-His').'-'.$suffix.'.zip';
            $path = $this->directory().DIRECTORY_SEPARATOR.$name;
            $suffix++;
        }

        $zip = new ZipArchive();
        if ($zip->open($path, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
            throw new RuntimeException('Could not create the backup archive.');
        }

        [$dbEntry, $dbMethod, $tableCount] = $this->addDatabase($zip);
        [$filesIncluded, $filesNote] = $this->addFiles($zip);

        $manifest = [
            'name' => $name,
            'created_at' => now()->toISOString(),
            'created_by' => $actor->username,
            'app' => 'Organizational Knowledge Platform',
            'db_driver' => DB::connection()->getDriverName(),
            'db_method' => $dbMethod,
            'db_entry' => $dbEntry,
            'tables' => $tableCount,
            'files_included' => $filesIncluded,
            'files_note' => $filesNote,
        ];
        $zip->addFromString('manifest.json', json_encode($manifest, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
        $zip->close();

        return [
            'name' => $name,
            'size' => (int) filesize($path),
            'created_at' => $manifest['created_at'],
            'manifest' => $manifest,
        ];
    }

    /** @return array<int, array{name: string, size: int, created_at: string, manifest: array|null}> */
    public function list(): array
    {
        $out = [];
        foreach (glob($this->directory().DIRECTORY_SEPARATOR.'*.zip') ?: [] as $file) {
            $manifest = null;
            // Fallback for a backup without a readable manifest: the
            // file's own time, in UTC ISO-8601 — the same format the
            // manifest stores (now()->toISOString()). Using local
            // date('c') here used to sort such a file above newer
            // backups, because '16:45+03:00' compares greater than
            // '14:18Z' as a string even though it is earlier in
            // absolute time.
            $createdAt = gmdate('Y-m-d\TH:i:s\Z', (int) filemtime($file));
            $zip = new ZipArchive();
            if ($zip->open($file) === true) {
                $raw = $zip->getFromName('manifest.json');
                if ($raw !== false) {
                    $manifest = json_decode($raw, true);
                    $createdAt = $manifest['created_at'] ?? $createdAt;
                }
                $zip->close();
            }
            $out[] = [
                'name' => basename($file),
                'size' => (int) filesize($file),
                'created_at' => $createdAt,
                'manifest' => $manifest,
            ];
        }

        // Sort by absolute time, newest first — never by comparing
        // the created_at strings, which may mix UTC ('...Z') and
        // offset ('...+03:00') formats and order wrongly.
        usort($out, function ($a, $b) {
            $ta = strtotime((string) $a['created_at']) ?: 0;
            $tb = strtotime((string) $b['created_at']) ?: 0;

            return $tb <=> $ta ?: strcmp($b['name'], $a['name']);
        });

        return $out;
    }

    public function delete(string $name): void
    {
        $path = $this->pathFor($name);
        if (! is_file($path)) {
            throw new RuntimeException('Backup not found.');
        }
        unlink($path);
    }

    /**
     * Restore a backup. Takes a pre-restore backup of the current state
     * FIRST, so a bad restore can itself be undone.
     *
     * @return array{restored: string, pre_restore_backup: string, db_method: string}
     */
    public function restore(string $name, User $actor): array
    {
        $path = $this->pathFor($name);
        if (! is_file($path)) {
            throw new RuntimeException('Backup not found.');
        }

        $pre = $this->create($actor, 'pre-restore');

        $zip = new ZipArchive();
        if ($zip->open($path) !== true) {
            throw new RuntimeException('The backup archive cannot be opened.');
        }

        $method = 'none';
        try {
            if ($zip->locateName('database.json') !== false) {
                $this->restoreFromJson((string) $zip->getFromName('database.json'));
                $method = 'pdo-json';
            } elseif ($zip->locateName('database.sqlite') !== false) {
                $this->restoreFromSqliteFile($zip);
                $method = 'sqlite-file';
            } elseif ($zip->locateName('database.sql') !== false) {
                $this->restoreFromSql((string) $zip->getFromName('database.sql'));
                $method = 'pg_dump';
            }

            // Uploaded file bytes go back to the default disk.
            $disk = Storage::disk((string) config('filesystems.default', 'local'));
            for ($i = 0; $i < $zip->numFiles; $i++) {
                $entry = $zip->getNameIndex($i);
                if (is_string($entry) && str_starts_with($entry, 'storage/')) {
                    $disk->put(substr($entry, strlen('storage/')), (string) $zip->getFromIndex($i));
                }
            }
        } finally {
            $zip->close();
        }

        return [
            'restored' => $name,
            'pre_restore_backup' => $pre['name'],
            'db_method' => $method,
        ];
    }

    /** Resolve + validate a backup name (no path traversal, ever). */
    public function pathFor(string $name): string
    {
        if (! preg_match('/^[A-Za-z0-9][A-Za-z0-9._-]*\.zip$/', $name) || str_contains($name, '..')) {
            throw new RuntimeException('Invalid backup name.');
        }

        return $this->directory().DIRECTORY_SEPARATOR.$name;
    }

    // ------------------------------------------------------------ create

    /** @return array{0: string, 1: string, 2: int|null} zip entry, method, table count */
    private function addDatabase(ZipArchive $zip): array
    {
        $connection = DB::connection();
        $driver = $connection->getDriverName();

        if ($driver === 'sqlite') {
            $dbPath = (string) $connection->getDatabaseName();
            if ($dbPath !== ':memory:' && is_file($dbPath)) {
                $zip->addFile($dbPath, 'database.sqlite');

                return ['database.sqlite', 'sqlite-file', null];
            }
        }

        if ($driver === 'pgsql' && $this->pgDumpAvailable()) {
            $sql = $this->runPgDump();
            if ($sql !== null && trim($sql) !== '') {
                $zip->addFromString('database.sql', $sql);

                return ['database.sql', 'pg_dump', null];
            }
        }

        // Portable fallback: every table as JSON rows.
        $tables = [];
        foreach ($this->tableNames() as $table) {
            $tables[$table] = DB::table($table)->get()->map(fn ($row) => (array) $row)->all();
        }
        $zip->addFromString('database.json', json_encode([
            'exported_at' => now()->toISOString(),
            'tables' => $tables,
        ], JSON_UNESCAPED_UNICODE));

        return ['database.json', 'pdo-json', count($tables)];
    }

    /** @return array{0: int, 1: string|null} files included, skip note */
    private function addFiles(ZipArchive $zip): array
    {
        $disk = Storage::disk((string) config('filesystems.default', 'local'));
        $paths = $disk->allFiles('files');

        $total = 0;
        foreach ($paths as $path) {
            $total += (int) $disk->size($path);
        }
        if ($total > self::MAX_FILES_BYTES) {
            return [0, 'Uploaded files skipped: the files tree is larger than 500 MB.'];
        }

        foreach ($paths as $path) {
            $zip->addFromString('storage/'.$path, (string) $disk->get($path));
        }

        return [count($paths), null];
    }

    // ----------------------------------------------------------- restore

    private function restoreFromJson(string $json): void
    {
        $data = json_decode($json, true);
        $tables = $data['tables'] ?? null;
        if (! is_array($tables)) {
            throw new RuntimeException('The backup database export is unreadable.');
        }

        $driver = DB::connection()->getDriverName();
        $this->foreignKeysOff($driver);
        try {
            DB::transaction(function () use ($tables) {
                // Dependency order matters even with FK checks off —
                // and the PRAGMA is a no-op when a transaction is
                // already open (e.g. under RefreshDatabase), where
                // cascadeOnDelete FKs would otherwise eat freshly
                // restored rows when a parent table is emptied later.
                // So: empty CHILDREN first, then refill PARENTS first.
                $ordered = array_values(array_filter(
                    $this->tablesInDependencyOrder(),
                    fn (string $table) => array_key_exists($table, $tables),
                ));
                // Any exported table the schema walk missed goes last.
                foreach (array_keys($tables) as $table) {
                    if (! in_array($table, $ordered, true)) {
                        $ordered[] = $table;
                    }
                }

                foreach (array_reverse($ordered) as $table) {
                    if ($this->tableExists($table)) {
                        DB::table($table)->delete();
                    }
                }
                foreach ($ordered as $table) {
                    if (! $this->tableExists($table)) {
                        continue;
                    }
                    foreach (array_chunk($tables[$table], 200) as $chunk) {
                        DB::table($table)->insert($chunk);
                    }
                }
            });
        } finally {
            $this->foreignKeysOn($driver);
        }
    }

    /**
     * All tables ordered parents-first (a table appears after every
     * table it references), derived from the live FK metadata.
     * Alphabetical fallback for drivers without a metadata query here,
     * and for any table caught in a reference cycle.
     *
     * @return array<int, string>
     */
    private function tablesInDependencyOrder(): array
    {
        $tables = $this->tableNames();
        $driver = DB::connection()->getDriverName();
        $references = array_fill_keys($tables, []);

        if ($driver === 'sqlite') {
            foreach ($tables as $table) {
                foreach (DB::select('PRAGMA foreign_key_list("'.$table.'")') as $fk) {
                    if (in_array($fk->table, $tables, true) && $fk->table !== $table) {
                        $references[$table][] = $fk->table;
                    }
                }
            }
        } elseif ($driver === 'pgsql') {
            $rows = DB::select(
                "SELECT kcu.table_name AS child, ccu.table_name AS parent
                 FROM information_schema.table_constraints tc
                 JOIN information_schema.key_column_usage kcu
                   ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
                 JOIN information_schema.constraint_column_usage ccu
                   ON tc.constraint_name = ccu.constraint_name AND tc.table_schema = ccu.table_schema
                 WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = 'public'"
            );
            foreach ($rows as $row) {
                if (isset($references[$row->child]) && in_array($row->parent, $tables, true) && $row->parent !== $row->child) {
                    $references[$row->child][] = $row->parent;
                }
            }
        }

        // Kahn's algorithm, alphabetical tie-break for determinism.
        $ordered = [];
        $remaining = $references;
        while ($remaining !== []) {
            $ready = [];
            foreach ($remaining as $table => $parents) {
                if (array_diff($parents, $ordered) === []) {
                    $ready[] = $table;
                }
            }
            if ($ready === []) {
                // Reference cycle: take the rest alphabetically.
                $ready = array_keys($remaining);
                sort($ready);
                $ordered = array_merge($ordered, $ready);
                break;
            }
            sort($ready);
            $pick = $ready[0];
            $ordered[] = $pick;
            unset($remaining[$pick]);
        }

        return $ordered;
    }

    private function restoreFromSqliteFile(ZipArchive $zip): void
    {
        $connection = DB::connection();
        if ($connection->getDriverName() !== 'sqlite') {
            throw new RuntimeException('A sqlite-file backup can only restore onto SQLite.');
        }
        $target = (string) $connection->getDatabaseName();
        if ($target === ':memory:' || $target === '') {
            throw new RuntimeException('A sqlite-file backup cannot restore onto an in-memory database.');
        }

        $temp = tempnam(sys_get_temp_dir(), 'okp-restore-');
        file_put_contents($temp, (string) $zip->getFromName('database.sqlite'));

        DB::disconnect();
        copy($temp, $target);
        unlink($temp);
        DB::reconnect();
    }

    private function restoreFromSql(string $sql): void
    {
        if (DB::connection()->getDriverName() !== 'pgsql') {
            throw new RuntimeException('A pg_dump backup can only restore onto PostgreSQL.');
        }
        DB::unprepared($sql);
    }

    // ------------------------------------------------------------ helpers

    /** @return array<int, string> */
    private function tableNames(): array
    {
        $driver = DB::connection()->getDriverName();

        if ($driver === 'sqlite') {
            return collect(DB::select(
                "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
            ))->pluck('name')->all();
        }

        if ($driver === 'pgsql') {
            return collect(DB::select(
                "SELECT tablename AS name FROM pg_catalog.pg_tables WHERE schemaname = 'public' ORDER BY tablename"
            ))->pluck('name')->all();
        }

        return collect(DB::select('SHOW TABLES'))->map(fn ($row) => array_values((array) $row)[0])->all();
    }

    private function tableExists(string $table): bool
    {
        return in_array($table, $this->tableNames(), true);
    }

    private function foreignKeysOff(string $driver): void
    {
        if ($driver === 'sqlite') {
            DB::statement('PRAGMA foreign_keys = OFF');
        } elseif ($driver === 'pgsql') {
            try {
                DB::statement('SET session_replication_role = replica');
            } catch (\Throwable) {
                // Needs elevated privileges on some hosts; inserts are
                // ordered by the export, so proceeding is acceptable.
            }
        }
    }

    private function foreignKeysOn(string $driver): void
    {
        if ($driver === 'sqlite') {
            DB::statement('PRAGMA foreign_keys = ON');
        } elseif ($driver === 'pgsql') {
            try {
                DB::statement('SET session_replication_role = DEFAULT');
            } catch (\Throwable) {
            }
        }
    }

    private function pgDumpAvailable(): bool
    {
        $out = [];
        $code = 1;
        exec('command -v pg_dump 2>/dev/null', $out, $code);

        return $code === 0 && $out !== [];
    }

    private function runPgDump(): ?string
    {
        $config = config('database.connections.pgsql');
        $file = tempnam(sys_get_temp_dir(), 'okp-dump-');
        $cmd = sprintf(
            'PGPASSWORD=%s pg_dump -h %s -p %s -U %s -d %s -f %s 2>/dev/null',
            escapeshellarg((string) ($config['password'] ?? '')),
            escapeshellarg((string) ($config['host'] ?? '127.0.0.1')),
            escapeshellarg((string) ($config['port'] ?? '5432')),
            escapeshellarg((string) ($config['username'] ?? 'postgres')),
            escapeshellarg((string) ($config['database'] ?? 'postgres')),
            escapeshellarg($file),
        );
        $code = 1;
        exec($cmd, $out, $code);
        $sql = $code === 0 && is_file($file) ? file_get_contents($file) : null;
        @unlink($file);

        return $sql === false ? null : $sql;
    }
}
