<?php

namespace App\Console\Commands;

use App\Models\AuditLog;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Storage;

/**
 * `php artisan audit:archive-yearly` — the 5-year retention rule
 * (AL-03). Audit rows are kept in the table for 5 years; anything older
 * is appended (as JSON lines, gzip-compressed) to
 * storage/app/audit-archives/audit-YYYY.json.gz — one file per year of
 * the rows' own timestamps — and then removed from the table.
 *
 * This command is the ONLY sanctioned way audit rows ever leave the
 * table, and the archive files keep them readable forever. Scheduled
 * yearly.
 */
class ArchiveAuditLogsCommand extends Command
{
    protected $signature = 'audit:archive-yearly';

    protected $description = 'Archive audit rows older than 5 years into yearly compressed files';

    public const RETENTION_YEARS = 5;

    public function handle(): int
    {
        $cutoff = now()->subYears(self::RETENTION_YEARS);
        $disk = Storage::disk('local');
        $total = 0;

        // Group the expired row ids by their own year, in PHP, so the
        // command behaves identically on SQLite and PostgreSQL.
        $idsByYear = [];
        AuditLog::where('created_at', '<', $cutoff)
            ->orderBy('id')
            ->select(['id', 'created_at'])
            ->chunk(1000, function ($rows) use (&$idsByYear) {
                foreach ($rows as $row) {
                    $idsByYear[$row->created_at->format('Y')][] = $row->id;
                }
            });

        foreach ($idsByYear as $year => $ids) {
            foreach (array_chunk($ids, 1000) as $chunkIds) {
                $rows = AuditLog::whereIn('id', $chunkIds)->orderBy('id')->get();

                $path = "audit-archives/audit-{$year}.json.gz";
                $existing = '';
                if ($disk->exists($path)) {
                    $decoded = gzdecode((string) $disk->get($path));
                    $existing = $decoded === false ? '' : $decoded;
                }

                $lines = $rows->map(fn (AuditLog $row) => json_encode([
                    'id' => $row->id,
                    'actor_id' => $row->actor_id,
                    'action' => $row->action,
                    'item_type' => $row->item_type,
                    'item_id' => $row->item_id,
                    'details' => $row->details,
                    'ip_address' => $row->ip_address,
                    'user_agent' => $row->user_agent,
                    'created_at' => $row->created_at?->toISOString(),
                ], JSON_UNESCAPED_UNICODE))->implode("\n");

                $disk->put($path, gzencode($existing.$lines."\n", 9));

                AuditLog::whereIn('id', $rows->pluck('id'))->delete();
                $total += $rows->count();
            }
        }

        $this->info("Archived {$total} audit row(s) older than ".self::RETENTION_YEARS.' years.');

        return self::SUCCESS;
    }
}
