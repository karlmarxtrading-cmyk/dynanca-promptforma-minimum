<?php

use App\Http\Middleware\WebHeaders;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

return Application::configure(basePath: dirname(__DIR__))
    // Read-only pages use global middleware without starting the web session.
    ->withRouting(using: function () {
        require __DIR__.'/../routes/web.php';
    })
    ->withMiddleware(function (Middleware $middleware) {
        $middleware->append(WebHeaders::class);
        if ($proxies = env('TRUSTED_PROXIES')) {
            $middleware->trustProxies(at: array_map('trim', explode(',', $proxies)));
        }
    })
    ->withExceptions(function (Exceptions $exceptions) {
        $exceptions->report(function (Throwable $e) {
            // Keep detailed request data out of logs.
            logger()->error('Application error', ['type' => $e::class, 'line' => $e->getLine()]);
            return false;
        });
        $exceptions->render(function (Throwable $e, Request $request) {
            if ($request->expectsJson() || !$request->isMethod('GET')) {
                $status = $e instanceof HttpExceptionInterface ? $e->getStatusCode() : 500;
                $headers = $e instanceof HttpExceptionInterface ? $e->getHeaders() : [];
                return response()->json(['error' => (string) $status], $status, $headers);
            }
        });
    })->create();
