<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Department;
use App\Models\Document;
use App\Models\HandoverTransfer;
use App\Models\Note;
use App\Models\Project;
use App\Models\StoredFile;
use App\Models\Tag;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\ActsAsUsers;
use Tests\TestCase;
use ZipArchive;

/**
 * Module 10 — the manager Overview: six cards, aggregates scoped to
 * the caller's departments, item titles shown only when the caller may
 * view the item (counts always include it), PDF + Excel export.
 */
class OverviewTest extends TestCase
{
    use RefreshDatabase;
    use ActsAsUsers;

    private Department $deptA;
    private Department $deptB;
    private User $admin;
    private User $km;
    private User $authorA;

    protected function setUp(): void
    {
        parent::setUp();

        $this->deptA = Department::factory()->create(['name' => 'القسم أ']);
        $this->deptB = Department::factory()->create(['name' => 'القسم ب']);

        $this->admin = User::factory()->admin()->create(['department_id' => $this->deptA->id]);
        // KM of department A, INTERNAL clearance (confidential titles hide).
        $this->km = User::factory()->knowledgeManager()->create([
            'department_id' => $this->deptA->id,
            'clearance' => User::CLEARANCE_INTERNAL,
        ]);
        $this->authorA = User::factory()->create(['department_id' => $this->deptA->id]);

        // Department A content: 2 notes, 1 available file, 3 documents.
        Note::factory()->count(2)->create(['department_id' => $this->deptA->id, 'owner_id' => $this->authorA->id]);
        StoredFile::factory()->create(['department_id' => $this->deptA->id, 'owner_id' => $this->authorA->id]);
        Document::factory()->approved()->create(['department_id' => $this->deptA->id, 'author_id' => $this->authorA->id]);
        $visibleDoc = Document::factory()->inReview()->create([
            'department_id' => $this->deptA->id, 'author_id' => $this->authorA->id,
            'title' => 'مستند ظاهر', 'submitted_at' => now()->subDays(3),
        ]);
        $secretDoc = Document::factory()->inReview()->create([
            'department_id' => $this->deptA->id, 'author_id' => $this->authorA->id,
            'title' => 'مستند سري', 'confidentiality_level' => User::CLEARANCE_CONFIDENTIAL,
            'submitted_at' => now()->subDays(5),
        ]);
        $this->visibleDocId = $visibleDoc->id;
        $this->secretDocId = $secretDoc->id;

        // Department B content — invisible to the KM of A. (Owners are
        // pinned so factories don't spawn stray departments.)
        $authorB = User::factory()->create(['department_id' => $this->deptB->id]);
        Note::factory()->count(3)->create(['department_id' => $this->deptB->id, 'owner_id' => $authorB->id]);
        Document::factory()->inReview()->create(['department_id' => $this->deptB->id, 'author_id' => $authorB->id]);

        // Tags + project activity in A.
        $tag = Tag::create(['name' => 'وسم نشط']);
        Note::where('department_id', $this->deptA->id)->get()
            ->each(fn (Note $note) => $note->tags()->attach($tag));
        $project = Project::create([
            'name' => 'مشروع أ', 'department_id' => $this->deptA->id, 'owner_id' => $this->authorA->id,
        ]);
        Note::where('department_id', $this->deptA->id)->update(['project_id' => $project->id]);

        // This month's audit activity by the author (3 actions).
        foreach (['note.created', 'note.version_saved', 'file.uploaded'] as $action) {
            AuditLog::create([
                'actor_id' => $this->authorA->id, 'action' => $action,
                'item_type' => 'note', 'created_at' => now(),
            ]);
        }

        // Archived files: one this month (internal), one this month
        // (confidential — name hidden for the KM), one LAST month.
        StoredFile::factory()->create([
            'department_id' => $this->deptA->id, 'owner_id' => $this->authorA->id,
            'state' => StoredFile::STATE_ARCHIVED,
            'archived_at' => now(), 'original_name' => 'archived-a.txt',
        ]);
        StoredFile::factory()->create([
            'department_id' => $this->deptA->id, 'owner_id' => $this->authorA->id,
            'state' => StoredFile::STATE_ARCHIVED,
            'archived_at' => now(), 'original_name' => 'secret-a.txt',
            'confidentiality_level' => User::CLEARANCE_CONFIDENTIAL,
        ]);
        StoredFile::factory()->create([
            'department_id' => $this->deptA->id, 'owner_id' => $this->authorA->id,
            'state' => StoredFile::STATE_ARCHIVED,
            'archived_at' => now()->subMonth(), 'original_name' => 'old-a.txt',
        ]);

        // Ongoing handover: the departing user transferred one note but
        // still owns another → the handover is still ongoing.
        $departing = User::factory()->create(['department_id' => $this->deptA->id]);
        Note::factory()->create(['department_id' => $this->deptA->id, 'owner_id' => $departing->id]);
        HandoverTransfer::create([
            'from_user_id' => $departing->id, 'to_user_id' => $this->authorA->id,
            'transferred_by' => $this->admin->id, 'item_type' => 'note',
            'item_id' => 999, 'item_title' => 'ملاحظة سُلّمت',
        ]);
        $this->departingId = $departing->id;
    }

