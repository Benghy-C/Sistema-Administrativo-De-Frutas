<?php

namespace Tests\Support;

use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

trait CreatesActivitySchema
{
    protected function createActivitySchema(): void
    {
        Schema::create('registro_actividad', function (Blueprint $table) {
            $table->id();
            $table->string('entidad');
            $table->bigInteger('registro_id');
            $table->bigInteger('usuario_id');
            $table->string('accion');
            $table->string('motivo')->nullable();
            $table->json('antes')->nullable();
            $table->json('despues')->nullable();
            $table->timestamp('created_at')->useCurrent();
        });
    }
}
