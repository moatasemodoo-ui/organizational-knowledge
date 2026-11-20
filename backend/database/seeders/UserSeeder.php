<?php

namespace Database\Seeders;

use App\Models\Department;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

/**
 * Seeded accounts (development / demo ONLY — never real user data).
 * Every account starts with the one-time temporary password `ChangeMe1`
 * (valid 7 days from seeding) and must change it on first login.
 *
 *   admin  — System Administrator (الإدارة العامة, confidential)
 *   1001   — Knowledge Manager   (الإدارة العامة, confidential, review_approve)
 *   1002   — Contributor         (الشؤون الإدارية, internal)
 *   1003   — Viewer              (الشؤون الإدارية, public)
 *
 * Phase 3: the Knowledge Manager carries the review_approve capability —
 * the KM is the natural reviewer in the demo data (root department, so
 * eligible for documents in الإدارة العامة and its sub-departments).
 *
 * Phones are the registered numbers used by the offline reset flow
 * (username + full name + phone must all match).
 */
class UserSeeder extends Seeder
{
    public const TEMP_PASSWORD = 'ChangeMe1';

    public function run(): void
    {
        $root = Department::where('name', 'الإدارة العامة')->firstOrFail();
        $adminAffairs = Department::where('name', 'الشؤون الإدارية')->firstOrFail();

        $accounts = [
            [
                'username' => 'admin',
                'full_name' => 'مدير النظام',
                'phone' => '0500000000',
                'role' => User::ROLE_ADMIN,
                'clearance' => User::CLEARANCE_CONFIDENTIAL,
                'department_id' => $root->id,
                'capabilities' => [],
            ],
            [
                'username' => '1001',
                'full_name' => 'مدير المعرفة',
                'phone' => '0500000001',
                'role' => User::ROLE_KNOWLEDGE_MANAGER,
                'clearance' => User::CLEARANCE_CONFIDENTIAL,
                'department_id' => $root->id,
                'capabilities' => [User::CAPABILITY_REVIEW],
            ],
            [
                'username' => '1002',
                'full_name' => 'مساهم تجريبي',
                'phone' => '0500000002',
                'role' => User::ROLE_CONTRIBUTOR,
                'clearance' => User::CLEARANCE_INTERNAL,
                'department_id' => $adminAffairs->id,
                'capabilities' => [],
            ],
            [
                'username' => '1003',
                'full_name' => 'مشاهد تجريبي',
                'phone' => '0500000003',
                'role' => User::ROLE_VIEWER,
                'clearance' => User::CLEARANCE_PUBLIC,
                'department_id' => $adminAffairs->id,
                'capabilities' => [],
            ],
        ];

        foreach ($accounts as $account) {
            $capabilities = $account['capabilities'];
            unset($account['capabilities']);

            $user = User::updateOrCreate(
                ['username' => $account['username']],
                array_merge($account, [
                    'password' => Hash::make(self::TEMP_PASSWORD),
                    'status' => User::STATUS_ACTIVE,
                    'must_change_password' => true,
                    'temp_password_expires_at' => now()->addDays(7),
                    'last_department_id' => $account['department_id'],
                ]),
            );

            foreach ($capabilities as $capability) {
                $user->capabilities()->firstOrCreate(['capability' => $capability]);
            }
        }
    }
}
