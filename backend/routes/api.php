<?php

use App\Http\Controllers\DocumentController;
use App\Http\Controllers\UploadController;
use App\Http\Controllers\VersionController;
use Illuminate\Support\Facades\Route;

Route::post('uploads', [UploadController::class, 'store']);
Route::post('uploads/{upload}', [UploadController::class, 'append']);

Route::apiResource('documents', DocumentController::class)->except('show');
Route::get('documents/{document}/versions', [VersionController::class, 'index']);
Route::post('documents/{document}/versions', [VersionController::class, 'store']);
Route::get('documents/{document}/versions/{number}/file', [VersionController::class, 'file'])->whereNumber('number');
