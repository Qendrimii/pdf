<?php

namespace App\Http\Controllers;

use App\Http\Requests\PdfUpload;
use App\Http\Resources\VersionResource;
use App\Models\Document;
use App\Services\VersionStore;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class VersionController extends Controller
{
    public function index(Document $document): AnonymousResourceCollection
    {
        return VersionResource::collection($document->versions);
    }

    public function store(PdfUpload $request, Document $document, VersionStore $store): VersionResource
    {
        return new VersionResource($store->add($document, $request->uploadedPath(), $request->pageCount()));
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
