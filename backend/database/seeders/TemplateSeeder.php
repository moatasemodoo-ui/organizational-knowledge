<?php

namespace Database\Seeders;

use App\Models\Template;
use Illuminate\Database\Seeder;

/**
 * The 8 built-in note templates (Module 2), shipped pre-installed.
 * Each is a database definition: fields + a TipTap JSON structure using
 * only the placeholders {date} {user} {department} {title} and field
 * references {field:name}.
 */
class TemplateSeeder extends Seeder
{
    public function run(): void
    {
        foreach (self::definitions() as $definition) {
            Template::updateOrCreate(
                ['key' => $definition['key']],
                $definition + ['version' => 1, 'status' => Template::STATUS_ACTIVE],
            );
        }
    }

    private static function h(int $level, string $text): array
    {
        return ['type' => 'heading', 'attrs' => ['level' => $level], 'content' => [['type' => 'text', 'text' => $text]]];
    }

    private static function p(string $text): array
    {
        return ['type' => 'paragraph', 'content' => $text === '' ? [] : [['type' => 'text', 'text' => $text]]];
    }

    private static function doc(array $blocks): array
    {
        return ['type' => 'doc', 'content' => $blocks];
    }

    private static function field(string $name, string $label, string $type = 'textarea', bool $required = false): array
    {
        return ['name' => $name, 'label' => $label, 'type' => $type, 'required' => $required];
    }

