<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Department;
use App\Services\AuditService;
use App\Services\AuthService;
use App\Services\AuthorizationService;
use App\Services\BackupService;
use App\Services\SettingsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * System settings (Module 11, SC-01..SC-05). System Administrator only.
 * One page, five sections: Organization, Departments, Content, Security,
 * Backup. Every scalar change requires a reason (1–500 non-whitespace
 * chars), validates atomically before writing, and records accepted or
 * rejected attempts in the audit log without recording secret values.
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
            // SC-04.3: Fixed policy references (not editable).
            'security_fixed' => [
                'temp_password_validity_days' => AuthService::TEMP_PASSWORD_DAYS,
                'audit_retention_years' => 5,
            ],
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
        $values = $request->input('values');
        $rawReason = $request->input('reason');
        $trimmedReason = is_string($rawReason) ? trim($rawReason) : '';

        $currentAll = $this->settings->sections();
        $previousValues = is_array($values) && isset($currentAll[$section])
            ? array_intersect_key($currentAll[$section], $values)
            : [];

        $recordOutcome = function (string $outcome, array $affectedKeys, array $prev, array $proposed) use ($user, $section, $trimmedReason, $request): void {
            $this->audit->record(
                $user,
                $outcome === 'success' ? 'settings.updated' : 'settings.rejected',
                'setting',
                null,
                [
                    'section' => $section,
                    'keys' => $affectedKeys,
                    'previous_values' => $prev,
                    'proposed_values' => $proposed,
                    'reason' => $trimmedReason,
                    'outcome' => $outcome,
                ],
                $request,
            );
        };

        if ($trimmedReason === '' || mb_strlen($trimmedReason) > 500) {
            $recordOutcome(
                'rejected',
                is_array($values) ? array_keys($values) : [],
                $previousValues,
                is_array($values) ? $values : [],
            );

            return response()->json([
                'code' => 'reason_required',
                'message' => 'A reason between 1 and 500 characters is required for every settings change.',
            ], 422);
        }

        if (! in_array($section, SettingsService::EDITABLE_SECTIONS, true)) {
            $recordOutcome(
                'rejected',
                is_array($values) ? array_keys($values) : [],
                $previousValues,
                is_array($values) ? $values : [],
            );

            return response()->json([
                'code' => 'invalid_section',
                'message' => 'Unknown settings section.',
            ], 422);
        }

        if (! is_array($values) || $values === []) {
            $recordOutcome('rejected', [], [], []);

            return response()->json([
                'code' => 'validation',
                'message' => 'Provide setting values to update.',
            ], 422);
        }

        $rules = $this->rulesFor($section);
        $unknown = array_diff(array_keys($values), array_keys($rules));
        if ($unknown !== []) {
            $recordOutcome('rejected', array_keys($values), $previousValues, $values);

            return response()->json([
                'code' => 'validation',
                'message' => 'Unknown setting(s): '.implode(', ', $unknown),
            ], 422);
        }

        try {
            $validated = validator($values, $rules)->validate();
        } catch (ValidationException $e) {
            $recordOutcome('rejected', array_keys($values), $previousValues, $values);
            throw $e;
        }

        if ($section === SettingsService::SECTION_SECURITY) {
            $merged = array_merge($this->settings->sections()[SettingsService::SECTION_SECURITY], $validated);
            if ((int) $merged['reset_permanent_block_attempts'] <= (int) $merged['reset_temp_block_attempts']) {
                $recordOutcome('rejected', array_keys($validated), $previousValues, $validated);

                return response()->json([
                    'code' => 'validation',
                    'message' => 'Permanent block attempts must exceed temporary block attempts.',
                ], 422);
            }
        }

        DB::transaction(function () use ($validated, $user, $recordOutcome, $previousValues) {
            foreach ($validated as $key => $value) {
                $clean = $key === 'org_name' ? trim((string) $value) : $value;
                $this->settings->set($key, $clean, $user);
            }
            $recordOutcome('success', array_keys($validated), $previousValues, $validated);
        });

        return response()->json(['data' => $this->settings->sections()[$section]]);
    }

    /** Organization logo upload (SC-01.6: PNG, JPEG, or WebP max 2MB). */
    public function logo(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! $this->authz->can($user, 'settings.manage')) {
            return $this->forbidden();
        }

        $request->validate([
            'logo' => ['required', 'file', 'mimes:png,jpg,jpeg,webp', 'max:2048'],
            'reason' => [
                'required',
                'string',
                'max:500',
                function (string $attribute, mixed $value, \Closure $fail): void {
                    if (trim((string) $value) === '') {
                        $fail('A non-whitespace reason is required.');
                    }
                },
            ],
        ]);

        $previous = $this->settings->get('org_logo_path');
        $path = $request->file('logo')->store('logos', 'local');
        $reason = trim((string) $request->input('reason'));

        DB::transaction(function () use ($path, $user, $previous, $reason, $request) {
            $this->settings->set('org_logo_path', $path, $user);
            $this->audit->record($user, 'settings.logo_updated', 'setting', null, [
                'section' => SettingsService::SECTION_ORGANIZATION,
                'keys' => ['org_logo_path'],
                'previous_values' => ['org_logo_path' => $previous],
                'proposed_values' => ['org_logo_path' => $path],
                'reason' => $reason,
                'outcome' => 'success',
            ], $request);
        });

        return response()->json(['data' => [
            'path' => $path,
            'url' => Storage::disk('local')->url($path),
        ]]);
    }

    private function rulesFor(string $section): array
    {
        return match ($section) {
            SettingsService::SECTION_ORGANIZATION => [
                'org_name' => [
                    'sometimes',
                    'required',
                    'string',
                    'max:255',
                    function (string $attribute, mixed $value, \Closure $fail): void {
                        if (trim((string) $value) === '') {
                            $fail('Organization name must contain at least one non-whitespace character.');
                        }
                    },
                ],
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
