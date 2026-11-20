<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Storage;
use Tests\Support\ActsAsUsers;
use Tests\TestCase;

/**
 * Module 7 — the audit viewer: Admin/KM only, filters, CSV export,
 * and the 5-year retention archive command. The log itself only ever
 * holds change-events (written by AuditService across all phases).
 */
class AuditLogTest extends TestCase
{
    use RefreshDatabase;
    use ActsAsUsers;

    private User $admin;
    private User $km;
    private User $contributor;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::factory()->admin()->create();
        $this->km = User::factory()->knowledgeManager()->create();
        $this->contributor = User::factory()->create();

        AuditLog::create([
            'actor_id' => $this->contributor->id, 'action' => 'note.created',
            'item_type' => 'note', 'item_id' => 5,
            'details' => ['title' => 'ملاحظة أولى'], 'created_at' => now()->subDays(2),
        ]);
        AuditLog::create([
            'actor_id' => $this->admin->id, 'action' => 'user.created',
            'item_type' => 'user', 'item_id' => $this->contributor->id,
            'details' => ['username' => 'x1'], 'created_at' => now()->subDay(),
        ]);
        AuditLog::create([
            'actor_id' => $this->contributor->id, 'action' => 'file.uploaded',
            'item_type' => 'file', 'item_id' => 9, 'created_at' => now(),
        ]);
    }

    public function test_admin_and_km_may_view_but_others_may_not(): void
    {
        $this->asUser($this->contributor);
        $this->getJson('/api/audit-logs')->assertForbidden();
        $this->getJson('/api/audit-logs/export')->assertForbidden();

        $this->asUser($this->km);
        $this->getJson('/api/audit-logs')->assertOk()->assertJsonPath('meta.total', 3);

        $this->asUser($this->admin);
        $response = $this->getJson('/api/audit-logs')->assertOk();
        // Newest first + title snapshot from details.
        $response->assertJsonPath('data.0.action', 'file.uploaded');
        $first = collect($response->json('data'))->firstWhere('action', 'note.created');
        $this->assertSame('ملاحظة أولى', $first['item_title']);
        $this->assertSame($this->contributor->full_name, $first['actor_name']);
    }

    public function test_filters_narrow_the_list(): void
    {
        $this->asUser($this->admin);

        $this->getJson('/api/audit-logs?action=note.created')
            ->assertOk()->assertJsonPath('meta.total', 1);
        $this->getJson('/api/audit-logs?item_type=user')
            ->assertOk()->assertJsonPath('meta.total', 1);
        $this->getJson('/api/audit-logs?item_type=note&item_id=5')
            ->assertOk()->assertJsonPath('meta.total', 1);
        $this->getJson('/api/audit-logs?actor_id='.$this->contributor->id)
            ->assertOk()->assertJsonPath('meta.total', 2);
        $this->getJson('/api/audit-logs?from='.now()->subHours(12)->toDateString())
            ->assertOk()->assertJsonPath('meta.total', 1);
        $this->getJson('/api/audit-logs?to='.now()->subDays(3)->toDateString())
            ->assertOk()->assertJsonPath('meta.total', 0);
    }

    public function test_csv_export_contains_the_filtered_rows(): void
    {
        $this->asUser($this->admin);
        $response = $this->get('/api/audit-logs/export?action=note.created');
        $response->assertOk();
        $response->assertHeader('content-type', 'text/csv; charset=UTF-8');

        $csv = $response->streamedContent();
        $this->assertStringContainsString('note.created', $csv);
        $this->assertStringContainsString('ملاحظة أولى', $csv);
        $this->assertStringNotContainsString('user.created', $csv);
    }

    public function test_yearly_archive_moves_only_rows_older_than_five_years(): void
    {
        Storage::fake('local');

        $old = AuditLog::create([
            'actor_id' => $this->admin->id, 'action' => 'note.created',
            'item_type' => 'note', 'item_id' => 77,
            'details' => ['title' => 'قديمة'], 'created_at' => now()->subYears(6),
        ]);
        $edge = AuditLog::create([
            'actor_id' => $this->admin->id, 'action' => 'note.created',
            'item_type' => 'note', 'item_id' => 78,
            'created_at' => now()->subYears(4),
        ]);

        Artisan::call('audit:archive-yearly');

        $this->assertDatabaseMissing('audit_logs', ['id' => $old->id]);
        $this->assertDatabaseHas('audit_logs', ['id' => $edge->id]);
        // 3 setUp rows + the 4-year-old row remain; only the 6-year-old left.
        $this->assertSame(4, AuditLog::count());

        $year = now()->subYears(6)->format('Y');
        $path = "audit-archives/audit-{$year}.json.gz";
        Storage::disk('local')->assertExists($path);
        $contents = gzdecode((string) Storage::disk('local')->get($path));
        $this->assertStringContainsString('قديمة', $contents);
        $this->assertStringContainsString('"item_id":77', $contents);
    }
}