    private int $visibleDocId;
    private int $secretDocId;
    private int $departingId;

    public function test_contributor_cannot_view_overview(): void
    {
        $this->asUser($this->authorA);
        $this->getJson('/api/overview')->assertForbidden();
        $this->getJson('/api/overview/export?format=pdf')->assertForbidden();
    }

    public function test_km_cards_are_scoped_to_own_departments(): void
    {
        $this->asUser($this->km);
        $response = $this->getJson('/api/overview')->assertOk();
        $data = $response->json('data');

        // Card 1: only department A appears, with A's numbers.
        $this->assertCount(1, $data['content_by_department']);
        $card = $data['content_by_department'][0];
        $this->assertSame($this->deptA->id, $card['department_id']);
        $this->assertSame(3, $card['notes']); // 2 + the departing user's remaining note
        $this->assertSame(4, $card['files']); // 1 available + 3 archived
        $this->assertSame(3, $card['documents']);

        // Card 2: A's two in-review documents; B's is absent.
        $this->assertSame(2, $data['documents_in_review']['count']);

        // Card 4: the tag + project of A.
        $this->assertSame('وسم نشط', $data['most_active_tags_projects']['tags'][0]['name']);
        $this->assertSame(2, $data['most_active_tags_projects']['tags'][0]['count']);
        $this->assertSame('مشروع أ', $data['most_active_tags_projects']['projects'][0]['name']);

        // Card 5: the author leads with 3 actions; names only.
        $this->assertSame($this->authorA->full_name, $data['most_active_users'][0]['full_name']);
        $this->assertSame(3, $data['most_active_users'][0]['actions']);

        // Card 6: two files archived this month in A.
        $this->assertSame(2, $data['files_archived_this_month']['count']);

        // Card 3: one ongoing handover, 1 transferred / 1 remaining, 1 transfer in 30 days.
        $this->assertSame(1, $data['ongoing_handovers']['count']);
        $this->assertSame(1, $data['ongoing_handovers']['transfers_last_30_days']);
        $ongoing = $data['ongoing_handovers']['items'][0];
        $this->assertSame($this->departingId, $ongoing['user_id']);
        $this->assertSame(1, $ongoing['transferred_items']);
        $this->assertSame(1, $ongoing['remaining_items']);
    }

    public function test_confidential_titles_are_hidden_but_counted(): void
    {
        $this->asUser($this->km);
        $items = collect($this->getJson('/api/overview')->json('data.documents_in_review.items'));

        $visible = $items->firstWhere('id', $this->visibleDocId);
        $this->assertSame('مستند ظاهر', $visible['title']);
        $this->assertFalse($visible['title_hidden']);
        $this->assertSame(3, $visible['days_waiting']);

        $secret = $items->firstWhere('id', $this->secretDocId);
        $this->assertNull($secret['title']);
        $this->assertTrue($secret['title_hidden']);
        $this->assertSame(5, $secret['days_waiting']);

        $archived = collect($this->getJson('/api/overview')->json('data.files_archived_this_month.items'));
        $this->assertSame('archived-a.txt', $archived->firstWhere('name_hidden', false)['name']);
        $this->assertNull($archived->firstWhere('name_hidden', true)['name']);
    }

    public function test_admin_sees_all_departments(): void
    {
        $this->asUser($this->admin);
        $data = $this->getJson('/api/overview')->assertOk()->json('data');

        $this->assertCount(2, $data['content_by_department']);
        $this->assertSame(3, $data['documents_in_review']['count']);
        // The admin has confidential clearance: the secret title shows.
        $secret = collect($data['documents_in_review']['items'])->firstWhere('id', $this->secretDocId);
        $this->assertSame('مستند سري', $secret['title']);
    }

    public function test_export_pdf_and_xlsx_are_real_files(): void
    {
        $this->asUser($this->km);

        $pdf = $this->get('/api/overview/export?format=pdf');
        $pdf->assertOk();
        $this->assertStringStartsWith('%PDF', $pdf->getContent());

        $xlsx = $this->get('/api/overview/export?format=xlsx');
        $xlsx->assertOk();
        $this->assertStringContainsString(
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            (string) $xlsx->headers->get('content-type'),
        );

        // A real .xlsx is a zip with a workbook inside.
        $file = $xlsx->baseResponse->getFile()->getPathname();
        $this->assertStringStartsWith('PK', (string) file_get_contents($file, false, null, 0, 2));
        $zip = new ZipArchive();
        $this->assertTrue($zip->open($file));
        $this->assertNotFalse($zip->locateName('xl/workbook.xml'));
        $zip->close();

        $this->getJson('/api/overview/export?format=docx')->assertStatus(422);
    }
}
