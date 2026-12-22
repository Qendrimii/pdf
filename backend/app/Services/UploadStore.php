<?php

namespace App\Services;

use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;

/**
 * Collects a file that arrives in pieces. PHP's built-in server slows down badly
 * on large requests, so the app sends 2 MB at a time.
 */
class UploadStore
{
    private const ABANDONED_AFTER_SECONDS = 24 * 3600;

    public function start(): string
    {
        File::ensureDirectoryExists($this->folder());
        foreach (File::glob($this->folder().'/*.part') as $old) {
            if (filemtime($old) < time() - self::ABANDONED_AFTER_SECONDS) {
                File::delete($old);
            }
        }

        $id = strtolower((string) Str::ulid());
        File::put($this->folder()."/{$id}.part", '');

        return $id;
    }

    /** The path of an upload in progress, or null if there is no such upload. */
    public function find(string $id): ?string
    {
        $path = $this->folder()."/{$id}.part";

        return Str::isUlid($id) && File::isFile($path) ? $path : null;
    }

    public function append(string $id, int $offset, string $bytes): void
    {
        $path = $this->find($id) ?? abort(404);
        clearstatcache(true, $path);
        $size = filesize($path);

        abort_if($offset !== $size, 409, 'This part of the file was already sent, or came too early.');

        if ($size + strlen($bytes) > config('kendrix.max_upload_bytes')) {
            File::delete($path);
            abort(422, 'This PDF is larger than 100 MB.');
        }

        abort_if(file_put_contents($path, $bytes, FILE_APPEND) !== strlen($bytes), 507, 'The disk is full.');
    }

    private function folder(): string
    {
        return config('kendrix.data_dir').'/uploads';
    }
}
