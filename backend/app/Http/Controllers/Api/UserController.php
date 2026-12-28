<?php

namespace App\Http\Controllers\Api;

use App\Exports\ArrayExport;
use App\Imports\ArrayImport;
use App\Models\User;
use App\Services\Audit;
use App\Services\Jurisdiction;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Maatwebsite\Excel\Facades\Excel;

class UserController extends Controller
{
    public function index(Request $request)
    {
        $actor = $request->user();
        $q = DB::table('users')
            ->join('roles', 'roles.id', '=', 'users.role_id')
            ->leftJoin('districts', 'districts.id', '=', 'users.district_id')
            ->leftJoin('subdivisions', 'subdivisions.id', '=', 'users.subdivision_id')
            ->leftJoin('blocks', 'blocks.id', '=', 'users.block_id')
            ->leftJoin('gram_panchayats', 'gram_panchayats.id', '=', 'users.gp_id')
            ->whereNull('users.deleted_at')
            ->select('users.id', 'users.name', 'users.email', 'users.employee_code', 'users.designation', 'users.mobile', 'users.is_active', 'users.last_login_at', 'users.must_change_password',
                'roles.name as role', 'roles.label as role_label', 'roles.level as role_level', 'users.role_id',
                'districts.name as district', 'subdivisions.name as subdivision', 'blocks.name as block', 'gram_panchayats.name as gp', 'users.gp_id', 'users.block_id', 'users.subdivision_id', 'users.district_id');
        Jurisdiction::scopeUsers($q, $actor);
        if (!$actor->isRole('super_admin')) $q->where('roles.name', '!=', 'super_admin');
        if ($request->filled('q')) {
            $term = '%' . $request->q . '%';
            $q->where(fn ($w) => $w->where('users.name', 'like', $term)->orWhere('users.email', 'like', $term)->orWhere('users.employee_code', 'like', $term)->orWhere('users.mobile', 'like', $term));
        }
        if ($request->filled('role')) $q->where('roles.name', $request->role);
        if ($request->filled('status')) $q->where('users.is_active', $request->status === 'active' ? 1 : 0);
        $rows = $q->orderByDesc('users.id')->limit(500)->get();
        return response()->json(['data' => $rows, 'creatable_roles' => Jurisdiction::creatableRoles($actor)]);
    }

