<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Department;
use App\Models\StoredFile;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\Support\ActsAsUsers;
use Tests\TestCase;

/**
 * Module 3 — Files: upload + ClamAV scan (against a fake clamd socket
 * server speaking the real INSTREAM protocol), the 5 states, same-name
 * conflicts, whole-folder archive, trash/purge, audited downloads.
 */
class FileTest extends TestCase
{
    use RefreshDatabase;
    use ActsAsUsers;

    private const FAKE_CLAMD_PORT = 13310;

    /** @var resource|null */
    private static $clamdProcess = null;

    private Department $dept;
    private Department $other;
    private User $km;
    private User $contributor;
    private User $viewer;
    private User $outsider;

    public static function setUpBeforeClass(): void
    {
        parent::setUpBeforeClass();
        $script = __DIR__.'/../Support/FakeClamdServer.php';
        self::$clamdProcess = proc_open(
            [PHP_BINARY, $script, (string) self::FAKE_CLAMD_PORT],
            [['pipe', 'r'], ['pipe', 'w'], ['pipe', 'w']],
            $pipes,
        );
        // Wait until the server prints READY.
        $deadline = microtime(true) + 10;
        while (microtime(true) < $deadline) {
            $line = fgets($pipes[1]);
            if ($line !== false && str_contains($line, 'READY')) {
                break;
            }
        }
    }

    public static function tearDownAfterClass(): void
    {
        if (is_resource(self::$clamdProcess)) {
            proc_terminate(self::$clamdProcess);
            proc_close(self::$clamdProcess);
            self::$clamdProcess = null;
        }
        parent::tearDownAfterClass();
    }

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('local');
        config([
            'filesystems.default' => 'local',
            'files.scan_required' => true,
            'files.clamav_host' => '127.0.0.1',
            'files.clamav_port' => self::FAKE_CLAMD_PORT,
        ]);

