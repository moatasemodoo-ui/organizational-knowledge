<?php

namespace App\Exports;

use Maatwebsite\Excel\Concerns\Export;
use Maatwebsite\Excel\Concerns\FromArray;
use Maatwebsite\Excel\Concerns\WithMultipleSheets;
use Maatwebsite\Excel\Concerns\WithTitle;

/**
 * The Overview as a workbook (Module 10 export): one sheet per card,
 * the same authorized aggregates the API returns — hidden titles stay
 * hidden here too (rendered as "غير متاح").
 */
class OverviewExport implements Export, WithMultipleSheets
{
    public function __construct(private array $overview)
    {
    }

    public function sheets(): array
    {
        $o = $this->overview;

        return [
            new OverviewSheet('Content by department', array_merge(
                [['Department', 'Notes', 'Files', 'Documents', 'Total']],
                array_map(fn ($r) => [$r['department_name'], $r['notes'], $r['files'], $r['documents'], $r['total']], $o['content_by_department']),
            )),
            new OverviewSheet('Documents in review', array_merge(
                [['Title', 'Department', 'Author', 'Level', 'Days waiting']],
                array_map(fn ($r) => [
                    $r['title'] ?? 'غير متاح', $r['department_name'], $r['author_name'], $r['confidentiality_level'], $r['days_waiting'],
                ], $o['documents_in_review']['items']),
            )),
            new OverviewSheet('Ongoing handovers', array_merge(
                [['Departing user', 'Department', 'Transferred', 'Remaining', 'Last transfer']],
                array_map(fn ($r) => [
                    $r['user_name'], $r['department_name'], $r['transferred_items'], $r['remaining_items'], $r['last_transfer_at'],
                ], $o['ongoing_handovers']['items']),
            )),
            new OverviewSheet('Top tags', array_merge(
                [['Tag', 'Items']],
                array_map(fn ($r) => [$r['name'], $r['count']], $o['most_active_tags_projects']['tags']),
            )),
            new OverviewSheet('Top projects', array_merge(
                [['Project', 'Items']],
                array_map(fn ($r) => [$r['name'], $r['count']], $o['most_active_tags_projects']['projects']),
            )),
            new OverviewSheet('Most active users', array_merge(
                [['User', 'Actions this month']],
                array_map(fn ($r) => [$r['full_name'], $r['actions']], $o['most_active_users']),
            )),
            new OverviewSheet('Files archived this month', array_merge(
                [['File', 'Department', 'Archived at']],
                array_map(fn ($r) => [
                    $r['name'] ?? 'غير متاح', $r['department_name'], $r['archived_at'],
                ], $o['files_archived_this_month']['items']),
            )),
        ];
    }
}

class OverviewSheet implements Export, FromArray, WithTitle
{
    public function __construct(private string $title, private array $rows)
    {
    }

    public function array(): array
    {
        return $this->rows;
    }

    public function title(): string
    {
        return $this->title;
    }
}
