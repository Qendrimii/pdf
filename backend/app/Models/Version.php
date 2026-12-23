<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Version extends Model
{
    public const UPDATED_AT = null;

    protected $fillable = ['number', 'path', 'page_count', 'size', 'sha256'];
}
