<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureRole
{
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $user = $request->user();
        if (!$user || !$user->is_active) {
            return response()->json(['message' => 'Unauthenticated or inactive account.'], 401);
        }
        if (!$user->isRole(...$roles)) {
            return response()->json(['message' => 'You do not have permission for this action.'], 403);
        }
        return $next($request);
    }
}
