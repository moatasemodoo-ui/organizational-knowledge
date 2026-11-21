<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Rate limits for the two PUBLIC endpoints only (audit
        // 2026-11-21). Authenticated routes are deliberately NOT
        // throttled: the frontend and the test suite legitimately make
        // many calls per minute. The account lockout (5 failed logins →
        // 15 minutes) stays the first line of defence; these limits are
        // a second layer against automated hammering.
        RateLimiter::for('login', function (Request $request) {
            return Limit::perMinute(30)->by($request->input('username').'|'.$request->ip());
        });

        RateLimiter::for('reset-requests', function (Request $request) {
            return Limit::perHour(20)->by($request->ip());
        });
    }
}
