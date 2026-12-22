<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Schema;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

class DocumentApiTest extends TestCase
{
    use RefreshDatabase;

    private const PDF = "%PDF-1.7\nmade-up document\n%%EOF\n";

    private string $dir;

    protected function setUp(): void
    {
        parent::setUp();
        $this->dir = sys_get_temp_dir().DIRECTORY_SEPARATOR.'kendrix-test-'.bin2hex(random_bytes(6));
        config(['kendrix.data_dir' => $this->dir]);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->dir);
        parent::tearDown();
    }

    private function upload(string $bytes = self::PDF, string $name = 'Rental contract', ?int $pages = 2): TestResponse
    {
        return $this->postJson('/api/documents', [
            'uploadId' => $this->send($bytes),
            'name' => $name,
            'pageCount' => $pages,
        ]);
    }

    /** Sends a file the way the app does: in pieces, before saying what it is for. */
    private function send(string $bytes, int $pieceSize = 20): string
    {
        $id = $this->postJson('/api/uploads')->assertCreated()->json('id');
        foreach (str_split($bytes, $pieceSize) as $i => $piece) {
            $this->sendPiece($id, $i * $pieceSize, $piece)->assertNoContent();
        }

        return $id;
    }

    private function sendPiece(string $id, int $offset, string $piece): TestResponse
    {
        return $this->call('POST', "/api/uploads/{$id}?offset={$offset}", server: [
            'CONTENT_TYPE' => 'application/octet-stream',
        ], content: $piece);
    }

    private function addVersion(string $id, string $bytes): TestResponse
    {
        return $this->postJson("/api/documents/{$id}/versions", [
            'uploadId' => $this->send($bytes),
            'pageCount' => 2,
        ]);
    }

    private function storedFiles(): array
    {
        return File::isDirectory($this->dir) ? File::allFiles($this->dir) : [];
    }

    public function test_uploading_a_pdf_stores_it_as_version_1(): void
    {
        $this->upload()->assertCreated()
            ->assertJsonPath('name', 'Rental contract')
            ->assertJsonPath('latest.number', 1)
            ->assertJsonPath('latest.pageCount', 2)
            ->assertJsonPath('latest.size', strlen(self::PDF))
            ->assertJsonPath('latest.sha256', hash('sha256', self::PDF));

        $this->getJson('/api/documents')->assertOk()->assertJsonCount(1)
            ->assertJsonPath('0.name', 'Rental contract')
            ->assertJsonPath('0.latest.number', 1);
    }

    public function test_the_page_count_may_be_unknown(): void
    {
        $this->upload(pages: null)->assertCreated()->assertJsonPath('latest.pageCount', null);
    }

    public function test_a_new_version_never_changes_an_earlier_one(): void
    {
        $id = $this->upload()->json('id');
        $edited = self::PDF.'edited';

        $this->addVersion($id, $edited)->assertCreated()->assertJsonPath('number', 2);

        $this->assertSame(self::PDF, $this->get("/api/documents/{$id}/versions/1/file")->assertOk()->streamedContent());
        $this->assertSame($edited, $this->get("/api/documents/{$id}/versions/2/file")->assertOk()->streamedContent());
        $this->getJson("/api/documents/{$id}/versions")->assertOk()
            ->assertJsonPath('*.number', [2, 1]);
        $this->getJson('/api/documents')->assertJsonPath('0.latest.number', 2);
    }

    public function test_a_failed_database_write_leaves_no_file_behind(): void
    {
        $id = $this->upload()->json('id');
        Schema::table('versions', fn ($table) => $table->dropColumn('sha256'));

        $this->addVersion($id, self::PDF)->assertServerError();

        $this->assertCount(1, File::glob("{$this->dir}/documents/*/*"));
    }

    public function test_a_downloaded_file_is_a_pdf_and_is_not_cached(): void
    {
        $id = $this->upload()->json('id');

        $response = $this->get("/api/documents/{$id}/versions/1/file")->assertOk()
            ->assertHeader('Content-Type', 'application/pdf');
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
    }

    public function test_something_that_only_looks_like_a_pdf_is_refused(): void
    {
        $this->upload('just text')->assertUnprocessable()->assertJsonPath('message', 'This file is not a PDF.');

        $this->getJson('/api/documents')->assertJsonCount(0);
        $this->assertSame([], File::glob("{$this->dir}/documents/*/*"));
    }

    public function test_a_pdf_with_a_few_bytes_before_its_header_is_accepted(): void
    {
        $this->upload("\r\n\r\n".self::PDF)->assertCreated();
    }

    public function test_a_pdf_over_the_limit_is_refused_and_thrown_away(): void
    {
        $this->assertSame(100 * 1024 * 1024, config('kendrix.max_upload_bytes'));
        config(['kendrix.max_upload_bytes' => 30]);
        $id = $this->postJson('/api/uploads')->json('id');
        $this->sendPiece($id, 0, str_repeat('x', 30))->assertNoContent();

        $this->sendPiece($id, 30, 'x')->assertUnprocessable()
            ->assertJsonPath('message', 'This PDF is larger than 100 MB.');

        $this->assertSame([], $this->storedFiles());
    }

    public function test_a_piece_sent_twice_or_out_of_order_is_refused(): void
    {
        $id = $this->postJson('/api/uploads')->json('id');
        $this->sendPiece($id, 0, '%PDF-1.7')->assertNoContent();

        $this->sendPiece($id, 0, '%PDF-1.7')->assertConflict();
        $this->sendPiece($id, 99, 'later')->assertConflict();
    }

    public function test_an_upload_is_used_once_and_then_gone(): void
    {
        $upload = $this->send(self::PDF);
        $this->postJson('/api/documents', ['uploadId' => $upload, 'name' => 'One'])->assertCreated();

        $this->postJson('/api/documents', ['uploadId' => $upload, 'name' => 'Two'])->assertUnprocessable();

        $this->assertCount(1, $this->storedFiles());
    }

    public function test_uploads_abandoned_for_a_day_are_cleaned_up(): void
    {
        $old = $this->send(self::PDF);
        $recent = $this->send(self::PDF);
        touch("{$this->dir}/uploads/{$old}.part", time() - 25 * 3600);

        $this->postJson('/api/uploads')->assertCreated();

        $this->assertFileDoesNotExist("{$this->dir}/uploads/{$old}.part");
        $this->assertFileExists("{$this->dir}/uploads/{$recent}.part");
    }

    public function test_an_upload_id_cannot_point_at_other_files(): void
    {
        $this->upload();

        $this->postJson('/api/documents', ['uploadId' => '../documents/x', 'name' => 'x'])->assertUnprocessable();
        $this->sendPiece('..%2f..%2flibrary', 0, 'x')->assertNotFound();
    }

    public function test_renaming(): void
    {
        $id = $this->upload()->json('id');

        $this->patchJson("/api/documents/{$id}", ['name' => '  Kontrata e qirasë  '])->assertOk()
            ->assertJsonPath('name', 'Kontrata e qirasë');
        $this->patchJson("/api/documents/{$id}", ['name' => '   '])->assertUnprocessable();
        $this->getJson('/api/documents')->assertJsonPath('0.name', 'Kontrata e qirasë');
    }

    public function test_deleting_removes_every_version(): void
    {
        $id = $this->upload()->json('id');
        $this->addVersion($id, self::PDF.'edited');
        $other = $this->upload(name: 'Keep me')->json('id');

        $this->deleteJson("/api/documents/{$id}")->assertNoContent();

        $this->getJson('/api/documents')->assertJsonCount(1)->assertJsonPath('0.id', $other);
        $this->getJson("/api/documents/{$id}/versions")->assertNotFound();
        $this->assertCount(1, $this->storedFiles());
    }

    public function test_things_that_do_not_exist_are_not_found(): void
    {
        $id = $this->upload()->json('id');

        $this->patchJson('/api/documents/nope', ['name' => 'x'])->assertNotFound();
        $this->deleteJson('/api/documents/nope')->assertNotFound();
        $this->get("/api/documents/{$id}/versions/9/file")->assertNotFound();
        $this->get("/api/documents/{$id}/versions/..%2f..%2flibrary/file")->assertNotFound();
    }

    public function test_a_file_left_behind_by_an_interrupted_save_is_kept_and_does_not_block_the_next_one(): void
    {
        $id = $this->upload()->json('id');
        $left = "{$this->dir}/documents/{$id}/v2.pdf";
        File::put($left, 'half a file');

        $saved = $this->addVersion($id, self::PDF.'second')->assertCreated();

        $this->get("/api/documents/{$id}/versions/{$saved->json('number')}/file")->assertOk();
        $this->assertSame(hash('sha256', self::PDF.'second'), $saved->json('sha256'));
        $this->assertSame('half a file', File::get($left));
        $this->addVersion($id, self::PDF.'third')->assertCreated();
    }
}