    public function store(Request $request)
    {
        $actor = $request->user();
        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'email' => ['required', 'email', 'max:150', 'unique:users,email'],
            'employee_code' => ['nullable', 'string', 'max:40', 'unique:users,employee_code'],
            'password' => ['required', 'string', 'min:8', 'regex:/^(?=.*[A-Za-z])(?=.*\d).+$/'],
            'role_id' => ['required', 'integer', 'exists:roles,id'],
            'designation' => ['nullable', 'string', 'max:120'],
            'mobile' => ['nullable', 'digits:10'],
            'district_id' => ['nullable', 'integer'],
            'subdivision_id' => ['nullable', 'integer'],
            'block_id' => ['nullable', 'integer'],
            'gp_id' => ['nullable', 'integer'],
        ]);
        $role = DB::table('roles')->find($data['role_id']);
        if (!in_array($role->name, Jurisdiction::creatableRoles($actor), true)) {
            return response()->json(['message' => 'You cannot create a user with this role.'], 403);
        }
        [$geo, $error] = $this->resolveGeography($data, $role->name, $actor);
        if ($error) return response()->json(['message' => $error, 'errors' => ['geography' => [$error]]], 422);

        $id = DB::table('users')->insertGetId([
            'name' => $data['name'], 'email' => strtolower($data['email']), 'employee_code' => $data['employee_code'] ?? null,
            'password' => Hash::make($data['password']), 'role_id' => $role->id,
            'state_id' => 1, 'district_id' => $geo['district_id'] ?? null, 'subdivision_id' => $geo['subdivision_id'] ?? null,
            'block_id' => $geo['block_id'] ?? null, 'gp_id' => $geo['gp_id'] ?? null,
            'designation' => $data['designation'] ?? $role->label, 'mobile' => $data['mobile'] ?? null,
            'is_active' => true, 'must_change_password' => true, 'created_at' => now(), 'updated_at' => now(),
        ]);
        // Keep the user_roles and user_offices tables in sync for audit/history.
        DB::table('user_roles')->insert(['user_id' => $id, 'role_id' => $role->id, 'start_date' => now()->toDateString(), 'is_primary' => true, 'created_at' => now(), 'updated_at' => now()]);
        DB::table('user_offices')->insert(['user_id' => $id, 'office_level' => $role->name, 'office_id' => $geo['gp_id'] ?? $geo['block_id'] ?? $geo['subdivision_id'] ?? $geo['district_id'] ?? 1, 'office_name' => $geo['office_name'] ?? 'West Bengal', 'created_at' => now(), 'updated_at' => now()]);
        Audit::log('user.create', 'users', "Created user {$data['email']} as {$role->label}", 'user', $id, null, ['email' => $data['email'], 'role' => $role->name]);
        Audit::notify($id, 'Welcome to GP-SMMS', 'Your account is active. Change your temporary password after first sign-in.', 'success', '/admin');
        return response()->json(['message' => 'User created successfully.', 'id' => $id], 201);
    }

    public function update(Request $request, int $id)
    {
        $actor = $request->user();
        $target = DB::table('users')->join('roles', 'roles.id', '=', 'users.role_id')->where('users.id', $id)->select('users.*', 'roles.name as role_name')->first();
        if (!$target) return response()->json(['message' => 'User not found.'], 404);
        $this->assertCanManage($actor, $target->role_name, $target);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'email' => ['required', 'email', 'max:150', Rule::unique('users', 'email')->ignore($id)],
            'employee_code' => ['nullable', 'string', 'max:40', Rule::unique('users', 'employee_code')->ignore($id)],
            'designation' => ['nullable', 'string', 'max:120'],
            'mobile' => ['nullable', 'digits:10'],
            'role_id' => ['required', 'integer', 'exists:roles,id'],
            'district_id' => ['nullable', 'integer'], 'subdivision_id' => ['nullable', 'integer'], 'block_id' => ['nullable', 'integer'], 'gp_id' => ['nullable', 'integer'],
        ]);
        $role = DB::table('roles')->find($data['role_id']);
        $allowed = Jurisdiction::creatableRoles($actor);
        if ($actor->isRole('super_admin')) $allowed[] = 'super_admin';
        if (!in_array($role->name, $allowed, true)) return response()->json(['message' => 'You cannot assign this role.'], 403);
        [$geo, $error] = $this->resolveGeography($data, $role->name, $actor);
        if ($error) return response()->json(['message' => $error, 'errors' => ['geography' => [$error]]], 422);

        DB::table('users')->where('id', $id)->update([
            'name' => $data['name'], 'email' => strtolower($data['email']), 'employee_code' => $data['employee_code'] ?? null,
            'role_id' => $role->id, 'district_id' => $geo['district_id'] ?? null, 'subdivision_id' => $geo['subdivision_id'] ?? null,
            'block_id' => $geo['block_id'] ?? null, 'gp_id' => $geo['gp_id'] ?? null,
            'designation' => $data['designation'] ?? null, 'mobile' => $data['mobile'] ?? null, 'updated_at' => now(),
        ]);
        if ($target->role_id != $role->id) {
            DB::table('user_roles')->where('user_id', $id)->update(['end_date' => now()->toDateString(), 'updated_at' => now()]);
            DB::table('user_roles')->insert(['user_id' => $id, 'role_id' => $role->id, 'start_date' => now()->toDateString(), 'is_primary' => true, 'created_at' => now(), 'updated_at' => now()]);
            DB::table('user_offices')->where('user_id', $id)->delete();
            DB::table('user_offices')->insert(['user_id' => $id, 'office_level' => $role->name, 'office_id' => $geo['gp_id'] ?? $geo['block_id'] ?? $geo['subdivision_id'] ?? $geo['district_id'] ?? 1, 'office_name' => $geo['office_name'] ?? 'West Bengal', 'created_at' => now(), 'updated_at' => now()]);
        }
        Audit::log('user.update', 'users', "Updated user {$target->email}", 'user', $id, ['name' => $target->name], ['name' => $data['name'], 'role' => $role->name]);
        return response()->json(['message' => 'User updated successfully.']);
    }

    public function toggle(Request $request, int $id)
    {
        $actor = $request->user();
        $target = DB::table('users')->join('roles', 'roles.id', '=', 'users.role_id')->where('users.id', $id)->select('users.*', 'roles.name as role_name')->first();
        if (!$target) return response()->json(['message' => 'User not found.'], 404);
        if ($actor->id === $target->id) return response()->json(['message' => 'You cannot deactivate your own account.'], 422);
        $this->assertCanManage($actor, $target->role_name, $target);
        $new = !$target->is_active;
        DB::table('users')->where('id', $id)->update(['is_active' => $new, 'updated_at' => now()]);
        if (!$new) DB::table('personal_access_tokens')->where('tokenable_type', User::class)->where('tokenable_id', $id)->delete();
        Audit::log('user.toggle', 'users', ($new ? 'Activated ' : 'Deactivated ') . $target->email, 'user', $id, ['is_active' => (bool) $target->is_active], ['is_active' => $new]);
        return response()->json(['message' => $new ? 'Account activated.' : 'Account deactivated.', 'is_active' => $new]);
    }

    public function resetPassword(Request $request, int $id)
    {
        $actor = $request->user();
        $target = DB::table('users')->join('roles', 'roles.id', '=', 'users.role_id')->where('users.id', $id)->select('users.*', 'roles.name as role_name')->first();
        if (!$target) return response()->json(['message' => 'User not found.'], 404);
        $this->assertCanManage($actor, $target->role_name, $target);
        $temp = 'Wb@' . Str::upper(Str::random(4)) . random_int(1000, 9999);
        DB::table('users')->where('id', $id)->update(['password' => Hash::make($temp), 'must_change_password' => true, 'updated_at' => now()]);
        DB::table('personal_access_tokens')->where('tokenable_type', User::class)->where('tokenable_id', $id)->delete();
        Audit::log('user.reset_password', 'users', "Reset password for {$target->email}", 'user', $id);
        Audit::notify($id, 'Password reset', 'An administrator reset your password. Sign in with the temporary password and change it.', 'warning');
        return response()->json(['message' => 'Password reset. Share the temporary password securely.', 'temporary_password' => $temp]);
    }

    public function logs(Request $request)
    {
        $actor = $request->user();
        $q = DB::table('audit_logs')->leftJoin('users', 'users.id', '=', 'audit_logs.user_id')
            ->select('audit_logs.*', 'users.name as user_name', 'users.email as user_email');
        if (!in_array($actor->role?->name, ['super_admin', 'state_admin', 'district_admin', 'subdivision_admin', 'block_admin'], true)) {
            $q->where('audit_logs.user_id', $actor->id);
        } else {
            $ids = Jurisdiction::scopeUsers(DB::table('users')->select('users.id'), $actor)->pluck('id')->all();
            $q->whereIn('audit_logs.user_id', $ids);
        }
        if ($request->filled('module')) $q->where('audit_logs.module', $request->module);
        if ($request->filled('user_id')) $q->where('audit_logs.user_id', $request->user_id);
        if ($request->filled('q')) $q->where('audit_logs.description', 'like', '%' . $request->q . '%');
        return response()->json($q->orderByDesc('audit_logs.id')->limit(300)->get());
    }

    public function roles()
    {
        $roles = DB::table('roles')->orderBy('level')->get();
        $permissions = DB::table('permissions')->orderBy('label')->get();
        $matrix = DB::table('role_permissions')->get()->groupBy('role_id');
        return response()->json(['roles' => $roles, 'permissions' => $permissions, 'matrix' => $matrix]);
    }

    public function bulkTemplate(Request $request)
    {
        $headings = ['name', 'email', 'employee_code', 'role', 'designation', 'mobile', 'district_code', 'subdivision_code', 'block_code', 'gp_code'];
        $rows = [
            ['EXAMPLE – delete this row before upload', 'example@wb.gov.in', 'EMP-000', 'gp_admin', 'GP Secretary', '9876543210', 'PUR', 'PUR-SAD', 'PUR-SAD-1', 'PUR-SAD-1-01'],
        ];
        return Excel::download(new ArrayExport($headings, $rows), 'GP-SMMS-Bulk-User-Template.xlsx');
    }

    public function bulkImport(Request $request)
    {
        $request->validate(['file' => ['required', 'file', 'mimes:xlsx,xls,csv', 'max:5120']]);
        $actor = $request->user();
        $rows = Excel::toArray(new ArrayImport, $request->file('file'))[0] ?? [];
        if (count($rows) < 2) return response()->json(['message' => 'The file has no data rows.'], 422);
        $headings = array_map(fn ($h) => strtolower(trim((string) $h)), array_shift($rows));
        $required = ['name', 'email', 'role'];
        $errors = [];
        $valid = [];
        $seenEmails = [];
        $allowedRoles = Jurisdiction::creatableRoles($actor);
        $roles = DB::table('roles')->pluck('id', 'name');
        foreach ($rows as $i => $row) {
            $rowNo = $i + 2;
            if (count(array_filter($row, fn ($v) => trim((string) $v) !== '')) === 0) continue;
            $r = [];
            foreach ($headings as $k => $h) $r[$h] = isset($row[$k]) ? trim((string) $row[$k]) : '';
            if (($r['email'] ?? '') === 'example@wb.gov.in' || str_starts_with($r['name'] ?? '', 'EXAMPLE')) continue;
            $rowErrors = [];
            foreach ($required as $req) if (($r[$req] ?? '') === '') $rowErrors[] = "{$req} is required";
            if (!filter_var($r['email'] ?? '', FILTER_VALIDATE_EMAIL)) $rowErrors[] = 'email is not valid';
            if (isset($seenEmails[strtolower($r['email'] ?? '')])) $rowErrors[] = 'duplicate email in file';
            if (DB::table('users')->where('email', strtolower($r['email'] ?? ''))->exists()) $rowErrors[] = 'email already exists';
            if (!in_array($r['role'] ?? '', $allowedRoles, true)) $rowErrors[] = 'role is not allowed for your account';
            if (($r['mobile'] ?? '') !== '' && !preg_match('/^\d{10}$/', $r['mobile'])) $rowErrors[] = 'mobile must be 10 digits';
            if ($rowErrors) { $errors[] = ['row' => $rowNo, 'email' => $r['email'] ?? '', 'messages' => $rowErrors]; continue; }
            $roleName = $r['role'];
            $data = [
                'district_id' => null, 'subdivision_id' => null, 'block_id' => null, 'gp_id' => null,
            ];
            if (!empty($r['gp_code'])) {
                $gp = DB::table('gram_panchayats')->where('code', $r['gp_code'])->first();
                if (!$gp) $rowErrors[] = 'gp_code not found'; else { $data['gp_id'] = $gp->id; $data['block_id'] = $gp->block_id; $data['subdivision_id'] = $gp->subdivision_id; $data['district_id'] = $gp->district_id; }
            }
            if (!empty($r['block_code'])) {
                $b = DB::table('blocks')->where('code', $r['block_code'])->first();
                if (!$b) $rowErrors[] = 'block_code not found'; else { $data['block_id'] = $b->id; $data['subdivision_id'] = $b->subdivision_id; $data['district_id'] = $b->district_id; }
            }
            if (!empty($r['subdivision_code'])) {
                $s = DB::table('subdivisions')->where('code', $r['subdivision_code'])->first();
                if (!$s) $rowErrors[] = 'subdivision_code not found'; else { $data['subdivision_id'] = $s->id; $data['district_id'] = $s->district_id; }
            }
            if (!empty($r['district_code'])) {
                $d = DB::table('districts')->where('code', $r['district_code'])->first();
                if (!$d) $rowErrors[] = 'district_code not found'; else { $data['district_id'] = $d->id; }
            }
            if ($rowErrors) { $errors[] = ['row' => $rowNo, 'email' => $r['email'], 'messages' => $rowErrors]; continue; }
            [$geo, $geoError] = $this->resolveGeography($data, $roleName, $actor);
            if ($geoError) { $errors[] = ['row' => $rowNo, 'email' => $r['email'], 'messages' => [$geoError]]; continue; }
            $seenEmails[strtolower($r['email'])] = true;
            $valid[] = ['row' => $r, 'role' => $roleName, 'role_id' => $roles[$roleName], 'geo' => $geo];
        }
        if ($errors) {
            return response()->json(['message' => 'Validation failed. No users were imported. Fix the listed rows and upload again.', 'errors' => $errors, 'valid_rows' => count($valid), 'invalid_rows' => count($errors)], 422);
        }
        if ($request->boolean('validate_only')) {
            return response()->json(['message' => 'Validation passed. Ready to import.', 'valid_rows' => count($valid), 'errors' => []]);
        }
        $created = [];
        DB::transaction(function () use ($valid, &$created) {
            foreach ($valid as $v) {
                $r = $v['row'];
                $temp = 'Wb@' . Str::upper(Str::random(3)) . random_int(10000, 99999);
                $id = DB::table('users')->insertGetId([
                    'name' => $r['name'], 'email' => strtolower($r['email']), 'employee_code' => ($r['employee_code'] ?? '') ?: null,
                    'password' => Hash::make($temp), 'role_id' => $v['role_id'], 'state_id' => 1,
                    'district_id' => $v['geo']['district_id'] ?? null, 'subdivision_id' => $v['geo']['subdivision_id'] ?? null,
                    'block_id' => $v['geo']['block_id'] ?? null, 'gp_id' => $v['geo']['gp_id'] ?? null,
                    'designation' => ($r['designation'] ?? '') ?: null, 'mobile' => ($r['mobile'] ?? '') ?: null,
                    'is_active' => true, 'must_change_password' => true, 'created_at' => now(), 'updated_at' => now(),
                ]);
                DB::table('user_roles')->insert(['user_id' => $id, 'role_id' => $v['role_id'], 'start_date' => now()->toDateString(), 'is_primary' => true, 'created_at' => now(), 'updated_at' => now()]);
                $created[] = ['name' => $r['name'], 'email' => strtolower($r['email']), 'role' => $v['role'], 'temporary_password' => $temp];
            }
        });
        Audit::log('user.bulk_import', 'users', 'Bulk imported ' . count($created) . ' users', null, null, null, ['count' => count($created)]);
        return response()->json(['message' => count($created) . ' users imported successfully.', 'created' => $created], 201);
    }

    /** Resolve hierarchy and validate the assignment lies inside the actor's jurisdiction. */
    private function resolveGeography(array $data, string $roleName, User $actor): array
    {
        $geo = ['state_id' => 1, 'district_id' => null, 'subdivision_id' => null, 'block_id' => null, 'gp_id' => null, 'office_name' => 'Government of West Bengal'];
        if (!empty($data['gp_id'])) {
            $gp = DB::table('gram_panchayats')->where('id', $data['gp_id'])->first();
            if (!$gp) return [null, 'Selected Gram Panchayat does not exist.'];
            $geo = array_merge($geo, ['gp_id' => $gp->id, 'block_id' => $gp->block_id, 'subdivision_id' => $gp->subdivision_id, 'district_id' => $gp->district_id, 'office_name' => $gp->name . ' Gram Panchayat']);
        } elseif (!empty($data['block_id'])) {
            $b = DB::table('blocks')->where('id', $data['block_id'])->first();
            if (!$b) return [null, 'Selected Block does not exist.'];
            $geo = array_merge($geo, ['block_id' => $b->id, 'subdivision_id' => $b->subdivision_id, 'district_id' => $b->district_id, 'office_name' => $b->name . ' Block']);
        } elseif (!empty($data['subdivision_id'])) {
            $s = DB::table('subdivisions')->where('id', $data['subdivision_id'])->first();
            if (!$s) return [null, 'Selected Sub-Division does not exist.'];
            $geo = array_merge($geo, ['subdivision_id' => $s->id, 'district_id' => $s->district_id, 'office_name' => $s->name . ' Sub-Division']);
        } elseif (!empty($data['district_id'])) {
            $d = DB::table('districts')->where('id', $data['district_id'])->first();
            if (!$d) return [null, 'Selected District does not exist.'];
            $geo = array_merge($geo, ['district_id' => $d->id, 'office_name' => $d->name . ' District']);
        }
        $needs = match ($roleName) {
            'gp_admin' => ['gp_id'],
            'block_admin' => ['block_id', 'subdivision_id', 'district_id'],
            'subdivision_admin' => ['subdivision_id', 'district_id'],
            'district_admin' => ['district_id'],
            'inspection_user' => [],
            default => [],
        };
        foreach ($needs as $n) if (empty($geo[$n])) return [null, 'This role needs a valid office assignment (' . str_replace('_', ' ', $n) . ').'];
        if ($roleName === 'inspection_user' && empty($geo['district_id'])) return [null, 'Inspection users need a GP, Block, Sub-Division or District jurisdiction.'];
        $districtId = $roleName === 'district_admin' && !empty($data['district_id']) ? (int) $data['district_id'] : $geo['district_id'];
        if ($roleName === 'district_admin') $geo = array_merge($geo, ['district_id' => $districtId, 'subdivision_id' => null, 'block_id' => null, 'gp_id' => null]);
        if ($roleName === 'subdivision_admin') $geo = array_merge($geo, ['block_id' => null, 'gp_id' => null]);
        if ($roleName === 'block_admin') $geo = array_merge($geo, ['gp_id' => null]);
        if (!Jurisdiction::canAssignGeography($actor, $geo)) return [null, 'The selected office is outside your administrative jurisdiction.'];
        return [$geo, null];
    }

    private function assertCanManage(User $actor, string $targetRole, object $target): void
    {
        $allowed = Jurisdiction::creatableRoles($actor);
        if ($actor->isRole('super_admin')) $allowed[] = 'super_admin';
        if (!in_array($targetRole, $allowed, true)) {
            abort(403, 'You cannot manage this user.');
        }
        if ($actor->id !== $target->id && !Jurisdiction::canAccessGp($actor, $target->gp_id) && $target->gp_id) {
            abort(403, 'This user is outside your administrative jurisdiction.');
        }
    }
}
