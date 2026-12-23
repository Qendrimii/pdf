<?php

namespace App\Http\Controllers;

use App\Http\Requests\PdfUpload;
use App\Http\Resources\DocumentResource;
use App\Models\Document;
use App\Services\VersionStore;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

class DocumentController extends Controller
{
    private const NAME = ['required', 'string', 'max:255'];

    public function index(): AnonymousResourceCollection
    {
        return DocumentResource::collection(
            Document::with('latest')->orderByDesc('updated_at')->orderByDesc('id')->get()
        );
    }

    public function store(PdfUpload $request, VersionStore $store): DocumentResource
    {
        $name = $request->validate(['name' => self::NAME])['name'];

        $document = DB::transaction(function () use ($request, $store, $name) {
            $document = Document::create(['name' => $name]);
            $store->add($document, $request->uploadedPath(), $request->pageCount());

            return $document;
        });

        return new DocumentResource($document);
    }

    public function update(Request $request, Document $document): DocumentResource
    {
        $document->update($request->validate(['name' => self::NAME]));

        return new DocumentResource($document);
    }

    public function destroy(Document $document, VersionStore $store): Response
    {
        $store->delete($document);

        return response()->noContent();
    }
}
