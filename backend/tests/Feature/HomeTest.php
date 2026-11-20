<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\Document;
use App\Models\Note;
use App\Models\Notification;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\ActsAsUsers;
use Tests\TestCase;

/**
 * Home (Step 0) — the landing aggregate: the six journeys (visible
 * only when usable), my recent AUTHORIZED notes, and the attention
 * counts (review queue, unread notifications, my rejected documents).
 */
class HomeTest extends TestCase
{
    use RefreshDatabase;
    use ActsAsUsers;

    private Department $dept;
    private Department $otherDept;

    protected function setUp(): void
    {
        parent::setUp();
        $this->dept = Department::factory()->create();
        $this->otherDept = Department::factory()->create();
    }

    public function test_journeys_respect_roles(): void
    {
        $viewer = User::factory()->viewer()->create(['department_id' => $this->dept->id]);
        $this->asUser($viewer);
        $journeys = collect($this->getJson('/api/home')->assertOk()->json('data.journeys'))
            ->keyBy('key');

        $this->assertFalse($journeys['write_note']['visible']);   // viewers cannot write
        $this->assertTrue($journeys['files_archive']['visible']);
        $this->assertTrue($journeys['search']['visible']);
        $this->assertFalse($journeys['review']['visible']);       // no review capability
        $this->assertTrue($journeys['my_tasks']['visible']);
        $this->assertFalse($journeys['handover']['visible']);
        $this->assertFalse($journeys['overview']['visible']);

        $km = User::factory()->knowledgeManager()->create(['department_id' => $this->dept->id]);
        $km->capabilities()->create(['capability' => User::CAPABILITY_REVIEW]);
        $this->asUser($km);
        $journeys = collect($this->getJson('/api/home')->json('data.journeys'))->keyBy('key');
        $this->assertTrue($journeys['write_note']['visible']);
        $this->assertTrue($journeys['review']['visible']);
        $this->assertTrue($journeys['handover']['visible']);
        $this->assertTrue($journeys['overview']['visible']);
    }

    public function test_recent_notes_are_authorized_only(): void
    {
        $user = User::factory()->create([
            'department_id' => $this->dept->id, 'clearance' => User::CLEARANCE_INTERNAL,
        ]);
        Note::factory()->create([
            'department_id' => $this->dept->id, 'title' => 'ملاحظة مرئية',
            'updated_at' => now(),
        ]);
        Note::factory()->create([
            'department_id' => $this->dept->id, 'title' => 'ملاحظة سرية',
            'confidentiality_level' => User::CLEARANCE_CONFIDENTIAL, 'updated_at' => now(),
        ]);
        Note::factory()->create([
            'department_id' => $this->otherDept->id, 'title' => 'ملاحظة قسم آخر',
            'updated_at' => now(),
        ]);
        Note::factory()->create([
            'department_id' => $this->dept->id, 'title' => 'ملاحظة محذوفة',
            'trashed_at' => now(), 'updated_at' => now(),
        ]);

        $this->asUser($user);
        $titles = collect($this->getJson('/api/home')->json('data.recent_notes'))->pluck('title');
        $this->assertSame(['ملاحظة مرئية'], $titles->all());
    }

    public function test_counts_cover_review_queue_unread_and_rejected(): void
    {
        $author = User::factory()->create(['department_id' => $this->dept->id]);
        $reviewer = User::factory()->create(['department_id' => $this->dept->id]);
        $reviewer->capabilities()->create(['capability' => User::CAPABILITY_REVIEW]);

        Document::factory()->inReview()->create([
            'department_id' => $this->dept->id, 'author_id' => $author->id,
        ]);
        Document::factory()->create([
            'department_id' => $this->dept->id, 'author_id' => $author->id,
            'status' => Document::STATUS_DRAFT, 'rejection_reason' => 'يحتاج إلى مصادر',
            'decided_at' => now(),
        ]);
        Notification::create([
            'user_id' => $author->id, 'type' => Notification::TYPE_DOCUMENT_REJECTED,
            'title' => 'رُفض مستند',
        ]);

        $this->asUser($reviewer);
        $this->getJson('/api/home')->assertJsonPath('data.counts.review_queue', 1);

        $this->asUser($author);
        $response = $this->getJson('/api/home')->assertOk();
        $response->assertJsonPath('data.counts.unread_notifications', 1);
        $response->assertJsonPath('data.counts.my_rejected', 1);
        $response->assertJsonPath('data.counts.review_queue', 0); // author may not review own doc
        $response->assertJsonPath('data.user_name', $author->full_name);
    }
}
