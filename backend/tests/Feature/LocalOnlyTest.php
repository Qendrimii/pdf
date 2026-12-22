<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class LocalOnlyTest extends TestCase
{
    use RefreshDatabase;

    #[DataProvider('allowed')]
    public function test_the_app_itself_is_let_in(string $host, array $headers): void
    {
        $this->getJson("http://{$host}/api/documents", $headers)->assertOk();
    }

    public static function allowed(): array
    {
        return [
            'through the dev server' => ['localhost:5173', ['Origin' => 'http://localhost:5173', 'Sec-Fetch-Site' => 'same-origin']],
            'directly' => ['127.0.0.1:8000', []],
            'typed in the address bar' => ['localhost:5173', ['Sec-Fetch-Site' => 'none']],
        ];
    }

    #[DataProvider('refused')]
    public function test_everything_else_is_refused(string $host, array $headers): void
    {
        $this->getJson("http://{$host}/api/documents", $headers)->assertForbidden();
    }

    public static function refused(): array
    {
        return [
            'another host name' => ['evil.test', []],
            'a host name that only starts like ours' => ['localhost.evil.test', []],
            'another site' => ['localhost:5173', ['Origin' => 'https://evil.test']],
            'another app on this PC' => ['localhost:5173', ['Origin' => 'http://localhost:3000']],
            'a page with a hidden origin' => ['localhost:5173', ['Origin' => 'null']],
            'an image or link on another site' => ['localhost:5173', ['Sec-Fetch-Site' => 'cross-site']],
        ];
    }

    public function test_answers_never_invite_other_sites(): void
    {
        $this->withHeaders(['Origin' => 'http://localhost:5173'])
            ->get('http://localhost:5173/api/documents')
            ->assertOk()
            ->assertHeaderMissing('Access-Control-Allow-Origin');
    }
}
