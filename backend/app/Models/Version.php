<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Version extends Model
{
    public const UPDATED_AT = null;

    protected $fillable = ['number', 'path', 'page_count', 'size', 'sha256'];

    public function toArray(): array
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
