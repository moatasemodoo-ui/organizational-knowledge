<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Department;
use App\Models\Note;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\Support\ActsAsUsers;
use Tests\TestCase;

/**
 * Module 11 (SC-05) — backups: create → list → restore round trip on
 * SQLite (in-memory here, so the portable PDO-JSON dump is the method
 * under test), restore needs explicit confirmation, every action is
 * audited, Admin only.
 */
class BackupTest extends TestCase
{
    use RefreshDatabase;
    use ActsAsUsers;

    private User $admin;
    private User $contributor;

    protected function setUp(): void
    {
        parent::setUp();

        $dept = Department::factory()->create();
        $this->admin = User::factory()->admin()->create(['department_id' => $dept->id]);
        $this->contributor = User::factory()->create(['department_id' => $dept->id]);
    }

    public function test_create_list_restore_round_trip(): void
    {
        $note = Note::factory()->create([
            'title' => 'ملاحظة النسخة الاحتياطية',
            'owner_id' => $this->contributor->id,
            'department_id' => $this->contributor->department_id,
        ]);

        $this->asUser($this->admin);
        $created = $this->postJson('/api/settings/backups')->assertStatus(201);
        $name = $created->json('data.name');
        $this->assertStringEndsWith('.zip', $name);
        // In-memory SQLite cannot be copied as a file → PDO JSON ran.
        $this->assertSame('pdo-json', $created->json('data.manifest.db_method'));
        Storage::disk('local')->assertExists('backups/'.$name);

        $this->getJson('/api/settings/backups')->assertOk()
            ->assertJsonPath('data.0.name', $name);

        // Creation is audited (checked now — a later restore replaces
        // the audit table too; this row then survives only inside the
        // pre-restore backup, which is exactly what that backup is for).
        $this->assertTrue(AuditLog::where('action', 'backup.created')->exists());

        // The note disappears…
        $note->delete();
        $this->assertDatabaseMissing('notes', ['id' => $note->id]);

        // …restore demands confirmation first…
        $this->postJson("/api/settings/backups/{$name}/restore", [])
            ->assertStatus(422)->assertJsonPath('code', 'confirmation_required');
        $this->assertDatabaseMissing('notes', ['id' => $note->id]);

        // …and a non-whitespace reason (1-500 chars)…
        $this->postJson("/api/settings/backups/{$name}/restore", ['confirm' => true, 'reason' => '   '])
            ->assertStatus(422)->assertJsonPath('code', 'reason_required');
        $this->assertDatabaseMissing('notes', ['id' => $note->id]);

        // …and with confirmation + reason the note is back.
        $this->postJson("/api/settings/backups/{$name}/restore", [
            'confirm' => true,
            'reason' => 'Recover deleted note from verified snapshot',
        ])->assertOk()->assertJsonPath('data.db_method', 'pdo-json');
        $this->assertDatabaseHas('notes', ['id' => $note->id, 'title' => 'ملاحظة النسخة الاحتياطية']);

        // A pre-restore safety backup was taken too.
        $names = collect($this->getJson('/api/settings/backups')->json('data'))->pluck('name');
        $this->assertTrue($names->contains(fn ($n) => str_starts_with($n, 'pre-restore-')));

        // The restore itself is audited in the restored database with its reason.
        $restoreAudit = AuditLog::where('action', 'backup.restored')->latest('id')->first();
        $this->assertNotNull($restoreAudit);
        $this->assertSame('Recover deleted note from verified snapshot', $restoreAudit->details['reason'] ?? null);
        $this->assertSame('success', $restoreAudit->details['outcome'] ?? null);
    }

    public function test_manifest_less_backup_does_not_sort_above_newer_backups(): void
    {
        // Regression: a backup without a manifest used to fall back to
        // a local-offset date string ('16:45+03:00'), which compares
        // greater than a newer backup's UTC string ('15:20Z') and so
        // sorted above it. The list must order by absolute time.
        $this->asUser($this->admin);
        $name = $this->postJson('/api/settings/backups')->assertStatus(201)->json('data.name');

        $stale = 'backup-20200101-000000.zip';
        $stalePath = Storage::disk('local')->path('backups/'.$stale);
        try {
            $zip = new \ZipArchive();
            $zip->open($stalePath, \ZipArchive::CREATE | \ZipArchive::OVERWRITE);
            $zip->addFromString('database.sqlite', 'stale');
            $zip->close();
            // One hour ago in absolute time — but as a local string
            // its hour is still later than the new backup's UTC hour.
            touch($stalePath, time() - 3600);

            $this->getJson('/api/settings/backups')->assertOk()
                ->assertJsonPath('data.0.name', $name);
        } finally {
            @unlink($stalePath);
        }
    }

    public function test_delete_removes_the_backup(): void
    {
        $this->asUser($this->admin);
        $name = $this->postJson('/api/settings/backups')->assertStatus(201)->json('data.name');

        $this->deleteJson("/api/settings/backups/{$name}")->assertOk();
        Storage::disk('local')->assertMissing('backups/'.$name);
        $this->assertTrue(AuditLog::where('action', 'backup.deleted')->exists());

        $this->deleteJson("/api/settings/backups/{$name}")->assertStatus(404);
    }

    public function test_backups_are_admin_only(): void
    {
        $this->asUser($this->contributor);
        $this->getJson('/api/settings/backups')->assertForbidden();
        $this->postJson('/api/settings/backups')->assertForbidden();
    }

    public function test_path_traversal_names_are_refused(): void
    {
        $this->asUser($this->admin);
        // ".." inside a name is refused by the service, never resolved.
        $this->postJson('/api/settings/backups/foo..zip/restore', ['confirm' => true, 'reason' => 'Traversal check'])
            ->assertStatus(422)->assertJsonPath('code', 'restore_failed');
        // A well-formed but missing backup is refused too.
        $this->postJson('/api/settings/backups/backup-19990101-000000.zip/restore', ['confirm' => true, 'reason' => 'Missing check'])
            ->assertStatus(422)->assertJsonPath('code', 'restore_failed');
        $this->assertTrue(AuditLog::where('action', 'backup.restore_failed')->exists());
    }
}
