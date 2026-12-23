<?php

namespace App\Http\Resources;

use App\Models\Version;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Version */
class VersionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'number' => $this->number,
            'pageCount' => $this->page_count,
            'size' => $this->size,
            'sha256' => $this->sha256,
            'createdAt' => $this->created_at->toIso8601ZuluString(),
        ];
    }
}
