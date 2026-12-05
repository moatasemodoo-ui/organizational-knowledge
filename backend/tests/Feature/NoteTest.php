<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\Note;
use App\Models\NoteDraft;
use App\Models\Project;
use App\Models\StoredFile;
use App\Models\User;
use Database\Seeders\TemplateSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\Support\ActsAsUsers;
use Tests\TestCase;

/**
 * Module 2 — Notes: titles + aliases, drafts (single-row upsert),
 * versions (explicit only), restore, templates, export link privacy,
 * and can() denials per role / department / clearance.
 */
class NoteTest extends TestCase
{
    use RefreshDatabase;
    use ActsAsUsers;

    private Department $root;
    private Department $child;
    private Department $other;
    private User $km;
    private User $contributor;
    private User $viewer;
    private User $outsider;

    protected function setUp(): void
    {
        parent::setUp();

        $this->root = Department::factory()->create(['name' => 'الإدارة العامة']);
        $this->child = Department::factory()->create(['name' => 'الشؤون الإدارية', 'parent_id' => $this->root->id]);
        $this->other = Department::factory()->create(['name' => 'قسم آخر']);

        $this->km = $this->user(User::ROLE_KNOWLEDGE_MANAGER, $this->root, User::CLEARANCE_CONFIDENTIAL);
        $this->contributor = $this->user(User::ROLE_CONTRIBUTOR, $this->child, User::CLEARANCE_INTERNAL);
        $this->viewer = $this->user(User::ROLE_VIEWER, $this->child, User::CLEARANCE_PUBLIC);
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

    private function doc(string $text): array
    {
        return ['type' => 'doc', 'content' => [
            ['type' => 'paragraph', 'content' => [['type' => 'text', 'text' => $text]]],
        ]];
    }

    private function createNote(User $as, array $overrides = []): \Illuminate\Testing\TestResponse
    {
        $this->asUser($as);

        return $this->postJson('/api/notes', array_merge([
            'title' => 'ملاحظة تجريبية',
            'department_id' => $this->child->id,
            'content' => $this->doc('المحتوى الأول'),
        ], $overrides));
    }

    public function test_contributor_creates_note_with_first_version(): void
    {
        $response = $this->createNote($this->contributor);
        $response->assertCreated()->assertJsonPath('data.title', 'ملاحظة تجريبية');

        $note = Note::first();
        $this->assertSame(1, $note->versions()->count());
        $this->assertSame('المحتوى الأول', $note->plain_text);
    }

    public function test_viewer_cannot_create_note(): void
    {
        $this->createNote($this->viewer)->assertForbidden();
    }

    public function test_title_must_be_unique_per_department_case_insensitive(): void
    {
        $this->createNote($this->contributor, ['title' => 'Report'])->assertCreated();

        $response = $this->createNote($this->contributor, ['title' => 'report']);
        $response->assertStatus(409)
            ->assertJsonPath('code', 'title_taken')
            ->assertJsonPath('suggested_title', 'report (2)');

        // The same title in ANOTHER department is fine.
        $this->createNote($this->outsider, ['title' => 'Report', 'department_id' => $this->other->id])->assertCreated();
    }

    public function test_rename_saves_alias_and_alias_blocks_new_titles(): void
    {
        $id = $this->createNote($this->contributor, ['title' => 'العنوان القديم'])->json('data.id');

        $this->asUser($this->contributor);
        $this->putJson("/api/notes/{$id}", ['title' => 'العنوان الجديد'])->assertOk();

        $note = Note::find($id);
        $this->assertSame(['العنوان القديم'], $note->aliases->pluck('title')->all());

        // A new note may not take the old title — it is an alias now.
        $this->createNote($this->contributor, ['title' => 'العنوان القديم'])->assertStatus(409);
    }

    public function test_link_survives_rename_and_export_shows_new_title(): void
    {
        $targetId = $this->createNote($this->contributor, ['title' => 'الهدف'])->json('data.id');

        $linkedDoc = ['type' => 'doc', 'content' => [
            ['type' => 'paragraph', 'content' => [
                ['type' => 'text', 'text' => 'راجع '],
                ['type' => 'noteLink', 'attrs' => ['noteId' => $targetId, 'title' => 'الهدف']],
            ]],
        ]];
        $linkerId = $this->createNote($this->contributor, ['title' => 'الرابطة', 'content' => $linkedDoc])->json('data.id');

        $this->asUser($this->contributor);
        $this->putJson("/api/notes/{$targetId}", ['title' => 'الهدف الجديد'])->assertOk();

        $response = $this->get("/api/notes/{$linkerId}/export?format=md");
        $response->assertOk();
        $this->assertStringContainsString('الهدف الجديد', $response->getContent());
    }

    public function test_export_hides_unauthorized_links(): void
    {
        $secretId = $this->createNote($this->km, [
            'title' => 'وثيقة سرية',
            'department_id' => $this->root->id,
            'confidentiality_level' => User::CLEARANCE_CONFIDENTIAL,
        ])->json('data.id');

        $linkedDoc = ['type' => 'doc', 'content' => [
            ['type' => 'paragraph', 'content' => [
                ['type' => 'noteLink', 'attrs' => ['noteId' => $secretId, 'title' => 'وثيقة سرية']],
            ]],
        ]];
        $linkerId = $this->createNote($this->contributor, ['title' => 'ملاحظة عادية', 'content' => $linkedDoc])->json('data.id');

        // The contributor (internal clearance) exports: the confidential
        // target must render as the generic "not available".
        $this->asUser($this->contributor);
        $response = $this->get("/api/notes/{$linkerId}/export?format=md");
        $this->assertStringContainsString('غير متاح', $response->getContent());
        $this->assertStringNotContainsString('وثيقة سرية', $response->getContent());

        // The KM (confidential clearance, parent department) sees the title.
        $this->asUser($this->km);
        $response = $this->get("/api/notes/{$linkerId}/export?format=md");
        $this->assertStringContainsString('وثيقة سرية', $response->getContent());
    }

    public function test_export_html_returns_standalone_html_and_hides_unauthorized_links(): void
    {
        $secretId = $this->createNote($this->km, [
            'title' => 'وثيقة سرية جدا',
            'department_id' => $this->root->id,
            'confidentiality_level' => User::CLEARANCE_CONFIDENTIAL,
        ])->json('data.id');

        $linkedDoc = ['type' => 'doc', 'content' => [
            ['type' => 'paragraph', 'content' => [
                ['type' => 'text', 'text' => 'نص تجريبي '],
                ['type' => 'noteLink', 'attrs' => ['noteId' => $secretId, 'title' => 'وثيقة سرية جدا']],
            ]],
        ]];
        $linkerId = $this->createNote($this->contributor, ['title' => 'ملاحظة HTML', 'content' => $linkedDoc])->json('data.id');

        $this->asUser($this->contributor);
        $response = $this->get("/api/notes/{$linkerId}/export?format=html");
        $response->assertOk()->assertHeader('Content-Type', 'text/html; charset=UTF-8');
        $body = $response->getContent();
        $this->assertStringContainsString('<!DOCTYPE html>', $body);
        $this->assertStringContainsString('<h1>ملاحظة HTML</h1>', $body);
        $this->assertStringContainsString('غير متاح', $body);
        $this->assertStringNotContainsString('وثيقة سرية جدا', $body);
    }

    public function test_draft_upsert_is_a_single_row_and_never_a_version(): void
    {
        $id = $this->createNote($this->contributor)->json('data.id');

        $this->asUser($this->contributor);
        $this->putJson("/api/notes/{$id}/draft", ['content' => $this->doc('مسودة ١')])->assertOk();
        $this->putJson("/api/notes/{$id}/draft", ['content' => $this->doc('مسودة ٢')])->assertOk();

        $this->assertSame(1, NoteDraft::where('note_id', $id)->count());
        $this->assertSame('مسودة ٢', NoteDraft::where('note_id', $id)->first()->plain_text);
        // Still only the first version from creation — autosave adds none.
        $this->assertSame(1, Note::find($id)->versions()->count());
    }

    public function test_save_version_snapshots_and_clears_draft(): void
    {
        $id = $this->createNote($this->contributor)->json('data.id');

        $this->asUser($this->contributor);
        $this->putJson("/api/notes/{$id}/draft", ['content' => $this->doc('نص المسودة')])->assertOk();
        $response = $this->postJson("/api/notes/{$id}/versions", ['change_note' => 'حفظ']);
        $response->assertCreated()->assertJsonPath('data.version_number', 2)
            ->assertJsonPath('data.plain_text', 'نص المسودة');

        $this->assertSame(0, NoteDraft::where('note_id', $id)->count());
        $this->assertSame('نص المسودة', Note::find($id)->plain_text);
    }

    public function test_restore_creates_a_new_version(): void
    {
        $id = $this->createNote($this->contributor)->json('data.id');

        $this->asUser($this->contributor);
        $this->postJson("/api/notes/{$id}/versions", ['content' => $this->doc('النص الثاني')])->assertCreated();

        $versions = $this->getJson("/api/notes/{$id}/versions")->json('data');
        $this->assertCount(2, $versions);
        $firstId = collect($versions)->firstWhere('version_number', 1)['id'];

        $response = $this->postJson("/api/notes/{$id}/versions/{$firstId}/restore");
        $response->assertCreated()->assertJsonPath('data.version_number', 3)
            ->assertJsonPath('data.plain_text', 'المحتوى الأول');
        $this->assertSame('المحتوى الأول', Note::find($id)->plain_text);
        $this->assertSame(3, Note::find($id)->versions()->count());
    }

    public function test_compare_returns_both_versions(): void
    {
        $id = $this->createNote($this->contributor)->json('data.id');

        $this->asUser($this->contributor);
        $this->postJson("/api/notes/{$id}/versions", ['content' => $this->doc('الثاني')])->assertCreated();
        [$v1, $v2] = Note::find($id)->versions()->pluck('id')->all();

        $this->getJson("/api/notes/{$id}/versions/compare?from={$v1}&to={$v2}")
            ->assertOk()
            ->assertJsonPath('data.from.plain_text', 'المحتوى الأول')
            ->assertJsonPath('data.to.plain_text', 'الثاني');
    }

    public function test_create_from_template_fills_placeholders(): void
    {
        $this->seed(TemplateSeeder::class);

        $this->asUser($this->contributor);
        $templateId = \App\Models\Template::where('key', 'meeting-minutes')->first()->id;

        $response = $this->postJson('/api/notes/from-template', [
            'template_id' => $templateId,
            'title' => 'محضر الاثنين',
            'department_id' => $this->child->id,
            'fields' => ['attendees' => 'أحمد وسارة', 'decisions' => 'اعتماد الخطة'],
        ]);
        $response->assertCreated();

        $note = Note::find($response->json('data.id'));
        $this->assertStringContainsString('أحمد وسارة', $note->plain_text);
        $this->assertStringContainsString('اعتماد الخطة', $note->plain_text);
        $this->assertStringContainsString($this->contributor->full_name, $note->plain_text);
        $this->assertStringContainsString('الشؤون الإدارية', $note->plain_text);
        $this->assertStringContainsString(now()->toDateString(), $note->plain_text);
        $this->assertStringNotContainsString('{field:', $note->plain_text);
        $this->assertStringNotContainsString('{date}', $note->plain_text);
    }

    public function test_read_denied_across_departments_and_clearance(): void
    {
        $id = $this->createNote($this->contributor)->json('data.id');

        $this->asUser($this->outsider);
        $this->getJson("/api/notes/{$id}")->assertNotFound();

        $secretId = $this->createNote($this->km, [
            'title' => 'سري',
            'department_id' => $this->root->id,
            'confidentiality_level' => User::CLEARANCE_CONFIDENTIAL,
        ])->json('data.id');

        // The viewer is in a sub-department but lacks the clearance.
        $this->asUser($this->viewer);
        $this->getJson("/api/notes/{$secretId}")->assertNotFound();

        // A public note in the viewer's own department is readable.
        $publicId = $this->createNote($this->contributor, [
            'title' => 'عام',
            'confidentiality_level' => User::CLEARANCE_PUBLIC,
        ])->json('data.id');
        $this->asUser($this->viewer);
        $this->getJson("/api/notes/{$publicId}")->assertOk();
    }

    public function test_trash_and_restore_note(): void
    {
        $id = $this->createNote($this->contributor)->json('data.id');

        $this->asUser($this->contributor);
        $this->deleteJson("/api/notes/{$id}")->assertOk();
        $this->getJson("/api/notes/{$id}")->assertNotFound();
        $this->getJson('/api/notes?trashed=1')->assertJsonCount(1, 'data');

        $this->postJson("/api/notes/{$id}/restore")->assertOk();
        $this->getJson("/api/notes/{$id}")->assertOk();
    }

    public function test_note_can_belong_to_a_project(): void
    {
        $project = Project::factory()->create(['department_id' => $this->child->id]);
        $response = $this->createNote($this->contributor, ['project_id' => $project->id]);
        $response->assertCreated()->assertJsonPath('data.project_id', $project->id);
    }

    public function test_export_pdf_returns_valid_pdf_with_arabic_font(): void
    {
        // The font is a downloaded binary (never committed); without it
        // this test cannot run — see backend/README.md, "PDF export".
        if (! is_file((string) config('pdf.font_path'))) {
            $this->markTestSkipped('PDF font not installed in storage/fonts/.');
        }

        $id = $this->createNote($this->contributor, [
            'content' => $this->doc('السلام عليكم ورحمة الله وبركاته، المعرفة لا تضيع عندما توثق جيدا.'),
        ])->json('data.id');

        $this->asUser($this->contributor);
        $response = $this->get("/api/notes/{$id}/export?format=pdf");
        $response->assertOk()->assertHeader('Content-Type', 'application/pdf');

        $bytes = $response->baseResponse->getContent();
        $this->assertStringStartsWith('%PDF', $bytes);
        // Non-trivial size: the embedded Arabic font subset alone is
        // several KB, so a real shaped PDF is well above this floor.
        $this->assertGreaterThan(5000, strlen($bytes));
        // The embedded font descriptor proves mPDF rendered the document
        // with the configured Almarai font (not a silent fallback).
        $this->assertStringContainsString('Almarai', $bytes);
    }

    public function test_export_pdf_fails_loudly_when_font_is_missing(): void
    {
        // A missing font must never become a silently broken PDF with
        // disconnected Arabic letters: the export refuses with a clear
        // error code (and the service logs the missing path).
        config(['pdf.font_path' => storage_path('fonts/DoesNotExist-Regular.ttf')]);

        $id = $this->createNote($this->contributor)->json('data.id');

        $this->asUser($this->contributor);
        $this->getJson("/api/notes/{$id}/export?format=pdf")
            ->assertStatus(500)
            ->assertJsonPath('code', 'pdf_unavailable');
    }

    public function test_formal_rename_creates_alias_atomically_and_preserves_identity_and_links(): void
    {
        $targetId = $this->createNote($this->contributor, ['title' => 'Original Title'])->json('data.id');
        $linkedDoc = ['type' => 'doc', 'content' => [
            ['type' => 'paragraph', 'content' => [
                ['type' => 'noteLink', 'attrs' => ['noteId' => $targetId, 'title' => 'Original Title']],
            ]],
        ]];
        $linkerId = $this->createNote($this->contributor, ['title' => 'Linker Note', 'content' => $linkedDoc])->json('data.id');

        $this->asUser($this->contributor);
        // Reject blank / whitespace title
        $this->postJson("/api/notes/{$targetId}/rename", ['title' => '   '])->assertUnprocessable();

        $res = $this->postJson("/api/notes/{$targetId}/rename", ['title' => 'Updated Title'])->assertOk();
        $res->assertJsonPath('data.id', $targetId)
            ->assertJsonPath('data.title', 'Updated Title')
            ->assertJsonPath('data.owner_id', $this->contributor->id)
            ->assertJsonPath('data.department_id', $this->child->id)
            ->assertJsonPath('data.aliases.0', 'Original Title');

        // Old title finds this note in search list via alias
        $this->getJson('/api/notes?search=Original%20Title')->assertOk()->assertJsonPath('data.0.id', $targetId);

        // Link remains bound to target id & updated title renders on read
        $this->assertDatabaseHas('note_links', ['note_id' => $linkerId, 'target_note_id' => $targetId]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'note.renamed', 'item_type' => 'note', 'item_id' => $targetId]);
    }