        $this->dept = Department::factory()->create(['name' => 'القسم']);
        $this->other = Department::factory()->create(['name' => 'قسم آخر']);
        $this->km = $this->user(User::ROLE_KNOWLEDGE_MANAGER, $this->dept, User::CLEARANCE_CONFIDENTIAL);
        $this->contributor = $this->user(User::ROLE_CONTRIBUTOR, $this->dept, User::CLEARANCE_INTERNAL);
        $this->viewer = $this->user(User::ROLE_VIEWER, $this->dept, User::CLEARANCE_PUBLIC);
        $this->outsider = $this->user(User::ROLE_CONTRIBUTOR, $this->other, User::CLEARANCE_CONFIDENTIAL);
    }

    private function user(string $role, Department $dept, string $clearance): User
    {
        return User::factory()->create([
            'role' => $role,
            'department_id' => $dept->id,
            'clearance' => $clearance,
            'password' => 'password123',
        ]);
    }

    private function upload(User $as, string $name = 'report.txt', string $contents = 'clean contents', array $extra = []): \Illuminate\Testing\TestResponse
    {
        $this->asUser($as);

        return $this->postJson('/api/files', array_merge([
            'file' => UploadedFile::fake()->createWithContent($name, $contents),
            'department_id' => $this->dept->id,
        ], $extra));
    }

    public function test_clean_upload_becomes_available_after_scan(): void
    {
        $response = $this->upload($this->contributor);
        $response->assertCreated()->assertJsonPath('data.state', 'available')
            ->assertJsonPath('data.preview_class', 'preview');

        $file = StoredFile::first();
        Storage::disk('local')->assertExists($file->storagePath());
    }

    public function test_infected_upload_is_rejected_and_removed(): void
    {
        $eicar = 'X5O!P%@AP[4\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';
        $response = $this->upload($this->contributor, 'evil.txt', $eicar);
        $response->assertUnprocessable()->assertJsonPath('code', 'file_infected');

        $this->assertSame(0, StoredFile::count());
        $this->assertSame([], Storage::disk('local')->allFiles('files'));
    }

    public function test_blocked_extension_is_rejected(): void
    {
        $response = $this->upload($this->contributor, 'setup.exe', 'MZ');
        $response->assertUnprocessable()->assertJsonPath('code', 'blocked_extension');
        $this->assertSame(0, StoredFile::count());
    }

    public function test_oversized_upload_is_rejected(): void
    {
        config(['files.max_mb' => 1]);
        $big = str_repeat('a', 1025 * 1024);
        $response = $this->upload($this->contributor, 'big.txt', $big);
        $response->assertUnprocessable();
        $this->assertSame(0, StoredFile::count());
    }

    public function test_file_stays_checking_when_scan_is_unavailable(): void
    {
        config(['files.clamav_port' => 13999]); // nothing listens there
        $response = $this->upload($this->contributor);
        $response->assertCreated()->assertJsonPath('data.state', 'checking');
    }

    public function test_scan_can_be_bypassed_only_when_config_disables_it(): void
    {
        config(['files.scan_required' => false, 'files.clamav_port' => 13999]);
        $response = $this->upload($this->contributor);
        $response->assertCreated()->assertJsonPath('data.state', 'available');
    }

    public function test_same_name_without_decision_conflicts_then_replace_keeps_previous_version(): void
    {
        $this->upload($this->contributor, 'a.txt', 'first')->assertCreated();

        $this->upload($this->contributor, 'a.txt', 'second')
            ->assertStatus(409)->assertJsonPath('code', 'name_conflict');

        $response = $this->upload($this->contributor, 'a.txt', 'second', ['conflict' => 'replace']);
        $response->assertCreated()->assertJsonPath('data.state', 'available');

        $file = StoredFile::first();
        $this->assertSame(1, $file->versions()->count());
        $this->assertSame('second', Storage::disk('local')->get($file->storagePath()));
        $oldVersion = $file->versions()->first();
        $this->assertSame('first', Storage::disk('local')->get($oldVersion->storagePath()));
    }

    public function test_keep_both_saves_second_copy_with_numbered_name(): void
    {
        $this->upload($this->contributor, 'a.txt', 'first')->assertCreated();
        $response = $this->upload($this->contributor, 'a.txt', 'second', ['conflict' => 'keep_both']);
        $response->assertCreated()->assertJsonPath('data.original_name', 'a (2).txt');
        $this->assertSame(2, StoredFile::count());
    }

    public function test_folder_archive_and_unarchive_by_km_only(): void
    {
        $this->upload($this->contributor, 'a.txt', 'x', ['folder_path' => 'projects/2026'])->assertCreated();
        $this->upload($this->contributor, 'b.txt', 'y', ['folder_path' => 'projects/2026'])->assertCreated();

        $this->asUser($this->contributor);
        $this->postJson('/api/files/archive-folder', [
            'department_id' => $this->dept->id, 'folder_path' => 'projects/2026', 'archive' => true,
        ])->assertForbidden();

        $this->asUser($this->km);
        $this->postJson('/api/files/archive-folder', [
            'department_id' => $this->dept->id, 'folder_path' => 'projects/2026', 'archive' => true,
        ])->assertOk()->assertJsonPath('data.files_affected', 2);
        $this->assertSame(2, StoredFile::where('state', 'archived')->count());

        $this->postJson('/api/files/archive-folder', [
            'department_id' => $this->dept->id, 'folder_path' => 'projects/2026', 'archive' => false,
        ])->assertOk();
        $this->assertSame(2, StoredFile::where('state', 'available')->count());
    }

    public function test_trash_restore_and_purge(): void
    {
        $id = $this->upload($this->contributor)->json('data.id');

        $this->asUser($this->contributor);
        $this->postJson("/api/files/{$id}/trash")->assertOk()
            ->assertJsonPath('data.state', 'trashed');
        $this->getJson('/api/files?state=trashed')->assertJsonCount(1, 'data');

        $this->postJson("/api/files/{$id}/restore")->assertOk()
            ->assertJsonPath('data.state', 'available');

        $this->postJson("/api/files/{$id}/trash")->assertOk();
        $file = StoredFile::find($id);
        $path = $file->storagePath();
        $this->postJson("/api/files/{$id}/purge")->assertOk()
            ->assertJsonPath('data.state', 'purged');
        Storage::disk('local')->assertMissing($path);
    }

    public function test_purge_expired_command_removes_old_trash(): void
    {
        $id = $this->upload($this->contributor)->json('data.id');
        $this->asUser($this->contributor);
        $this->postJson("/api/files/{$id}/trash")->assertOk();
        StoredFile::find($id)->update(['trashed_at' => now()->subDays(31)]);

        $this->artisan('files:purge-expired')->assertExitCode(0);
        $this->assertSame('purged', StoredFile::find($id)->state);
    }

    public function test_confidential_download_is_audited(): void
    {
        $id = $this->upload($this->km, 'secret.txt', 'top secret', [
            'confidentiality_level' => User::CLEARANCE_CONFIDENTIAL,
        ])->json('data.id');

        $this->asUser($this->km);
        $this->get("/api/files/{$id}/download")->assertOk();
        $this->assertTrue(AuditLog::where('action', 'file.downloaded')->where('item_id', $id)->exists());

        // A non-confidential download is not audited.
        $publicId = $this->upload($this->contributor, 'plain.txt', 'plain', [
            'confidentiality_level' => User::CLEARANCE_PUBLIC,
        ])->json('data.id');
        $this->asUser($this->contributor);
        $this->get("/api/files/{$publicId}/download")->assertOk();
        $this->assertFalse(AuditLog::where('action', 'file.downloaded')->where('item_id', $publicId)->exists());
    }

    public function test_download_denied_for_outsider_and_low_clearance(): void
    {
        $id = $this->upload($this->contributor, 'internal.txt', 'internal stuff')->json('data.id');

        $this->asUser($this->outsider);
        $this->get("/api/files/{$id}/download")->assertNotFound();

        // The viewer (public clearance) cannot download an internal file.
        $this->asUser($this->viewer);
        $this->get("/api/files/{$id}/download")->assertNotFound();
        $this->getJson('/api/files')->assertJsonCount(0, 'data');
    }

    public function test_viewer_cannot_upload(): void
    {
        $this->upload($this->viewer)->assertForbidden();
    }

    public function test_upload_to_foreign_department_is_forbidden(): void
    {
        $this->asUser($this->contributor);
        $this->postJson('/api/files', [
            'file' => UploadedFile::fake()->createWithContent('x.txt', 'x'),
            'department_id' => $this->other->id,
        ])->assertForbidden();
    }

    public function test_empty_sanitized_filename_is_rejected_and_image_stores_under_uuid(): void
    {
        $this->upload($this->contributor, '...', 'pngbytes')
            ->assertUnprocessable()
            ->assertJsonPath('code', 'invalid_file_name');

        $response = $this->upload($this->contributor, 'photo.png', "\x89PNG\r\n\x1a\nclean", [
            'category' => 'image',
        ]);
        $response->assertCreated()
            ->assertJsonPath('data.state', 'available')
            ->assertJsonPath('data.preview_class', 'preview')
            ->assertJsonPath('data.original_name', 'photo.png');

        $file = StoredFile::first();
        $this->assertNotSame('photo.png', $file->stored_name);
        $this->assertMatchesRegularExpression('/^[0-9a-f-]{36}\.png$/', $file->stored_name);
        Storage::disk('local')->assertExists($file->storagePath());
    }
}
