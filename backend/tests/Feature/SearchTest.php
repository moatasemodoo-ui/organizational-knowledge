<?php

namespace Tests\Feature;

use App\Jobs\SyncSearchIndexJob;
use App\Models\Department;
use App\Models\Document;
use App\Models\Note;
use App\Models\Project;
use App\Models\StoredFile;
use App\Models\Tag;
use App\Models\User;
use App\Services\NoteService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\ActsAsUsers;
use Tests\Support\UsesDiscoveryServices;
use Tests\TestCase;

/**
 * Phase 4 (Module 4) — unified authorized search (SE-01..SE-05).
 *
 * Runs against the REAL local Meilisearch (dedicated content_test
 * index, flushed per test). The authorization rule is the point:
 * department scope + clearance are in the server-side filter of EVERY
 * query, so an unauthorized item contributes nothing — not even to
 * the total. The PostgreSQL fallback is verified with Meilisearch
 * pointed at a dead port.
 */
class SearchTest extends TestCase
{
    use RefreshDatabase;
    use ActsAsUsers;
    use UsesDiscoveryServices;

    private Department $root;
    private Department $sub;
    private Department $other;
    private User $km;          // root dept, confidential clearance
    private User $subUser;     // sub dept, internal clearance
    private User $publicUser;  // root dept, public clearance only
    private User $outsider;    // other dept, confidential clearance

