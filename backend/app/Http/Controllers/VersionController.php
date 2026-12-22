<?php

namespace App\Http\Controllers;

use App\Http\Requests\PdfUpload;
use App\Models\Document;
use App\Services\VersionStore;
use Illuminate\Http\JsonResponse;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class VersionController extends Controller
{
    public function index(Document $document): JsonResponse
    {
        return response()->json($document->versions);
    }

    public function store(PdfUpload $request, Document $document, VersionStore $store): JsonResponse
    {
        return response()->json(
            $store->add($document, $request->uploadedPath(), $request->pageCount()), 201
        );
    }

    public function file(Document $document, int $number, VersionStore $store): BinaryFileResponse
    {
        $version = $document->versions()->where('number', $number)->firstOrFail();

        return response()->file($store->pathOf($version), [
            'Content-Type' => 'application/pdf',
            'Cache-Control' => 'no-store',
        ]);
    }
}
