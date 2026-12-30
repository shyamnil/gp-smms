<?php

namespace App\Http\Controllers\Api;

use App\Services\Audit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class AuthController extends Controller
{
    public function login(Request $request)
    {
        $data = $request->validate([
            'login' => ['required', 'string'],
            'password' => ['required', 'string'],
            'device_name' => ['nullable', 'string', 'max:100'],
        ]);

        $throttleKey = Str::lower($data['login']) . '|' . $request->ip();
        if (RateLimiter::tooManyAttempts($throttleKey, 5)) {
            $seconds = RateLimiter::availableIn($throttleKey);
            return response()->json(['message' => "Too many sign-in attempts. Try again in {$seconds} seconds."], 429);
        }

        $user = \App\Models\User::with('role')
            ->where('email', $data['login'])->orWhere('employee_code', $data['login'])->first();

        $status = 'failed';
        if ($user && Hash::check($data['password'], $user->password)) {
            if (!$user->is_active) {
                DB::table('login_history')->insert(['user_id' => $user->id, 'email' => $user->email, 'ip_address' => $request->ip(), 'user_agent' => substr((string) $request->userAgent(), 0, 500), 'status' => 'blocked', 'logged_in_at' => now()]);
                return response()->json(['message' => 'Your account is deactivated. Contact your administrator.'], 403);
            }
            $status = 'success';
            RateLimiter::clear($throttleKey);
            $user->forceFill(['last_login_at' => now()])->save();
            $token = $user->createToken($data['device_name'] ?? 'gp-smms-web', ['*'], now()->addHours(12))->plainTextToken;
            DB::table('login_history')->insert(['user_id' => $user->id, 'email' => $user->email, 'ip_address' => $request->ip(), 'user_agent' => substr((string) $request->userAgent(), 0, 500), 'status' => 'success', 'logged_in_at' => now()]);
            Audit::log('auth.login', 'auth', 'User signed in', 'user', $user->id, null, null, $user);
            return response()->json(['token' => $token, 'user' => $this->userPayload($user)]);
        }

        RateLimiter::hit($throttleKey, 60);
        DB::table('login_history')->insert(['user_id' => $user?->id, 'email' => $data['login'], 'ip_address' => $request->ip(), 'user_agent' => substr((string) $request->userAgent(), 0, 500), 'status' => 'failed', 'logged_in_at' => now()]);
        return response()->json(['message' => 'Invalid user ID or password.'], 422);
    }

    public function me(Request $request)
    {
        $user = $request->user()->load('role');
        return response()->json(['user' => $this->userPayload($user)]);
    }

    public function logout(Request $request)
    {
        $user = $request->user();
        $request->user()->currentAccessToken()?->delete();
        Audit::log('auth.logout', 'auth', 'User signed out', 'user', $user->id, null, null, $user);
        return response()->json(['message' => 'Signed out.']);
    }

    public function changePassword(Request $request)
    {
        $data = $request->validate([
            'current_password' => ['required', 'string'],
            'password' => ['required', 'string', 'min:8', 'confirmed', 'regex:/^(?=.*[A-Za-z])(?=.*\d).+$/'],
        ]);
        $user = $request->user();
        if (!Hash::check($data['current_password'], $user->password)) {
            return response()->json(['message' => 'Current password is not correct.'], 422);
        }
        $user->password = $data['password'];
        $user->must_change_password = false;
        $user->save();
        $user->tokens()->where('id', '!=', $request->user()->currentAccessToken()->id)->delete();
        Audit::log('auth.password_changed', 'auth', 'User changed own password');
        return response()->json(['message' => 'Password changed.']);
    }

    private function userPayload($user): array
    {
        $gp = $user->gp_id ? DB::table('gram_panchayats')->where('id', $user->gp_id)->first() : null;
        $block = $user->block_id ? DB::table('blocks')->where('id', $user->block_id)->first() : null;
        $sub = $user->subdivision_id ? DB::table('subdivisions')->where('id', $user->subdivision_id)->first() : null;
        $dist = $user->district_id ? DB::table('districts')->where('id', $user->district_id)->first() : null;
        return [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'employee_code' => $user->employee_code,
            'designation' => $user->designation,
            'mobile' => $user->mobile,
            'is_active' => $user->is_active,
            'must_change_password' => $user->must_change_password,
            'role' => $user->role?->name,
            'role_label' => $user->role?->label,
            'role_level' => $user->role?->level,
            'office' => [
                'state_id' => $user->state_id,
                'district_id' => $user->district_id, 'district' => $dist?->name,
                'subdivision_id' => $user->subdivision_id, 'subdivision' => $sub?->name,
                'block_id' => $user->block_id, 'block' => $block?->name,
                'gp_id' => $user->gp_id, 'gp' => $gp?->name, 'gp_code' => $gp?->code,
            ],
            'office_name' => $gp ? $gp->name . ' Gram Panchayat' : ($block ? $block->name . ' Block' : ($sub ? $sub->name . ' Sub-Division' : ($dist ? $dist->name . ' District' : 'West Bengal'))),
            'last_login_at' => $user->last_login_at,
        ];
    }
}
