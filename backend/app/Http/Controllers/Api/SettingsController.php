<?php

namespace App\Http\Controllers\Api;

use App\Services\Audit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class SettingsController extends Controller
{
    /** Current geo-fence radius in metres (saved setting, else config default; allowed 50-5000). */
    public static function geoFence(): int
    {
        $saved = DB::table('system_settings')->where('key', 'geo_fence_meters')->value('value');
        $meters = $saved !== null ? (int) $saved : (int) config('gp.geo_fence_meters', 500);
        return ($meters >= 50 && $meters <= 5000) ? $meters : (int) config('gp.geo_fence_meters', 500);
    }

    public function index()
    {
        return response()->json([
            'inspection_thresholds' => InspectionController::thresholds(),
            'geo_fence_meters' => self::geoFence(),
            'meta' => ['app_name' => config('gp.app_name'), 'version' => config('gp.version'), 'state' => config('gp.state_name'), 'department' => config('gp.department')],
        ]);
    }

    public function update(Request $request)
    {
        $actor = $request->user();
        if (!$actor->isRole('state_admin', 'super_admin')) return response()->json(['message' => 'Only State Admin can configure inspection thresholds and boundary rules.'], 403);
        $data = $request->validate([
            'below_policy' => ['required', Rule::in(['GP Level (self-inspection)', 'Sub-Division', 'Joint Block and Sub-Division', 'No inspection'])],
            'middle_from' => ['required', 'numeric', 'min:1', 'max:100000000'],
            'middle_to' => ['required', 'numeric', 'gt:middle_from', 'max:1000000000'],
            'high_authority' => ['nullable', 'string', 'max:100'],
            'geo_fence_meters' => ['nullable', 'integer', 'min:50', 'max:5000'],
        ]);
        $thresholds = [
            'below_policy' => $data['below_policy'],
            'middle_from' => (float) $data['middle_from'],
            'middle_to' => (float) $data['middle_to'],
            'middle_authority' => 'Sub-Division',
            'high_authority' => $data['high_authority'] ?? 'Joint Block and Sub-Division',
        ];
        $old = InspectionController::thresholds();
        $geoOld = self::geoFence();
        $geoNew = (int) ($data['geo_fence_meters'] ?? $geoOld);
        DB::table('system_settings')->updateOrInsert(['key' => 'inspection_thresholds'], ['value' => json_encode($thresholds), 'group' => 'inspection', 'updated_by' => $actor->id, 'updated_at' => now(), 'created_at' => now()]);
        DB::table('system_settings')->updateOrInsert(['key' => 'geo_fence_meters'], ['value' => (string) $geoNew, 'group' => 'geo', 'updated_by' => $actor->id, 'updated_at' => now(), 'created_at' => now()]);
        Audit::log('settings.inspection_thresholds', 'settings', 'Updated inspection thresholds, boundary rules and geo-fence radius', 'setting', null, ['thresholds' => $old, 'geo_fence_meters' => $geoOld], ['thresholds' => $thresholds, 'geo_fence_meters' => $geoNew]);
        return response()->json(['message' => 'Inspection thresholds, boundary rules and geo-fence radius updated. New inspection requests will use these rules.', 'inspection_thresholds' => $thresholds, 'geo_fence_meters' => $geoNew]);
    }

    public function notifications(Request $request)
    {
        $uid = $request->user()->id;
        $rows = DB::table('notifications')->where('user_id', $uid)->orderByDesc('id')->limit(50)->get();
        return response()->json(['data' => $rows, 'unread' => DB::table('notifications')->where('user_id', $uid)->where('is_read', 0)->count()]);
    }

    public function markRead(Request $request, int $id)
    {
        DB::table('notifications')->where('id', $id)->where('user_id', $request->user()->id)->update(['is_read' => 1]);
        return response()->json(['message' => 'Notification marked as read.']);
    }

    public function markAllRead(Request $request)
    {
        DB::table('notifications')->where('user_id', $request->user()->id)->update(['is_read' => 1]);
        return response()->json(['message' => 'All notifications marked as read.']);
    }
}
