<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Document extends Model
{
    use HasUlids;

    protected $fillable = ['name'];

    public function versions(): HasMany
    {
        return $this->hasMany(Version::class)->orderByDesc('number');
    }

    public function latest(): HasOne
    {
        return $this->hasOne(Version::class)->ofMany('number', 'max');
    }

    public function toArray(): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'createdAt' => $this->created_at->toIso8601ZuluString(),
            'updatedAt' => $this->updated_at->toIso8601ZuluString(),
            'latest' => $this->latest?->toArray(),
        ];
    }
}
