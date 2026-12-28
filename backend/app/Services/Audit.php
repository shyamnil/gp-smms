<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Request;

class Audit
{
    public static function log(string $action, string $module, string $description, ?string $recordType = null, ?int $recordId = null, ?array $old = null, ?array $new = null, ?User $user = null): void
    {
        $user ??= Auth::user();
        DB::table('audit_logs')->insert([
            'user_id' => $user?->id,
            'action' => $action,
            'module' => $module,
            'record_type' => $recordType,
            'record_id' => $recordId,
            'description' => $description,
            'ip_address' => Request::ip(),
            'user_agent' => substr((string) Request::userAgent(), 0, 500),
            'old_values' => $old ? json_encode($old, JSON_UNESCAPED_UNICODE) : null,
            'new_values' => $new ? json_encode($new, JSON_UNESCAPED_UNICODE) : null,
            'created_at' => now(),
        ]);
    }

    public static function notify(?int $userId, string $title, string $message, string $type = 'info', ?string $link = null): void
    {
        DB::table('notifications')->insert([
            'user_id' => $userId,
            'title' => $title,
            'message' => $message,
            'type' => $type,
            'link' => $link,
            'is_read' => false,
            'created_at' => now(),
        ]);
    }
}
