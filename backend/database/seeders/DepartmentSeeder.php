<?php

namespace Database\Seeders;

use App\Models\Department;
use Illuminate\Database\Seeder;

/** Sample departments: one root with one sub-department. */
class DepartmentSeeder extends Seeder
{
    public function run(): void
    {
        $root = Department::firstOrCreate(
            ['name' => 'الإدارة العامة'],
            ['parent_id' => null],
        );

        Department::firstOrCreate(
            ['name' => 'الشؤون الإدارية'],
            ['parent_id' => $root->id],
        );
    }
}