    public function test_rename_atomically_rolls_back_if_alias_creation_fails(): void
    {
        $id = $this->createNote($this->contributor, ['title' => 'Atomic Original'])->json('data.id');

        \App\Models\NoteAlias::creating(function () {
            throw new \RuntimeException('Simulated alias failure');
        });

        try {
            $this->asUser($this->contributor);
            $this->postJson("/api/notes/{$id}/rename", ['title' => 'Atomic New'])->assertStatus(500);
        } finally {
            \App\Models\NoteAlias::flushEventListeners();
        }

        $note = Note::find($id);
        $this->assertSame('Atomic Original', $note->title);
        $this->assertCount(0, $note->aliases);
    }

    public function test_inaccessible_title_conflict_returns_generic_unavailable_without_disclosure(): void
    {
        $this->createNote($this->km, [
            'title' => 'Classified Roadmap',
            'department_id' => $this->child->id,
            'confidentiality_level' => User::CLEARANCE_CONFIDENTIAL,
        ])->assertCreated();

        $mineId = $this->createNote($this->contributor, ['title' => 'My Public Note'])->json('data.id');

        $this->asUser($this->contributor);
        $res = $this->postJson("/api/notes/{$mineId}/rename", ['title' => 'classified roadmap']);
        $res->assertStatus(409)
            ->assertJsonPath('code', 'title_unavailable')
            ->assertJsonMissingPath('suggested_title');
    }

