<?php

namespace App\Services;

use App\Models\Document;
use App\Models\Version;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use RuntimeException;
use Throwable;

/** Keeps every version of a document as its own file. Files are only ever added. */
class VersionStore
{
    /** Takes over the finished upload at $uploaded and removes it once it is safely stored. */
    public function add(Document $document, string $uploaded, ?int $pageCount): Version
    {
        $version = DB::transaction(function () use ($document, $uploaded, $pageCount) {
            $number = (int) $document->versions()->max('number') + 1;
            // A save that was interrupted can leave a file no version knows about. It is stepped over.
            while (File::exists($this->fullPath("documents/{$document->id}/v{$number}.pdf"))) {
                $number++;
            }
            $path = "documents/{$document->id}/v{$number}.pdf";
            $target = $this->fullPath($path);

            File::ensureDirectoryExists(dirname($target));
            $this->copyWithoutOverwriting($uploaded, $target);

            try {
                $version = $document->versions()->create([
                    'number' => $number,
                    'path' => $path,
                    'page_count' => $pageCount,
                    'size' => filesize($target),
                    'sha256' => hash_file('sha256', $target),
                ]);
                $document->touch();

                return $version;
            } catch (Throwable $e) {
                File::delete($target);
                throw $e;
            }
        });

        File::delete($uploaded);

        return $version;
    }

    public function pathOf(Version $version): string
    {
        return $this->fullPath($version->path);
    }

    public function delete(Document $document): void
    {
        $folder = $this->fullPath("documents/{$document->id}");
        $removed = "{$folder}.deleted";

        // Renaming first means a file that is still in use stops the delete before anything is lost.
        if (File::isDirectory($folder) && ! @rename($folder, $removed)) {
            throw new RuntimeException('The document is in use and could not be deleted.');
        }

        try {
            $document->delete();
        } catch (Throwable $e) {
            @rename($removed, $folder);
            throw $e;
        }

        File::deleteDirectory($removed);
    }

    private function copyWithoutOverwriting(string $from, string $target): void
    {
        $in = fopen($from, 'r');
        // Mode "x" fails if the file exists, so an earlier version can't be replaced.
        $out = @fopen($target, 'x');
        if ($out === false) {
            fclose($in);
            throw new RuntimeException("Could not create {$target}. It may already exist.");
        }

        // The size comes from the open file: filesize() may answer from PHP's cache.
        $complete = stream_copy_to_stream($in, $out) === fstat($in)['size'];
        fclose($in);

        if (! fclose($out) || ! $complete) {
            File::delete($target);
            throw new RuntimeException('The file could not be written completely. The disk may be full.');
        }
    }

    private function fullPath(string $path): string
    {
        return config('kendrix.data_dir').'/'.$path;
    }
}
