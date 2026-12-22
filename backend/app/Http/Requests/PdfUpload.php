<?php

namespace App\Http\Requests;

use App\Services\UploadStore;
use Closure;
use Illuminate\Foundation\Http\FormRequest;

/** A PDF that has already been sent in pieces and is now being put to use. */
class PdfUpload extends FormRequest
{
    public function rules(UploadStore $uploads): array
    {
        return [
            'uploadId' => ['bail', 'required', 'string', function (string $attribute, string $id, Closure $fail) use ($uploads) {
                $path = $uploads->find($id);
                if ($path === null) {
                    $fail('The uploaded file was not found. Please send it again.');
                } elseif (! str_contains((string) file_get_contents($path, length: 1024), '%PDF-')) {
                    // PDF readers accept the header anywhere in the first 1024 bytes.
                    $fail('This file is not a PDF.');
                }
            }],
            'pageCount' => ['nullable', 'integer', 'min:1'],
        ];
    }

    public function uploadedPath(): string
    {
        return app(UploadStore::class)->find($this->validated('uploadId'));
    }

    public function pageCount(): ?int
    {
        return $this->filled('pageCount') ? $this->integer('pageCount') : null;
    }
}
