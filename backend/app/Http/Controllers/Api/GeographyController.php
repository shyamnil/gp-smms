<?php

namespace App\Http\Controllers\Api;

use App\Services\Audit;
use App\Services\Jurisdiction;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class GeographyController extends Controller
{
    /** Public hierarchy used by filters, public portal and mobile apps. */
    public function hierarchy()
    {
        return response()->json([
            'states' => DB::table('states')->orderBy('name')->get(),
            'districts' => DB::table('districts')->orderBy('name')->get(),
            'subdivisions' => DB::table('subdivisions')->orderBy('name')->get(),
            'blocks' => DB::table('blocks')->orderBy('name')->get(),
            'gram_panchayats' => DB::table('gram_panchayats')->orderBy('name')->get(),
        ]);
    }

    /** Authenticated options for forms, limited to the actor's jurisdiction. */
    public function options(Request $request)
    {
        $actor = $request->user();
        $gps = DB::table('gram_panchayats')->orderBy('name');
        if (!in_array($actor->role?->name, ['super_admin', 'state_admin'], true)) $gps->whereIn('id', Jurisdiction::gpSubquery($actor));
        return response()->json([
            'districts' => DB::table('districts')->orderBy('name')->get(),
            'subdivisions' => DB::table('subdivisions')->orderBy('name')->get(),
            'blocks' => DB::table('blocks')->orderBy('name')->get(),
            'gram_panchayats' => $gps->get(),
            'financial_years' => DB::table('financial_years')->orderByDesc('name')->get(),
            'funds' => DB::table('funds')->where('is_active', 1)->orderBy('name')->get(),
            'scheme_categories' => ['Roads & Bridges', 'Drinking Water', 'Sanitation', 'Drainage', 'Street Lighting', 'Education', 'Health', 'Irrigation', 'Community Infrastructure', 'Social Welfare', 'Other'],
            'inspection_officers' => DB::table('users')->join('roles', 'roles.id', '=', 'users.role_id')->where('roles.name', 'inspection_user')->where('users.is_active', 1)->select('users.id', 'users.name', 'users.email', 'users.designation', 'users.district_id', 'users.subdivision_id', 'users.block_id', 'users.gp_id')->orderBy('users.name')->get(),
            'defaults' => config('gp.default_inspection'),
        ]);
    }

    public function gpProfile(Request $request, ?int $gpId = null)
    {
        $gpId = $gpId ?: ($request->user()->gp_id ?: $request->query('gp_id'));
        if (!$gpId) return response()->json(['message' => 'Select a Gram Panchayat.'], 422);
        if (!Jurisdiction::canAccessGp($request->user(), (int) $gpId)) return response()->json(['message' => 'This Gram Panchayat is outside your jurisdiction.'], 403);
        $gp = DB::table('gram_panchayats')->join('blocks', 'blocks.id', '=', 'gram_panchayats.block_id')
            ->join('subdivisions', 'subdivisions.id', '=', 'gram_panchayats.subdivision_id')
            ->join('districts', 'districts.id', '=', 'gram_panchayats.district_id')
            ->where('gram_panchayats.id', $gpId)
            ->select('gram_panchayats.*', 'blocks.name as block_name', 'subdivisions.name as subdivision_name', 'districts.name as district_name')->first();
        $profile = DB::table('gp_profiles')->where('gp_id', $gpId)->first();
        return response()->json(['gp' => $gp, 'profile' => $profile, 'sansads' => DB::table('sansads')->where('gp_id', $gpId)->orderBy('number')->get(), 'staff' => DB::table('staff')->where('gp_id', $gpId)->orderBy('id')->get(), 'members' => DB::table('sansad_members')->join('sansads', 'sansads.id', '=', 'sansad_members.sansad_id')->where('sansads.gp_id', $gpId)->select('sansad_members.*', 'sansads.number as sansad_number')->orderBy('sansads.number')->get()]);
    }

    public function updateGpProfile(Request $request, int $gpId)
    {
        $actor = $request->user();
        if (!$actor->isRole('gp_admin', 'block_admin', 'subdivision_admin', 'district_admin', 'state_admin', 'super_admin')) return response()->json(['message' => 'You cannot update GP contact information.'], 403);
        if (!Jurisdiction::canAccessGp($actor, $gpId)) return response()->json(['message' => 'This Gram Panchayat is outside your jurisdiction.'], 403);
        $data = $request->validate([
            'contact_person' => ['required', 'string', 'max:150'],
            'mobile' => ['required', 'digits:10'],
            'alt_mobile' => ['nullable', 'digits:10'],
            'email' => ['nullable', 'email', 'max:150'],
            'office_contact' => ['nullable', 'string', 'max:20'],
        ]);
        $old = DB::table('gp_profiles')->where('gp_id', $gpId)->first();
        DB::table('gp_profiles')->updateOrInsert(['gp_id' => $gpId], array_merge($data, ['updated_at' => now(), 'created_at' => $old->created_at ?? now()]));
        Audit::log('gp_profile.update', 'gp_profile', 'Updated GP contact information (only contact fields)', 'gp', $gpId, $old ? (array) $old : null, $data);
        return response()->json(['message' => 'GP contact information updated. Master GP details can only be changed by higher-level administrators.', 'profile' => DB::table('gp_profiles')->where('gp_id', $gpId)->first()]);
    }

    public function storeSansad(Request $request)
    {
        $data = $request->validate([
            'gp_id' => ['required', 'integer', 'exists:gram_panchayats,id'],
            'number' => ['required', 'integer', 'min:1', 'max:999', Rule::unique('sansads')->where(fn ($q) => $q->where('gp_id', $request->gp_id))],
            'name' => ['required', 'string', 'max:150'],
            'population' => ['nullable', 'integer', 'min:0'],
        ]);
        $this->assertGpWritable($request, (int) $data['gp_id']);
        $id = DB::table('sansads')->insertGetId(array_merge($data, ['population' => $data['population'] ?? 0, 'created_at' => now(), 'updated_at' => now()]));
        Audit::log('sansad.create', 'sansads', "Added Sansad {$data['number']} – {$data['name']}", 'sansad', $id, null, $data);
        return response()->json(['message' => 'Sansad added.', 'id' => $id], 201);
    }

    public function updateSansad(Request $request, int $id)
    {
        $sansad = DB::table('sansads')->find($id);
        if (!$sansad) return response()->json(['message' => 'Sansad not found.'], 404);
        $this->assertGpWritable($request, (int) $sansad->gp_id);
        $data = $request->validate([
            'number' => ['required', 'integer', 'min:1', 'max:999', Rule::unique('sansads')->where(fn ($q) => $q->where('gp_id', $sansad->gp_id))->ignore($id)],
            'name' => ['required', 'string', 'max:150'], 'population' => ['nullable', 'integer', 'min:0'],
        ]);
        DB::table('sansads')->where('id', $id)->update(array_merge($data, ['updated_at' => now()]));
        Audit::log('sansad.update', 'sansads', "Updated Sansad #{$id}", 'sansad', $id, (array) $sansad, $data);
        return response()->json(['message' => 'Sansad updated.']);
    }

    public function destroySansad(Request $request, int $id)
    {
        $sansad = DB::table('sansads')->find($id);
        if (!$sansad) return response()->json(['message' => 'Sansad not found.'], 404);
        $this->assertGpWritable($request, (int) $sansad->gp_id);
        if (DB::table('activities')->where('sansad_id', $id)->exists()) return response()->json(['message' => 'This Sansad is used by activities and cannot be deleted.'], 422);
        DB::table('sansads')->where('id', $id)->delete();
        Audit::log('sansad.delete', 'sansads', "Deleted Sansad #{$id}", 'sansad', $id, (array) $sansad);
        return response()->json(['message' => 'Sansad deleted.']);
    }

    public function storeMember(Request $request, int $sansadId)
    {
        $sansad = DB::table('sansads')->find($sansadId);
        if (!$sansad) return response()->json(['message' => 'Sansad not found.'], 404);
        $this->assertGpWritable($request, (int) $sansad->gp_id);
        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'], 'designation' => ['nullable', 'string', 'max:100'],
            'mobile' => ['nullable', 'digits:10'], 'gender' => ['nullable', 'string', 'max:20'], 'ward_no' => ['nullable', 'string', 'max:20'],
        ]);
        $id = DB::table('sansad_members')->insertGetId(array_merge($data, ['sansad_id' => $sansadId, 'designation' => $data['designation'] ?? 'Sansad Member', 'created_at' => now(), 'updated_at' => now()]));
        Audit::log('sansad_member.create', 'sansads', "Added member {$data['name']} to Sansad {$sansad->number}", 'sansad_member', $id, null, $data);
        return response()->json(['message' => 'Sansad member added.', 'id' => $id], 201);
    }

    public function updateMember(Request $request, int $id)
    {
        $member = DB::table('sansad_members')->find($id);
        if (!$member) return response()->json(['message' => 'Member not found.'], 404);
        $sansad = DB::table('sansads')->find($member->sansad_id);
        $this->assertGpWritable($request, (int) $sansad->gp_id);
        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'], 'designation' => ['nullable', 'string', 'max:100'],
            'mobile' => ['nullable', 'digits:10'], 'gender' => ['nullable', 'string', 'max:20'], 'ward_no' => ['nullable', 'string', 'max:20'],
        ]);
        DB::table('sansad_members')->where('id', $id)->update(array_merge($data, ['designation' => $data['designation'] ?? 'Sansad Member', 'updated_at' => now()]));
        Audit::log('sansad_member.update', 'sansads', "Updated member #{$id}", 'sansad_member', $id, (array) $member, $data);
        return response()->json(['message' => 'Sansad member updated.']);
    }

    public function destroyMember(Request $request, int $id)
    {
        $member = DB::table('sansad_members')->find($id);
        if (!$member) return response()->json(['message' => 'Member not found.'], 404);
        $sansad = DB::table('sansads')->find($member->sansad_id);
        $this->assertGpWritable($request, (int) $sansad->gp_id);
        DB::table('sansad_members')->where('id', $id)->delete();
        Audit::log('sansad_member.delete', 'sansads', "Deleted member #{$id}", 'sansad_member', $id, (array) $member);
        return response()->json(['message' => 'Sansad member deleted.']);
    }

    public function storeStaff(Request $request)
    {
        $data = $request->validate([
            'gp_id' => ['required', 'integer', 'exists:gram_panchayats,id'], 'name' => ['required', 'string', 'max:150'],
            'designation' => ['required', 'string', 'max:120'], 'mobile' => ['nullable', 'digits:10'],
            'email' => ['nullable', 'email', 'max:150'], 'employee_code' => ['nullable', 'string', 'max:40'],
        ]);
        $this->assertGpWritable($request, (int) $data['gp_id']);
        $id = DB::table('staff')->insertGetId(array_merge($data, ['created_at' => now(), 'updated_at' => now()]));
        Audit::log('staff.create', 'staff', "Added staff {$data['name']}", 'staff', $id, null, $data);
        return response()->json(['message' => 'Staff member added.', 'id' => $id], 201);
    }

    public function updateStaff(Request $request, int $id)
    {
        $staff = DB::table('staff')->find($id);
        if (!$staff) return response()->json(['message' => 'Staff member not found.'], 404);
        $this->assertGpWritable($request, (int) $staff->gp_id);
        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'], 'designation' => ['required', 'string', 'max:120'],
            'mobile' => ['nullable', 'digits:10'], 'email' => ['nullable', 'email', 'max:150'], 'employee_code' => ['nullable', 'string', 'max:40'],
        ]);
        DB::table('staff')->where('id', $id)->update(array_merge($data, ['updated_at' => now()]));
        Audit::log('staff.update', 'staff', "Updated staff #{$id}", 'staff', $id, (array) $staff, $data);
        return response()->json(['message' => 'Staff member updated.']);
    }

    public function destroyStaff(Request $request, int $id)
    {
        $staff = DB::table('staff')->find($id);
        if (!$staff) return response()->json(['message' => 'Staff member not found.'], 404);
        $this->assertGpWritable($request, (int) $staff->gp_id);
        DB::table('staff')->where('id', $id)->delete();
        Audit::log('staff.delete', 'staff', "Deleted staff #{$id}", 'staff', $id, (array) $staff);
        return response()->json(['message' => 'Staff member deleted.']);
    }

    private function assertGpWritable(Request $request, int $gpId): void
    {
        $actor = $request->user();
        if (!$actor->isRole('gp_admin', 'block_admin', 'subdivision_admin', 'district_admin', 'state_admin', 'super_admin')) abort(403, 'You cannot modify GP records.');
        if (!Jurisdiction::canAccessGp($actor, $gpId)) abort(403, 'This Gram Panchayat is outside your jurisdiction.');
    }
}
