<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * There is no login, so only this app, opened on this PC, may talk to the API.
 * Without this, any website open in the same browser could try to read the library.
 */
class LocalOnly
{
    public function handle(Request $request, Closure $next): Response
    {
        $origin = $request->headers->get('Origin');
        $site = $request->headers->get('Sec-Fetch-Site');

        abort_unless(
            in_array($request->getHost(), ['localhost', '127.0.0.1'], true)
            && ($origin === null || $origin === 'http://'.$request->getHttpHost())
            && ($site === null || in_array($site, ['same-origin', 'none'], true)),
            403,
        );

        return $next($request);
    }
}
