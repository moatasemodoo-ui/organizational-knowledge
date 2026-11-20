<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\Document;
use App\Models\Note;
use App\Models\NoteLink;
use App\Models\Project;
use App\Models\StoredFile;
use App\Models\Tag;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\ActsAsUsers;
use Tests\TestCase;

/**
 * Phase 4 (Module 8) — the knowledge graph (KG-01..KG-04).
 *
 * Built on demand from links / source-note / shared project / shared
 * tag. Every node passes the central can() read check for the caller:
 * an unauthorized neighbour vanishes WITH its edges (no title leak),
 * and the response is hard-capped at 100 nodes with `truncated`.
 */
class GraphTest extends TestCase
{
    use RefreshDatabase;
    use ActsAsUsers;

    private Department $root;
    private Department $other;
    private User $km;
    private User $outsider;

    protected function setUp(): void
    {
        parent::setUp();

        $this->root = Department::factory()->create(['name' => 'الإدارة العامة']);
        $this->other = Department::factory()->create(['name' => 'قسم آخر']);
        $this->km = User::factory()->create([
            'role' => User::ROLE_KNOWLEDGE_MANAGER,
            'department_id' => $this->root->id,
            'clearance' => User::CLEARANCE_CONFIDENTIAL,
            'password' => 'password123',
        ]);
        $this->outsider = User::factory()->create([
            'role' => User::ROLE_CONTRIBUTOR,
            'department_id' => $this->other->id,
            'clearance' => User::CLEARANCE_CONFIDENTIAL,
            'password' => 'password123',
        ]);
    }

    private function note(array $attrs = []): Note
    {
        return Note::factory()->create(array_merge([
            'department_id' => $this->root->id,
            'owner_id' => $this->km->id,
        ], $attrs));
    }

    private function graph(User $as, string $type, int $id, int $depth = 1): \Illuminate\Testing\TestResponse
    {
        $this->asUser($as);

        return $this->getJson('/api/graph?'.http_build_query([
            'focus_type' => $type,
            'focus_id' => $id,
            'depth' => $depth,
        ]));
    }

    /** @return array<int, string> node ids like "note:3" */
    private function nodeIds(\Illuminate\Testing\TestResponse $response): array
    {
        return array_column($response->json('data.nodes'), 'id');
    }

    public function test_graph_collects_link_tag_project_and_document_neighbours(): void
    {
        $project = Project::factory()->create(['department_id' => $this->root->id, 'owner_id' => $this->km->id]);
        $tag = Tag::firstOrCreate(['name' => 'مشترك']);

        $focus = $this->note(['title' => 'الملاحظة المحورية', 'project_id' => $project->id]);
        $focus->tags()->attach($tag);

        $linked = $this->note(['title' => 'ملاحظة مرتبطة']);
        NoteLink::create(['note_id' => $focus->id, 'target_note_id' => $linked->id]);

        $tagged = $this->note(['title' => 'ملاحظة بنفس الوسم']);
        $tagged->tags()->attach($tag);

        $file = StoredFile::factory()->create([
            'department_id' => $this->root->id,
            'owner_id' => $this->km->id,
            'project_id' => $project->id,
            'state' => StoredFile::STATE_AVAILABLE,
        ]);

        $document = Document::factory()->create([
            'department_id' => $this->root->id,
            'author_id' => $this->km->id,
            'note_id' => $focus->id,
            'status' => Document::STATUS_APPROVED,
        ]);

        $response = $this->graph($this->km, 'note', $focus->id);
        $response->assertOk()->assertJsonPath('data.truncated', false);

        $ids = $this->nodeIds($response);
        $this->assertContains('note:'.$focus->id, $ids);
        $this->assertContains('note:'.$linked->id, $ids);
        $this->assertContains('note:'.$tagged->id, $ids);
        $this->assertContains('file:'.$file->id, $ids);
        $this->assertContains('document:'.$document->id, $ids);

        $kinds = array_column($response->json('data.edges'), 'kind');
        $this->assertContains('link', $kinds);
        $this->assertContains('tag', $kinds);
        $this->assertContains('project', $kinds);
        $this->assertContains('document_of', $kinds);
    }

    public function test_unauthorized_neighbour_is_dropped_with_its_edges(): void
    {
        $focus = $this->note(['title' => 'ملاحظة عامة للجميع', 'confidentiality_level' => User::CLEARANCE_PUBLIC]);

        $secret = Note::factory()->create([
            'title' => 'ملاحظة سرية لا تظهر',
            'department_id' => $this->other->id,
            'owner_id' => $this->outsider->id,
            'confidentiality_level' => User::CLEARANCE_CONFIDENTIAL,
        ]);
        NoteLink::create(['note_id' => $focus->id, 'target_note_id' => $secret->id]);

        // A public-clearance colleague in the focus department.
        $viewer = User::factory()->create([
            'role' => User::ROLE_VIEWER,
            'department_id' => $this->root->id,
            'clearance' => User::CLEARANCE_PUBLIC,
            'password' => 'password123',
        ]);

        $response = $this->graph($viewer, 'note', $focus->id);
        $response->assertOk();

        $ids = $this->nodeIds($response);
        $this->assertContains('note:'.$focus->id, $ids);
        $this->assertNotContains('note:'.$secret->id, $ids);
        // No trace of the secret note anywhere in the payload.
        $this->assertStringNotContainsString('سرية لا تظهر', $response->getContent());
        foreach ($response->json('data.edges') as $edge) {
            $this->assertStringNotContainsString((string) $secret->id, $edge['source'].$edge['target']);
        }
    }

    public function test_unauthorized_focus_is_a_generic_404(): void
    {
        $note = $this->note(['title' => 'ملاحظة القسم']);

        $this->graph($this->outsider, 'note', $note->id)
            ->assertNotFound()
            ->assertJsonPath('code', 'not_found');

        $this->graph($this->km, 'note', 999999)->assertNotFound();
    }

    public function test_depth_two_walks_one_more_hop(): void
    {
        $a = $this->note(['title' => 'أ']);
        $b = $this->note(['title' => 'ب']);
        $c = $this->note(['title' => 'ج']);
        NoteLink::create(['note_id' => $a->id, 'target_note_id' => $b->id]);
        NoteLink::create(['note_id' => $b->id, 'target_note_id' => $c->id]);

        $depth1 = $this->nodeIds($this->graph($this->km, 'note', $a->id, 1));
        $this->assertContains('note:'.$b->id, $depth1);
        $this->assertNotContains('note:'.$c->id, $depth1);

        $depth2 = $this->nodeIds($this->graph($this->km, 'note', $a->id, 2));
        $this->assertContains('note:'.$c->id, $depth2);
    }

    public function test_node_cap_of_100_is_enforced_and_reported(): void
    {
        $project = Project::factory()->create(['department_id' => $this->root->id, 'owner_id' => $this->km->id]);
        $focus = $this->note(['title' => 'محور مزدحم', 'project_id' => $project->id]);

        for ($i = 0; $i < 105; $i++) {
            $this->note(['project_id' => $project->id]);
        }

        $response = $this->graph($this->km, 'note', $focus->id);
        $response->assertOk()->assertJsonPath('data.truncated', true);
        $this->assertCount(100, $response->json('data.nodes'));
    }
}