    public static function definitions(): array
    {
        $meta = self::p('التاريخ: {date} — القسم: {department} — أعدّه: {user}');

        return [
            [
                'key' => 'meeting-minutes',
                'name' => 'محضر اجتماع',
                'description' => 'توثيق اجتماع: الحضور والأجندة والقرارات ومهام المتابعة.',
                'fields' => [
                    self::field('attendees', 'الحضور', 'textarea', true),
                    self::field('agenda', 'جدول الأعمال'),
                    self::field('decisions', 'القرارات', 'textarea', true),
                    self::field('action_items', 'مهام المتابعة'),
                ],
                'structure' => self::doc([
                    self::h(1, '{title}'), $meta,
                    self::h(2, 'الحضور'), self::p('{field:attendees}'),
                    self::h(2, 'جدول الأعمال'), self::p('{field:agenda}'),
                    self::h(2, 'القرارات'), self::p('{field:decisions}'),
                    self::h(2, 'مهام المتابعة'), self::p('{field:action_items}'),
                ]),
            ],
            [
                'key' => 'progress-report',
                'name' => 'تقرير إنجاز / تقرير دوري',
                'description' => 'تقرير دوري عن الإنجاز والتحديات والخطوات التالية.',
                'fields' => [
                    self::field('period', 'الفترة', 'text', true),
                    self::field('achievements', 'الإنجازات', 'textarea', true),
                    self::field('challenges', 'التحديات'),
                    self::field('next_steps', 'الخطوات التالية'),
                ],
                'structure' => self::doc([
                    self::h(1, '{title}'), $meta,
                    self::h(2, 'الفترة'), self::p('{field:period}'),
                    self::h(2, 'الإنجازات'), self::p('{field:achievements}'),
                    self::h(2, 'التحديات'), self::p('{field:challenges}'),
                    self::h(2, 'الخطوات التالية'), self::p('{field:next_steps}'),
                ]),
            ],
            [
                'key' => 'procedure-guide',
                'name' => 'دليل إجراء',
                'description' => 'شرح خطوات تنفيذ إجراء معين خطوة بخطوة.',
                'fields' => [
                    self::field('purpose', 'الهدف من الإجراء'),
                    self::field('prerequisites', 'المتطلبات قبل البدء'),
                    self::field('steps', 'الخطوات', 'textarea', true),
                    self::field('notes', 'ملاحظات مهمة'),
                ],
                'structure' => self::doc([
                    self::h(1, '{title}'), $meta,
                    self::h(2, 'الهدف'), self::p('{field:purpose}'),
                    self::h(2, 'المتطلبات قبل البدء'), self::p('{field:prerequisites}'),
                    self::h(2, 'الخطوات'), self::p('{field:steps}'),
                    self::h(2, 'ملاحظات مهمة'), self::p('{field:notes}'),
                ]),
            ],
            [
                'key' => 'problem-solution',
                'name' => 'توثيق مشكلة وحلها',
                'description' => 'توثيق مشكلة واجهت العمل وكيف حُلّت وكيف تُمنع.',
                'fields' => [
                    self::field('problem', 'وصف المشكلة', 'textarea', true),
                    self::field('cause', 'السبب'),
                    self::field('solution', 'الحل', 'textarea', true),
                    self::field('prevention', 'منع التكرار'),
                ],
                'structure' => self::doc([
                    self::h(1, '{title}'), $meta,
                    self::h(2, 'المشكلة'), self::p('{field:problem}'),
                    self::h(2, 'السبب'), self::p('{field:cause}'),
                    self::h(2, 'الحل'), self::p('{field:solution}'),
                    self::h(2, 'منع التكرار'), self::p('{field:prevention}'),
                ]),
            ],
            [
                'key' => 'handover-note',
                'name' => 'ملاحظة تسليم واستلام',
                'description' => 'تسليم مهام أو ملفات من موظف إلى آخر.',
                'fields' => [
                    self::field('receiver', 'المستلم', 'text', true),
                    self::field('items', 'ما تم تسليمه', 'textarea', true),
                    self::field('pending', 'أعمال معلّقة'),
                    self::field('notes', 'ملاحظات'),
                ],
                'structure' => self::doc([
                    self::h(1, '{title}'), $meta,
                    self::h(2, 'المستلم'), self::p('{field:receiver}'),
                    self::h(2, 'ما تم تسليمه'), self::p('{field:items}'),
                    self::h(2, 'أعمال معلّقة'), self::p('{field:pending}'),
                    self::h(2, 'ملاحظات'), self::p('{field:notes}'),
                ]),
            ],
            [
                'key' => 'project-summary',
                'name' => 'ملخص مشروع',
                'description' => 'ملخص حالة مشروع: أهدافه وتقدمه ومراحله.',
                'fields' => [
                    self::field('project_name', 'اسم المشروع', 'text', true),
                    self::field('status', 'الحالة الحالية', 'text'),
                    self::field('summary', 'الملخص', 'textarea', true),
                    self::field('milestones', 'المراحل المنجزة والقادمة'),
                ],
                'structure' => self::doc([
                    self::h(1, '{title}'), $meta,
                    self::h(2, 'المشروع'), self::p('{field:project_name}'),
                    self::h(2, 'الحالة الحالية'), self::p('{field:status}'),
                    self::h(2, 'الملخص'), self::p('{field:summary}'),
                    self::h(2, 'المراحل'), self::p('{field:milestones}'),
                ]),
            ],
            [
                'key' => 'internal-memo',
                'name' => 'مذكرة داخلية / طلب',
                'description' => 'مذكرة أو طلب رسمي داخل المنظمة.',
                'fields' => [
                    self::field('to', 'إلى', 'text', true),
                    self::field('subject', 'الموضوع', 'text', true),
                    self::field('body', 'نص المذكرة', 'textarea', true),
                ],
                'structure' => self::doc([
                    self::h(1, '{title}'), $meta,
                    self::h(2, 'إلى'), self::p('{field:to}'),
                    self::h(2, 'الموضوع'), self::p('{field:subject}'),
                    self::h(2, 'النص'), self::p('{field:body}'),
                ]),
            ],
            [
                'key' => 'quick-note',
                'name' => 'ملاحظة سريعة / فكرة',
                'description' => 'تدوين سريع لفكرة أو ملاحظة قبل نسيانها.',
                'fields' => [
                    self::field('idea', 'الفكرة أو الملاحظة', 'textarea', true),
                ],
                'structure' => self::doc([
                    self::h(1, '{title}'), $meta,
                    self::p('{field:idea}'),
                ]),
            ],
        ];
    }
}