    public function test_retire_alias_preserves_note_identity_and_bound_links(): void
    {
        $targetId = $this->createNote($this->contributor, ['title' => 'First Name'])->json('data.id');
        $linkedDoc = ['type' => 'doc', 'content' => [
            ['type' => 'paragraph', 'content' => [
                ['type' => 'noteLink', 'attrs' => ['noteId' => $targetId, 'title' => 'First Name']],
            ]],
        ]];
        $linkerId = $this->createNote($this->contributor, ['title' => 'Inbound Note', 'content' => $linkedDoc])->json('data.id');

        $this->asUser($this->contributor);
        $renamed = $this->postJson("/api/notes/{$targetId}/rename", ['title' => 'Second Name'])->assertOk();
        $aliasId = $renamed->json('data.alias_items.0.id');
        $this->assertNotNull($aliasId);

        // Viewer cannot retire alias
        $this->asUser($this->viewer);
        $this->deleteJson("/api/notes/{$targetId}/aliases/{$aliasId}")->assertNotFound();

        $this->asUser($this->contributor);
        $retired = $this->deleteJson("/api/notes/{$targetId}/aliases/{$aliasId}")->assertOk();
        $retired->assertJsonPath('data.id', $targetId)
            ->assertJsonPath('data.title', 'Second Name')
            ->assertJsonCount(0, 'data.aliases');

        $this->assertDatabaseHas('note_links', ['note_id' => $linkerId, 'target_note_id' => $targetId]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'note.alias_retired', 'item_type' => 'note', 'item_id' => $targetId]);

