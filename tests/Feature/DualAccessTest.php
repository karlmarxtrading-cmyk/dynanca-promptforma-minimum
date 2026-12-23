<?php

namespace Tests\Feature;

use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Support\Facades\Event;
use Tests\TestCase;

class DualAccessTest extends TestCase
{
    public function test_stateless_pages_with_and_without_stale_identity(): void
    {
        $queries = [];
        Event::listen(QueryExecuted::class, function ($q) use (&$queries) { $queries[] = $q->sql; });
        $this->assertNull(config('database.default'));
        $this->assertNotSame('database', config('cache.default'));
        $this->assertNotSame('database', config('session.driver'));
        $pages = [];
        foreach ([[], ['laravel-session' => 'synthetic-legacy', 'XSRF-TOKEN' => 'old']] as $cookies) {
            $this->call('GET', '/', [], $cookies)->assertStatus(302)->assertRedirect('/workspace')->assertHeaderMissing('Set-Cookie');
            foreach (['/workspace', '/workspace/heavy'] as $path) {
                $r = $this->call('GET', $path, [], $cookies)->assertOk()->assertViewIs('app')
                    ->assertHeaderMissing('Set-Cookie')->assertHeader('Referrer-Policy', 'no-referrer')
                    ->assertHeader('X-Content-Type-Options', 'nosniff')->assertHeader('X-Frame-Options', 'DENY')
                    ->assertSee('id="root"', false)->assertDontSee('synthetic-legacy');
                foreach (['account', 'role', 'csrf-token'] as $meta) {
                    $r->assertDontSee('name="'.$meta.'"', false);
                }
                foreach (['private', 'no-store'] as $key) {
                    $this->assertTrue($r->headers->hasCacheControlDirective($key));
                }
                $policy = explode('; ', $r->headers->get('Content-Security-Policy'));
                foreach (["default-src 'none'", "script-src 'self'", "connect-src 'self'", "worker-src 'self'", "frame-ancestors 'none'"] as $directive) {
                    $this->assertContains($directive, $policy);
                }
                $this->assertFalse(request()->hasSession());
                $pages[$path] ??= $r->getContent();
                $this->assertSame($pages[$path], $r->getContent());
            }
        }
        $this->assertSame([], $queries);
    }
}
