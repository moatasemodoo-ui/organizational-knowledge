<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Department;
use App\Services\AuditService;
use App\Services\AuthorizationService;
use App\Services\BackupService;
use App\Services\SettingsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

/**
 * System settings (Module 11, SC-01..SC-05). System Administrator only.
 * One page, five sections: Organization, Departments (managed on the
 * Departments page — this endpoint only reports its summary), Content,
 * Security, Backup (BackupController). No email/SMTP settings exist
 * anywhere in this system, by design.
 */
class SettingsController extends Controller
{
    public function __construct(
        private AuthorizationService $authz,
        private SettingsService $settings,
        private BackupService $backups,
        private AuditService $audit,
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'settings.manage')) {
            return $this->forbidden();
        }

        $sections = $this->settings->sections();
        $backupList = $this->backups->list();

        return response()->json(['data' => [
            'organization' => $sections[SettingsService::SECTION_ORGANIZATION],
            'departments' => [
                'total' => Department::count(),
                'active' => Department::whereNull('archived_at')->count(),
                'archived' => Department::whereNotNull('archived_at')->count(),
            ],
            'content' => $sections[SettingsService::SECTION_CONTENT],
            'security' => $sections[SettingsService::SECTION_SECURITY],
            'backup' => [
                'count' => count($backupList),
                'total_size' => array_sum(array_column($backupList, 'size')),
                'latest_at' => $backupList[0]['created_at'] ?? null,
            ],
        ]]);
    }

    public function update(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! $this->authz->can($user, 'settings.manage')) {
            return $this->forbidden();
        }

        $section = $request->string('section')->toString();
        if (! in_array($section, SettingsService::EDITABLE_SECTIONS, true)) {
            return response()->json([
                'code' => 'invalid_section',
                'message' => 'قسم الإعدادات غير معروف.',
            ], 422);
        }

        $values = $request->input('values');
        if (! is_array($values) || $values === []) {
            return response()->json([
                'code' => 'validation',
                'message' => 'أرسل قيم الإعدادات المراد تحديثها.',
            ], 422);
        }

        $rules = $this->rulesFor($section);
        $unknown = array_diff(array_keys($values), array_keys($rules));
        if ($unknown !== []) {
            return response()->json([
                'code' => 'validation',
                'message' => 'إعدادات غير معروفة: '.implode(', ', $unknown),
            ], 422);
        }

        $validated = validator($values, $rules)->validate();

        // The permanent reset block must stay above the temporary one.
        if ($section === SettingsService::SECTION_SECURITY) {
            $merged = array_merge($this->settings->sections()[SettingsService::SECTION_SECURITY], $validated);
            if ((int) $merged['reset_permanent_block_attempts'] <= (int) $merged['reset_temp_block_attempts']) {
                return response()->json([
                    'code' => 'validation',
                    'message' => 'عدد محاولات الحظر النهائي يجب أن يكون أكبر من عدد محاولات الحظر المؤقت.',
                ], 422);
            }
        }

        foreach ($validated as $key => $value) {
            $this->settings->set($key, $value, $user);
        }

        $this->audit->record($user, 'settings.updated', 'setting', null, [
            'section' => $section,
            'keys' => array_keys($validated),
        ], $request);

        return response()->json(['data' => $this->settings->sections()[$section]]);
    }

    /** Organization logo upload (stored via the Storage facade). */
    public function logo(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! $this->authz->can($user, 'settings.manage')) {
            return $this->forbidden();
        }

        $request->validate([
            'logo' => ['required', 'file', 'mimes:png,jpg,jpeg,gif,webp,svg', 'max:2048'],
        ]);

        $path = $request->file('logo')->store('logos', 'local');
        $this->settings->set('org_logo_path', $path, $user);

        $this->audit->record($user, 'settings.logo_updated', 'setting', null, [
            'path' => $path,
        ], $request);

        return response()->json(['data' => [
            'path' => $path,
            'url' => Storage::disk('local')->url($path),
        ]]);
    }

    private function rulesFor(string $section): array
    {
        return match ($section) {
            SettingsService::SECTION_ORGANIZATION => [
                'org_name' => ['sometimes', 'string', 'max:255'],
                'default_language' => ['sometimes', Rule::in(['ar', 'en'])],
            ],
            SettingsService::SECTION_CONTENT => [
                'files_max_mb' => ['sometimes', 'integer', 'min:1', 'max:1024'],
                'trash_days' => ['sometimes', 'integer', 'min:1', 'max:365'],
            ],
            SettingsService::SECTION_SECURITY => [
                'password_min_length' => ['sometimes', 'integer', 'min:8', 'max:64'],
                'login_max_attempts' => ['sometimes', 'integer', 'min:1', 'max:20'],
                'login_lock_minutes' => ['sometimes', 'integer', 'min:1', 'max:1440'],
                'reset_temp_block_attempts' => ['sometimes', 'integer', 'min:1', 'max:20'],
                'reset_permanent_block_attempts' => ['sometimes', 'integer', 'min:2', 'max:50'],
                'max_sessions' => ['sometimes', 'integer', 'min:1', 'max:20'],
            ],
            default => [],
        };
    }

    private function forbidden(): JsonResponse
    {
        return response()->json([
            'code' => 'forbidden',
            'message' => 'You are not allowed to do this.',
        ], 403);
    }
}
