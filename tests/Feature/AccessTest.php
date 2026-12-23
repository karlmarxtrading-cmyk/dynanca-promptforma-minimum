<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Route;
use Tests\TestCase;

class AccessTest extends TestCase
{
    public function test_only_read_only_public_routes_remain(): void
    {
        $paths = [];
        foreach (Route::getRoutes() as $route) {
            $paths[] = $route->uri();
            $this->assertSame(['GET', 'HEAD'], $route->methods());
        }
        $this->assertEqualsCanonicalizing(['/', 'workspace', 'workspace/heavy'], $paths);
        $this->assertFalse(Route::has('login'));
    }

    public function test_old_reads_and_mutations_are_unregistered_even_with_legacy_cookie(): void
    {
        foreach ([[], ['laravel-session' => 'synthetic-legacy']] as $cookies) {
            foreach ([
                'GET' => ['/session', '/admin', '/admin/accounts'],
                'POST' => ['/login/customer', '/login/owner', '/logout', '/admin/accounts', '/admin/accounts/7/code'],
                'PATCH' => ['/admin/accounts/7'],
            ] as $method => $paths) {
                foreach ($paths as $path) {
                    $response = $this->call($method, $path, [], $cookies, [], ['HTTP_ACCEPT' => 'application/json']);
                    $response->assertNotFound()->assertHeaderMissing('Location')->assertHeaderMissing('Set-Cookie');
                }
            }
        }
    }
}
