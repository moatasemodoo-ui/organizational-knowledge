<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('handover_transfers', function (Blueprint $table) {
            $table->boolean('is_temporary')->default(false)->after('item_title');
        });
    }

    public function down(): void
    {
        Schema::table('handover_transfers', function (Blueprint $table) {
            $table->dropColumn('is_temporary');
        });
    }
};
