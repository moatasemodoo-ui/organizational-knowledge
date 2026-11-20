<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * The two grantable capabilities (Module 1, UA-04): manage_projects
     * (a Contributor with it is a Project Manager) and review_approve
     * (a Contributor/Manager with it is a Reviewer). There is no
     * standalone Project Manager or Reviewer role.
     */
    public function up(): void
    {
        Schema::create('user_capabilities', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('capability'); // manage_projects|review_approve
            $table->timestamps();
            $table->unique(['user_id', 'capability']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('user_capabilities');
    }
};