    protected function setUp(): void
    {
        parent::setUp();
        $this->flushSearchIndex();

        $this->root = Department::factory()->create(['name' => 'الإدارة العامة']);
        $this->sub = Department::factory()->create(['name' => 'الشؤون الإدارية', 'parent_id' => $this->root->id]);
        $this->other = Department::factory()->create(['name' => 'قسم آخر']);

        $this->km = $this->user(User::ROLE_KNOWLEDGE_MANAGER, $this->root, User::CLEARANCE_CONFIDENTIAL);
        $this->subUser = $this->user(User::ROLE_CONTRIBUTOR, $this->sub, User::CLEARANCE_INTERNAL);
        $this->publicUser = $this->user(User::ROLE_VIEWER, $this->root, User::CLEARANCE_PUBLIC);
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

    /** A note with a saved version, indexed through the real job path. */
    private function searchableNote(array $attrs, string $body, array $tags = []): Note
    {
        $note = Note::factory()->create($attrs);
        $note->versions()->create([
            'version_number' => 1,
            'title' => $note->title,
            'content' => ['type' => 'doc', 'content' => []],
            'plain_text' => $body,
            'created_by' => $note->owner_id,
        ]);
        // NoteService::saveVersion keeps the note's own plain_text in
        // step with the saved version — mirror that here.
        $note->update(['plain_text' => $body]);
        foreach ($tags as $tag) {
            $note->tags()->attach(Tag::firstOrCreate(['name' => $tag]));
        }
        SyncSearchIndexJob::dispatch('note', $note->id);

        return $note;
    }

    private function search(User $as, array $params): \Illuminate\Testing\TestResponse
    {
        $this->asUser($as);

        return $this->getJson('/api/search?'.http_build_query($params));
    }

    // -----------------------------------------------------------------
    // Indexing eligibility
    // -----------------------------------------------------------------

    public function test_draft_only_note_is_not_searchable_until_a_version_is_saved(): void
    {
        $this->requireMeilisearch();

        $note = Note::factory()->create([
            'title' => 'ملاحظة المسودة الوحيدة',
            'department_id' => $this->root->id,
            'owner_id' => $this->km->id,
            'content' => ['type' => 'doc', 'content' => [
                ['type' => 'paragraph', 'content' => [['type' => 'text', 'text' => 'كلمة فريدة زعفران']]],
            ]],
            'plain_text' => 'كلمة فريدة زعفران',
        ]);
        SyncSearchIndexJob::dispatch('note', $note->id);

        $this->search($this->km, ['q' => 'زعفران'])->assertOk()->assertJsonPath('total', 0);

        // Save a version through the real service → the note appears.
        app(NoteService::class)->saveVersion($this->km, $note->fresh());

        $response = $this->search($this->km, ['q' => 'زعفران']);
        $response->assertOk()
            ->assertJsonPath('total', 1)
            ->assertJsonPath('degraded', false)
            ->assertJsonPath('data.0.type', 'note')
            ->assertJsonPath('data.0.id', $note->id);
        $this->assertStringContainsString('<em>', (string) $response->json('data.0.snippet'));
    }

    public function test_trashed_note_disappears_from_search(): void
    {
        $this->requireMeilisearch();

        $note = $this->searchableNote([
            'title' => 'ملاحظة ستُحذف',
            'department_id' => $this->root->id,
            'owner_id' => $this->km->id,
        ], 'محتوى فيه كلمة عنبر');

        $this->search($this->km, ['q' => 'عنبر'])->assertJsonPath('total', 1);

        $this->asUser($this->km);
        $this->deleteJson('/api/notes/'.$note->id)->assertOk();

        $this->search($this->km, ['q' => 'عنبر'])->assertJsonPath('total', 0);
    }

    public function test_file_is_searchable_by_extracted_text_only_when_settled(): void
    {
        $this->requireMeilisearch();

        $file = StoredFile::factory()->create([
            'department_id' => $this->root->id,
            'owner_id' => $this->km->id,
            'state' => StoredFile::STATE_CHECKING,
            'extracted_text' => 'وثيقة تحتوي كلمة ياقوت',
            'extraction_status' => StoredFile::EXTRACTION_DONE,
        ]);
        SyncSearchIndexJob::dispatch('file', $file->id);
        $this->search($this->km, ['q' => 'ياقوت'])->assertJsonPath('total', 0);

        $file->update(['state' => StoredFile::STATE_AVAILABLE]);
        SyncSearchIndexJob::dispatch('file', $file->id);

        $this->search($this->km, ['q' => 'ياقوت'])
            ->assertJsonPath('total', 1)
            ->assertJsonPath('data.0.type', 'file');
    }

    public function test_document_is_searchable_only_when_approved_or_archived(): void
    {
        $this->requireMeilisearch();

        $document = Document::factory()->create([
            'title' => 'مستند قيد المراجعة',
            'department_id' => $this->root->id,
            'author_id' => $this->km->id,
            'status' => Document::STATUS_IN_REVIEW,
            'plain_text' => 'نص المستند فيه كلمة فيروز',
        ]);
        SyncSearchIndexJob::dispatch('document', $document->id);
        $this->search($this->km, ['q' => 'فيروز'])->assertJsonPath('total', 0);

        $document->update(['status' => Document::STATUS_APPROVED]);
        SyncSearchIndexJob::dispatch('document', $document->id);
        $this->search($this->km, ['q' => 'فيروز'])->assertJsonPath('total', 1);

        $document->update(['status' => Document::STATUS_ARCHIVED]);
        SyncSearchIndexJob::dispatch('document', $document->id);
        $this->search($this->km, ['q' => 'فيروز'])->assertJsonPath('total', 1);
    }

    // -----------------------------------------------------------------
    // Authorization on every query
    // -----------------------------------------------------------------

    public function test_confidential_note_is_invisible_to_other_departments_even_by_exact_title(): void
    {
        $this->requireMeilisearch();

        $this->searchableNote([
            'title' => 'خطة التطوير السرية الكبرى',
            'department_id' => $this->root->id,
            'owner_id' => $this->km->id,
            'confidentiality_level' => User::CLEARANCE_CONFIDENTIAL,
        ], 'تفاصيل الخطة');

        // Outsider: confidential clearance, WRONG department → nothing,
        // not even a total that admits the item exists.
        $this->search($this->outsider, ['q' => 'خطة التطوير السرية الكبرى'])
            ->assertOk()->assertJsonPath('total', 0)->assertJsonPath('data', []);

        // Insider with the clearance finds it.
        $this->search($this->km, ['q' => 'خطة التطوير السرية الكبرى'])
            ->assertJsonPath('total', 1);
    }

    public function test_clearance_rank_is_respected_inside_the_same_department(): void
    {
        $this->requireMeilisearch();

        $this->searchableNote([
            'title' => 'مذكرة داخلية مهمة',
            'department_id' => $this->root->id,
            'owner_id' => $this->km->id,
            'confidentiality_level' => User::CLEARANCE_INTERNAL,
        ], 'محتوى داخلي فيه كلمة لؤلؤ');

        // Same department, public clearance only → invisible.
        $this->search($this->publicUser, ['q' => 'لؤلؤ'])->assertJsonPath('total', 0);
        // Same department with the matching clearance → found.
        $rootInternal = $this->user(User::ROLE_CONTRIBUTOR, $this->root, User::CLEARANCE_INTERNAL);
        $this->search($rootInternal, ['q' => 'لؤلؤ'])->assertJsonPath('total', 1);
        // A sub-department member's scope runs DOWNWARD (their own
        // sub-department), never up into the parent — also invisible.
        $this->search($this->subUser, ['q' => 'لؤلؤ'])->assertJsonPath('total', 0);
    }

    // -----------------------------------------------------------------
    // Filters + typo tolerance + empty query
    // -----------------------------------------------------------------

    public function test_filters_narrow_results(): void
    {
        $this->requireMeilisearch();

        $projectA = Project::factory()->create(['department_id' => $this->root->id, 'owner_id' => $this->km->id]);
        $projectB = Project::factory()->create(['department_id' => $this->root->id, 'owner_id' => $this->km->id]);

        $first = $this->searchableNote([
            'title' => 'تقرير المشروع الأول',
            'department_id' => $this->root->id,
            'owner_id' => $this->km->id,
            'project_id' => $projectA->id,
        ], 'كلمة مشتركة همزة', ['أرشيف']);
        $first->forceFill(['updated_at' => '2026-01-10 10:00:00'])->save();
        SyncSearchIndexJob::dispatch('note', $first->id);

        $second = $this->searchableNote([
            'title' => 'تقرير المشروع الثاني',
            'department_id' => $this->root->id,
            'owner_id' => $this->subUser->id,
            'project_id' => $projectB->id,
        ], 'كلمة مشتركة همزة', ['متابعة']);
        $second->forceFill(['updated_at' => '2026-03-10 10:00:00'])->save();
        SyncSearchIndexJob::dispatch('note', $second->id);

        $this->search($this->km, ['q' => 'همزة'])->assertJsonPath('total', 2);
        $this->search($this->km, ['q' => 'همزة', 'type' => 'file'])->assertJsonPath('total', 0);
        $this->search($this->km, ['q' => 'همزة', 'project_id' => $projectA->id])
            ->assertJsonPath('total', 1)->assertJsonPath('data.0.id', $first->id);
        $this->search($this->km, ['q' => 'همزة', 'tag' => 'متابعة'])
            ->assertJsonPath('total', 1)->assertJsonPath('data.0.id', $second->id);
        $this->search($this->km, ['q' => 'همزة', 'author_id' => $this->subUser->id])
            ->assertJsonPath('total', 1)->assertJsonPath('data.0.id', $second->id);
        $this->search($this->km, ['q' => 'همزة', 'from' => '2026-02-01'])
            ->assertJsonPath('total', 1)->assertJsonPath('data.0.id', $second->id);
        $this->search($this->km, ['q' => 'همزة', 'to' => '2026-02-01'])
            ->assertJsonPath('total', 1)->assertJsonPath('data.0.id', $first->id);
        $this->search($this->km, ['q' => 'همزة', 'department_id' => $this->other->id])
            ->assertJsonPath('total', 0);
    }

    public function test_arabic_typo_still_finds_the_item(): void
    {
        $this->requireMeilisearch();

        $this->searchableNote([
            'title' => 'محضر الاجتماع الشهري',
            'department_id' => $this->root->id,
            'owner_id' => $this->km->id,
        ], 'ناقشنا خطة العمل في الاجتماع');

        // One wrong letter (ع → غ) — Meilisearch typo tolerance.
        $this->search($this->km, ['q' => 'الاجتماغ'])->assertJsonPath('total', 1);
    }

    public function test_empty_query_returns_an_empty_result_set(): void
    {
        $this->search($this->km, ['q' => ''])
            ->assertOk()->assertJsonPath('total', 0)->assertJsonPath('data', []);
    }

    public function test_no_text_file_carries_the_scanned_message_key_in_results(): void
    {
        $this->requireMeilisearch();

        $file = StoredFile::factory()->create([
            'original_name' => 'مسح ضوئي مهم.pdf',
            'department_id' => $this->root->id,
            'owner_id' => $this->km->id,
            'state' => StoredFile::STATE_AVAILABLE,
            'extracted_text' => null,
            'extraction_status' => StoredFile::EXTRACTION_NO_TEXT,
        ]);
        SyncSearchIndexJob::dispatch('file', $file->id);

        $this->search($this->km, ['q' => 'مسح ضوئي'])
            ->assertJsonPath('total', 1)
            ->assertJsonPath('data.0.extraction_note', 'file_scanned_no_text');
    }

    // -----------------------------------------------------------------
    // PostgreSQL fallback (degraded)
    // -----------------------------------------------------------------

    public function test_fallback_when_meilisearch_is_down_stays_authorized(): void
    {
        $this->searchableNote([
            'title' => 'ملاحظة الاحتياط',
            'department_id' => $this->root->id,
            'owner_id' => $this->km->id,
            'confidentiality_level' => User::CLEARANCE_CONFIDENTIAL,
        ], 'نص الاحتياط فيه كلمة مرجان');

        config(['search.meilisearch_url' => 'http://127.0.0.1:9']); // dead port

        $response = $this->search($this->km, ['q' => 'مرجان']);
        $response->assertOk()
            ->assertJsonPath('degraded', true)
            ->assertJsonPath('total', 1)
            ->assertJsonPath('data.0.type', 'note');
        $this->assertStringNotContainsString('<em>', (string) $response->json('data.0.snippet'));
        $this->assertStringContainsString('مرجان', (string) $response->json('data.0.snippet'));

        // The fallback applies the SAME authorization in SQL.
        $this->search($this->outsider, ['q' => 'مرجان'])
            ->assertJsonPath('degraded', true)
            ->assertJsonPath('total', 0);
        $this->search($this->publicUser, ['q' => 'مرجان'])
            ->assertJsonPath('total', 0);
    }

    // -----------------------------------------------------------------
    // Reindex command
    // -----------------------------------------------------------------

    public function test_reindex_all_command_rebuilds_from_the_database(): void
    {
        $this->requireMeilisearch();

        $note = Note::factory()->create([
            'title' => 'ملاحظة إعادة الفهرسة',
            'department_id' => $this->root->id,
            'owner_id' => $this->km->id,
        ]);
        $note->versions()->create([
            'version_number' => 1,
            'title' => $note->title,
            'content' => ['type' => 'doc', 'content' => []],
            'plain_text' => 'كلمة إعادة البناء توباز',
            'created_by' => $this->km->id,
        ]);
        Note::factory()->create([ // draft-only: must NOT be indexed
            'title' => 'مسودة لا تُفهرس',
            'department_id' => $this->root->id,
            'owner_id' => $this->km->id,
            'plain_text' => 'توباز',
        ]);

        $this->artisan('search:reindex-all')->assertSuccessful();

        $this->search($this->km, ['q' => 'توباز'])
            ->assertJsonPath('total', 1)
            ->assertJsonPath('data.0.id', $note->id);
    }
}