        // Once retired, 'First Name' can be used cleanly by a new active note
        $this->createNote($this->contributor, ['title' => 'First Name'])->assertCreated();
    }

    public function test_backlinks_show_only_currently_authorized_notes_and_counts(): void
    {
        $targetId = $this->createNote($this->contributor, ['title' => 'Target Note', 'confidentiality_level' => User::CLEARANCE_PUBLIC])->json('data.id');

        $authorizedSrcId = $this->createNote($this->contributor, [
            'title' => 'Allowed Linker',
            'content' => ['type' => 'doc', 'content' => [['type' => 'paragraph', 'content' => [
                ['type' => 'text', 'text' => 'Visible preview body '],
                ['type' => 'noteLink', 'attrs' => ['noteId' => $targetId, 'title' => 'Target Note']],
            ]]]],
        ])->json('data.id');

        $secretSrcId = $this->createNote($this->km, [
            'title' => 'Secret Executive Linker',
            'department_id' => $this->child->id,
            'confidentiality_level' => User::CLEARANCE_CONFIDENTIAL,
            'content' => ['type' => 'doc', 'content' => [['type' => 'paragraph', 'content' => [
                ['type' => 'noteLink', 'attrs' => ['noteId' => $targetId, 'title' => 'Target Note']],
            ]]]],
        ])->json('data.id');

        $otherDeptSrcId = $this->createNote($this->outsider, [
            'title' => 'Other Dept Linker',
            'department_id' => $this->other->id,
            'content' => ['type' => 'doc', 'content' => [['type' => 'paragraph', 'content' => [
                ['type' => 'noteLink', 'attrs' => ['noteId' => $targetId, 'title' => 'Target Note']],
            ]]]],
        ])->json('data.id');

        // Contributor (Internal, child dept) sees ONLY Allowed Linker (count = 1), never secret or other-dept
        $this->asUser($this->contributor);
        $res = $this->getJson("/api/notes/{$targetId}")->assertOk();
        $res->assertJsonPath('data.backlinks_count', 1)
            ->assertJsonPath('data.backlinks.0.id', $authorizedSrcId)
            ->assertJsonPath('data.backlinks.0.title', 'Allowed Linker');
        $raw = json_encode($res->json('data.backlinks'));
        $this->assertStringNotContainsString('Secret Executive Linker', $raw);
        $this->assertStringNotContainsString('Other Dept Linker', $raw);

        // KM (Confidential, root dept covering child) sees Allowed + Secret (count = 2), still not Other Dept
        $this->asUser($this->km);
        $this->getJson("/api/notes/{$targetId}/backlinks")->assertOk()->assertJsonCount(2, 'data');

        // Viewer (Public, child dept) sees 0 authorized backlinks because all 3 linkers are >= Internal
        $this->asUser($this->viewer);
        $this->getJson("/api/notes/{$targetId}")->assertOk()
            ->assertJsonPath('data.backlinks_count', 0)
            ->assertJsonCount(0, 'data.backlinks');

        // Also ensure trashed authorized source drops out cleanly
        $this->asUser($this->contributor);
        $this->deleteJson("/api/notes/{$authorizedSrcId}")->assertOk();
        $this->getJson("/api/notes/{$targetId}")->assertOk()->assertJsonPath('data.backlinks_count', 0);
        unset($secretSrcId, $otherDeptSrcId);
    }

    public function test_embedded_file_image_respects_file_clearance_state_and_export(): void
    {
        Storage::fake('local');
        Storage::disk('local')->put('files/uuid-img-1.png', "\x89PNG\r\n\x1a\nimgdata");

        $file = StoredFile::create([
            'original_name' => 'internal-chart.png',
            'stored_name' => 'uuid-img-1.png',
            'disk' => 'local',
            'folder_path' => '',
            'department_id' => $this->child->id,
            'owner_id' => $this->contributor->id,
            'confidentiality_level' => User::CLEARANCE_INTERNAL,
            'category' => 'image',
            'size' => 15,
            'mime_type' => 'image/png',
            'extension' => 'png',
            'state' => StoredFile::STATE_AVAILABLE,
            'preview_class' => StoredFile::PREVIEW_CLASS_PREVIEW,
        ]);

        // Public note embedding an internal image file (KV-10 criteria 3, 4, 5, 7)
        $noteId = $this->createNote($this->contributor, [
            'title' => 'Public Note With Internal File Image',
            'confidentiality_level' => User::CLEARANCE_PUBLIC,
            'content' => ['type' => 'doc', 'content' => [
                ['type' => 'fileImage', 'attrs' => ['fileId' => $file->id, 'alt' => 'internal-chart.png']],
            ]],
        ])->json('data.id');

        // Contributor (internal) sees accessible: true and filename metadata preserved
        $this->asUser($this->contributor);
        $this->getJson("/api/notes/{$noteId}")->assertOk()
            ->assertJsonPath('data.content.content.0.attrs.accessible', true)
            ->assertJsonPath('data.content.content.0.attrs.alt', 'internal-chart.png');

        $mdContrib = $this->get("/api/notes/{$noteId}/export?format=md")->assertOk()->getContent();
        $this->assertStringContainsString('internal-chart.png', $mdContrib);

        // Public viewer can read the public note, but the embedded internal image is hidden cleanly
        $this->asUser($this->viewer);
        $viewerRes = $this->getJson("/api/notes/{$noteId}")->assertOk()
            ->assertJsonPath('data.content.content.0.attrs.accessible', false)
            ->assertJsonPath('data.content.content.0.attrs.alt', '');
        $this->assertStringNotContainsString('internal-chart.png', json_encode($viewerRes->json('data.content')));

        $mdViewer = $this->get("/api/notes/{$noteId}/export?format=md")->assertOk()->getContent();
        $this->assertStringContainsString('غير متاح', $mdViewer);
        $this->assertStringNotContainsString('internal-chart.png', $mdViewer);

        // Trashing the file hides it even from its contributor author
        $file->update(['state' => StoredFile::STATE_TRASHED, 'trashed_at' => now()]);
        $this->asUser($this->contributor);
        $this->getJson("/api/notes/{$noteId}")->assertOk()
            ->assertJsonPath('data.content.content.0.attrs.accessible', false)
            ->assertJsonPath('data.content.content.0.attrs.alt', '');
    }
}
