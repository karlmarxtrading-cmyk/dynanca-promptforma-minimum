<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class WebHeaders
{
    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);
        $response->headers->set('Cache-Control', 'private, no-store');
        $response->headers->set('Referrer-Policy', 'no-referrer');
        $response->headers->set('X-Content-Type-Options', 'nosniff');
        $response->headers->set('X-Frame-Options', 'DENY');
        $response->headers->set('Content-Security-Policy',
            "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; ".
            "connect-src 'self'; worker-src 'self'; font-src 'self'; base-uri 'none'; ".
            "object-src 'none'; frame-ancestors 'none'; form-action 'self'");
        return $response;
    }
}
