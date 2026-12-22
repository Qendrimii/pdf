<?php

namespace App\Http\Controllers;

use App\Services\UploadStore;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class UploadController extends Controller
{
    public function store(UploadStore $uploads): JsonResponse
    {
        return response()->json(['id' => $uploads->start()], 201);
    }

    public function append(Request $request, string $upload, UploadStore $uploads): Response
    {
        $uploads->append($upload, $request->integer('offset'), $request->getContent());

        return response()->noContent();
    }
}
