<?php

namespace App\Http\Controllers\Api;

use App\Exports\OverviewExport;
use App\Http\Controllers\Controller;
use App\Services\OverviewService;
use App\Services\PdfExportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Maatwebsite\Excel\Facades\Excel;
use Symfony\Component\HttpFoundation\Response;

/**
 * Manager Overview (Module 10): the six cards as one response, plus
 * the whole report as a PDF or Excel download. Knowledge Manager +
 * System Administrator only; aggregates are scoped to the caller's
 * departments inside OverviewService.
 */
class OverviewController extends Controller
{
    public function __construct(
        private OverviewService $overview,
        private PdfExportService $pdf,
        private \App\Services\AuthorizationService $authz,
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! $this->allowed($user)) {
            return $this->forbidden();
        }

        return response()->json(['data' => $this->overview->forUser($user)]);
    }

    public function export(Request $request): Response|JsonResponse
    {
        $user = $request->user();
        if (! $this->allowed($user)) {
            return $this->forbidden();
        }

        $format = $request->query('format');
        if (! in_array($format, ['pdf', 'xlsx'], true)) {
            return response()->json([
                'code' => 'invalid_format',
                'message' => 'صيغة التصدير يجب أن تكون pdf أو xlsx.',
            ], 422);
        }

        $data = $this->overview->forUser($user);

        if ($format === 'xlsx') {
            return Excel::download(new OverviewExport($data), 'overview.xlsx');
        }

        $bytes = $this->pdf->render('نظرة عامة', $this->reportHtml($data));

        return response($bytes, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="overview.pdf"',
        ]);
    }

    private function allowed($user): bool
    {
        return $this->authz->can($user, 'overview.view');
    }

    private function forbidden(): JsonResponse
    {
        return response()->json([
            'code' => 'forbidden',
            'message' => 'You are not allowed to do this.',
        ], 403);
    }

    /** The six cards as printable HTML tables for the mPDF report. */
    private function reportHtml(array $o): string
    {
        $h = fn (string $text) => '<h2>'.e($text).'</h2>';
        $table = function (array $headers, array $rows): string {
            $html = '<table><thead><tr>';
            foreach ($headers as $header) {
                $html .= '<th>'.e($header).'</th>';
            }
            $html .= '</tr></thead><tbody>';
            foreach ($rows as $row) {
                $html .= '<tr>';
                foreach ($row as $cell) {
                    $html .= '<td>'.e((string) ($cell ?? '')).'</td>';
                }
                $html .= '</tr>';
            }

            return $html.'</tbody></table>';
        };
        $hidden = 'غير متاح';

        return $h('المحتوى حسب القسم')
            .$table(['القسم', 'ملاحظات', 'ملفات', 'مستندات', 'المجموع'], array_map(
                fn ($r) => [$r['department_name'], $r['notes'], $r['files'], $r['documents'], $r['total']],
                $o['content_by_department'],
            ))
            .$h('مستندات قيد المراجعة ('.$o['documents_in_review']['count'].')')
            .$table(['العنوان', 'القسم', 'المؤلف', 'المستوى', 'أيام الانتظار'], array_map(
                fn ($r) => [$r['title'] ?? $hidden, $r['department_name'], $r['author_name'], $r['confidentiality_level'], $r['days_waiting']],
                $o['documents_in_review']['items'],
            ))
            .$h('عمليات تسليم جارية ('.$o['ongoing_handovers']['count'].')')
            .$table(['الموظف المغادر', 'القسم', 'تم تسليمها', 'متبقية', 'آخر تسليم'], array_map(
                fn ($r) => [$r['user_name'], $r['department_name'], $r['transferred_items'], $r['remaining_items'], $r['last_transfer_at']],
                $o['ongoing_handovers']['items'],
            ))
            .$h('أكثر الوسوم نشاطاً')
            .$table(['الوسم', 'العناصر'], array_map(
                fn ($r) => [$r['name'], $r['count']],
                $o['most_active_tags_projects']['tags'],
            ))
            .$h('أكثر المشاريع نشاطاً')
            .$table(['المشروع', 'العناصر'], array_map(
                fn ($r) => [$r['name'], $r['count']],
                $o['most_active_tags_projects']['projects'],
            ))
            .$h('أكثر المستخدمين نشاطاً هذا الشهر')
            .$table(['المستخدم', 'الإجراءات'], array_map(
                fn ($r) => [$r['full_name'], $r['actions']],
                $o['most_active_users'],
            ))
            .$h('ملفات أُرشفت هذا الشهر ('.$o['files_archived_this_month']['count'].')')
            .$table(['الملف', 'القسم', 'تاريخ الأرشفة'], array_map(
                fn ($r) => [$r['name'] ?? $hidden, $r['department_name'], $r['archived_at']],
                $o['files_archived_this_month']['items'],
            ));
    }
}
