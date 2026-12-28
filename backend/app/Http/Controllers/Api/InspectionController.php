<?php

namespace App\Http\Controllers\Api;

use App\Services\Audit;
use App\Services\DocumentService;
use App\Services\Jurisdiction;
use App\Services\StatusEngine;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class InspectionController extends Controller
{
    public const RESULTS = ['Satisfactory', 'Unsatisfactory', 'Work partially completed', 'Work completed', 'Discrepancy found', 'Further verification required'];
    public const RECOMMENDATIONS = ['Submit', 'Recommend approval', 'Recommend rejection', 'Return for clarification'];
    public const REQUEST_STATUSES = ['Pending Assignment', 'Pending', 'Accepted', 'In Progress', 'Completed', 'Returned', 'Approved', 'Rejected'];

    public static function thresholds(): array
    {
        $defaults = config('gp.default_inspection');
        $row = DB::table('system_settings')->where('key', 'inspection_thresholds')->value('value');
        $saved = $row ? json_decode($row, true) : [];
        return array_merge($defaults, is_array($saved) ? $saved : []);
    }

    private function typeForAmount(float $amount, array $t): ?string
    {
        if ($amount < (float) $t['middle_from']) {
            return match ($t['below_policy'] ?? 'GP Level (self-inspection)') {
                'No inspection' => 'No inspection',
                'Sub-Division' => 'Sub-Division',
                'Joint Block and Sub-Division' => 'Joint Block and Sub-Division',
                default => 'GP Level (self-inspection)',
            };
        }
        if ($amount <= (float) $t['middle_to']) return 'Sub-Division';
        return 'Joint Block and Sub-Division';
    }

    private function gp(int $gpId): ?object
    {
        return DB::table('gram_panchayats')->join('blocks', 'blocks.id', '=', 'gram_panchayats.block_id')->join('subdivisions', 'subdivisions.id', '=', 'gram_panchayats.subdivision_id')->join('districts', 'districts.id', '=', 'gram_panchayats.district_id')
            ->where('gram_panchayats.id', $gpId)->select('gram_panchayats.*', 'blocks.name as block_name', 'blocks.id as block_id', 'subdivisions.name as subdivision_name', 'subdivisions.id as subdivision_id', 'districts.name as district_name', 'districts.id as district_id')->first();
    }

    private function decorate($requests)
    {
        foreach ($requests as $r) {
            $r->assignments = DB::table('inspection_assignments')->join('users', 'users.id', '=', 'inspection_assignments.officer_id')->where('inspection_request_id', $r->id)->select('inspection_assignments.*', 'users.name as officer_name', 'users.email as officer_email', 'users.designation as officer_designation', 'users.mobile as officer_mobile')->orderBy('inspection_assignments.id')->get();
            $r->inspections = DB::table('inspections')->leftJoin('users', 'users.id', '=', 'inspections.inspected_by')->where('inspection_request_id', $r->id)->select('inspections.*', 'users.name as inspector_name')->orderByDesc('inspections.id')->get();
            $r->inspection = $r->inspections->first();
        }
        return $requests;
    }

    private function base(Request $request, bool $assignedOnly = false)
    {
        $q = DB::table('inspection_requests')
            ->join('activities', 'activities.id', '=', 'inspection_requests.activity_id')
            ->join('gram_panchayats', 'gram_panchayats.id', '=', 'inspection_requests.gp_id')
            ->join('blocks', 'blocks.id', '=', 'gram_panchayats.block_id')
            ->join('financial_years', 'financial_years.id', '=', 'activities.financial_year_id')
            ->select('inspection_requests.*', 'activities.activity_code', 'activities.name as activity_name', 'activities.estimated_amount', 'activities.status as activity_status', 'activities.location', 'activities.latitude', 'activities.longitude', 'activities.financial_year_id', 'financial_years.name as fy_name', 'gram_panchayats.name as gp_name', 'gram_panchayats.code as gp_code', 'blocks.name as block_name', 'blocks.id as block_id', 'activities.sansad_id');
        $actor = $request->user();
        if ($assignedOnly || $actor->isRole('inspection_user')) {
            $q->whereExists(fn ($w) => $w->select(DB::raw(1))->from('inspection_assignments')->whereColumn('inspection_assignments.inspection_request_id', 'inspection_requests.id')->where('inspection_assignments.officer_id', $actor->id));
        } else {
            Jurisdiction::scopeGp($q, $actor, 'inspection_requests.gp_id');
        }
        return $q;
    }

    public function index(Request $request)
    {
        $q = $this->base($request);
        if ($request->filled('status')) $q->where('inspection_requests.status', $request->status);
        if ($request->filled('inspection_type')) $q->where('inspection_requests.inspection_type', $request->inspection_type);
        if ($request->filled('financial_year_id')) $q->where('activities.financial_year_id', $request->financial_year_id);
        if ($request->filled('gp_id')) $q->where('inspection_requests.gp_id', $request->gp_id);
        if ($request->filled('block_id')) $q->where('blocks.id', $request->block_id);
        if ($request->filled('q')) $q->where(fn ($w) => $w->where('inspection_requests.request_number', 'like', '%' . $request->q . '%')->orWhere('activities.activity_code', 'like', '%' . $request->q . '%')->orWhere('activities.name', 'like', '%' . $request->q . '%'));
        $rows = $this->decorate($q->orderByDesc('inspection_requests.id')->limit(500)->get());
        return response()->json(['data' => $rows]);
    }

    /** Activities that are physically complete and ready for an inspection request. */
    public function ready(Request $request)
    {
        $q = DB::table('activities')->join('gram_panchayats', 'gram_panchayats.id', '=', 'activities.gp_id')->join('blocks', 'blocks.id', '=', 'gram_panchayats.block_id')->join('financial_years', 'financial_years.id', '=', 'activities.financial_year_id')
            ->where('activities.status', StatusEngine::WORK_COMPLETED)
            ->whereExists(fn ($w) => $w->select(DB::raw(1))->from('physical_progress')->whereColumn('physical_progress.activity_id', 'activities.id')->where('stage', 'Completed')->where('is_verified', 1)->where('status', '!=', 'Rejected'))
            ->whereNotExists(fn ($w) => $w->select(DB::raw(1))->from('inspection_requests')->whereColumn('inspection_requests.activity_id', 'activities.id')->whereIn('status', ['Pending Assignment', 'Pending', 'Accepted', 'In Progress', 'Completed', 'Returned']))
            ->select('activities.id', 'activities.activity_code', 'activities.name', 'activities.estimated_amount', 'activities.gp_id', 'gram_panchayats.name as gp_name', 'blocks.name as block_name', 'financial_years.name as fy_name', 'financial_years.id as fy_id');
        Jurisdiction::scopeGp($q, $request->user(), 'activities.gp_id');
        if ($request->filled('q')) $q->where(fn ($w) => $w->where('activities.activity_code', 'like', '%' . $request->q . '%')->orWhere('activities.name', 'like', '%' . $request->q . '%'));
        return response()->json(['data' => $q->orderByDesc('activities.id')->limit(300)->get()]);
    }

    public function generate(Request $request)
    {
        $actor = $request->user();
        if (!$actor->isRole('gp_admin', 'block_admin', 'subdivision_admin', 'district_admin', 'state_admin', 'super_admin')) return response()->json(['message' => 'You cannot generate inspection requests.'], 403);
        $data = $request->validate(['activity_id' => ['required', 'integer', 'exists:activities,id'], 'priority' => ['nullable', 'in:Normal,High,Urgent'], 'due_date' => ['nullable', 'date', 'after_or_equal:today']]);
        $act = DB::table('activities')->where('id', $data['activity_id'])->first();
        if (!Jurisdiction::canAccessGp($actor, (int) $act->gp_id)) return response()->json(['message' => 'This activity is outside your jurisdiction.'], 403);
        if ($act->status !== StatusEngine::WORK_COMPLETED) return response()->json(['message' => 'Inspection can be requested only after physical completion (Work Completed) with verified completion photographs.'], 422);
        if (!DB::table('physical_progress')->where('activity_id', $act->id)->where('stage', 'Completed')->where('is_verified', 1)->where('status', '!=', 'Rejected')->exists()) return response()->json(['message' => 'A verified completion-stage geo-tagged photograph is required before inspection.'], 422);
        $open = DB::table('inspection_requests')->where('activity_id', $act->id)->whereIn('status', ['Pending Assignment', 'Pending', 'Accepted', 'In Progress', 'Completed', 'Returned'])->exists();
        if ($open) return response()->json(['message' => 'An open inspection request already exists for this activity.'], 422);
        $type = $this->typeForAmount((float) $act->estimated_amount, self::thresholds());

        if ($type === 'No inspection') {
            $result = DB::transaction(function () use ($act, $actor) {
                StatusEngine::transition($act->id, StatusEngine::INSPECTION_PENDING, $actor, 'Inspection not required by configured policy for this amount', null);
                StatusEngine::transition($act->id, StatusEngine::INSPECTION_COMPLETED, $actor, 'Inspection requirement waived under State Admin policy (amount below threshold)', null);
                return null;
            });
            return response()->json(['message' => 'Configured policy requires no inspection for this amount. The activity moved to Inspection Completed.']);
        }

        $gp = $this->gp((int) $act->gp_id);
        $requestId = DB::transaction(function () use ($act, $gp, $type, $data, $actor) {
            $year = now()->format('y');
            $prefix = 'IR-' . $gp->code . '-' . $year . '-';
            $last = DB::table('inspection_requests')->where('request_number', 'like', $prefix . '%')->orderByDesc('id')->value('request_number');
            $seq = $last ? ((int) substr($last, strlen($prefix))) + 1 : 1;
            $num = $prefix . str_pad((string) $seq, 3, '0', STR_PAD_LEFT);
            while (DB::table('inspection_requests')->where('request_number', $num)->exists()) { $seq++; $num = $prefix . str_pad((string) $seq, 3, '0', STR_PAD_LEFT); }
            $id = DB::table('inspection_requests')->insertGetId([
                'request_number' => $num, 'activity_id' => $act->id, 'gp_id' => $act->gp_id, 'inspection_type' => $type,
                'status' => 'Pending Assignment', 'priority' => $data['priority'] ?? 'Normal', 'due_date' => $data['due_date'] ?? now()->addDays(15)->toDateString(),
                'generated_by' => $actor->id, 'created_at' => now(), 'updated_at' => now(),
            ]);
            StatusEngine::transition($act->id, StatusEngine::INSPECTION_PENDING, $actor, "Inspection request generated ({$type})");
            return $id;
        });
        Audit::log('inspection.generate', 'inspection_requests', "Generated inspection request #{$requestId} ({$type}) for {$act->activity_code}", 'inspection_request', $requestId);
        return response()->json(['message' => "Inspection request generated. Type: {$type}. Assign inspection officer(s) next.", 'id' => $requestId, 'inspection_type' => $type], 201);
    }

    public function assign(Request $request, int $id)
    {
        $actor = $request->user();
        if (!$actor->isRole(...Jurisdiction::INSPECTION_MANAGER_ROLES)) return response()->json(['message' => 'You cannot assign inspection officers.'], 403);
        $req = DB::table('inspection_requests')->find($id);
        if (!$req) return response()->json(['message' => 'Inspection request not found.'], 404);
        $gp = $this->gp((int) $req->gp_id);
        if (!Jurisdiction::canAccessGp($actor, (int) $req->gp_id)) return response()->json(['message' => 'This request is outside your jurisdiction.'], 403);
        if (!in_array($req->status, ['Pending Assignment', 'Pending', 'Returned'], true)) return response()->json(['message' => 'Officers cannot be reassigned after inspection work has started.'], 422);
        $data = $request->validate(['officer_ids' => ['required', 'array', 'min:1'], 'officer_ids.*' => ['integer', 'distinct']]);
        $officers = DB::table('users')->join('roles', 'roles.id', '=', 'users.role_id')->whereIn('users.id', $data['officer_ids'])->where('roles.name', 'inspection_user')->where('users.is_active', 1)->select('users.*')->get();
        if ($officers->count() !== count(array_unique($data['officer_ids']))) return response()->json(['message' => 'One or more selected users are not active inspection officers.'], 422);
        foreach ($officers as $o) {
            if (!$this->officerCoversGp($o, $gp)) return response()->json(['message' => "{$o->name} does not have jurisdiction over {$gp->name} Gram Panchayat."], 422);
        }
        if ($req->inspection_type === 'Joint Block and Sub-Division') {
            $hasBlock = $officers->contains(fn ($o) => $o->block_id && (int) $o->block_id === (int) $gp->block_id && !$o->gp_id && (int) $o->subdivision_id === (int) $gp->subdivision_id);
            $hasSub = $officers->contains(fn ($o) => !$o->block_id && (int) $o->subdivision_id === (int) $gp->subdivision_id);
            if ($officers->count() < 2 || !$hasBlock || !$hasSub) return response()->json(['message' => 'Joint Block and Sub-Division inspection needs at least two officers: one with Block jurisdiction and one with Sub-Division jurisdiction over this GP.'], 422);
        }
        DB::transaction(function () use ($id, $officers, $actor) {
            DB::table('inspection_assignments')->where('inspection_request_id', $id)->delete();
            foreach ($officers->values() as $i => $o) {
                DB::table('inspection_assignments')->insert(['inspection_request_id' => $id, 'officer_id' => $o->id, 'role_in_inspection' => $i === 0 ? 'Lead' : 'Joint', 'status' => 'Assigned', 'created_at' => now(), 'updated_at' => now()]);
                Audit::notify($o->id, 'New inspection assigned', "Inspection request #{$id} has been assigned to you. Open GP-SMMS Inspection to accept it.", 'inspection', '/inspections/' . $id);
            }
            DB::table('inspection_requests')->where('id', $id)->update(['status' => 'Pending', 'updated_at' => now()]);
        });
        Audit::log('inspection.assign', 'inspection_requests', "Assigned officers to inspection request #{$id}", 'inspection_request', $id, null, ['officer_ids' => $data['officer_ids']]);
        return response()->json(['message' => count($data['officer_ids']) . ' inspection officer(s) assigned. They can now accept the request in the GP-SMMS Inspection app.']);
    }

    public function show(Request $request, int $id)
    {
        $actor = $request->user();
        $req = $this->base($request)->where('inspection_requests.id', $id)->first();
        if (!$req) return response()->json(['message' => 'Inspection request not found or not assigned to you.'], 404);
        $this->decorate(collect([$req]));
        $r = $req;
        $activity = DB::table('activities')->join('funds', 'funds.id', '=', 'activities.fund_id')->leftJoin('sansads', 'sansads.id', '=', 'activities.sansad_id')->where('activities.id', $r->activity_id)
            ->select('activities.*', 'funds.name as fund_name', 'sansads.number as sansad_number', 'sansads.name as sansad_name')->first();
        $gp = $this->gp((int) $r->gp_id);
        $wo = DB::table('work_orders')->where('activity_id', $r->activity_id)->first();
        $tech = DB::table('technical_approvals')->where('activity_id', $r->activity_id)->first();
        $progress = DB::table('physical_progress')->where('activity_id', $r->activity_id)->orderByDesc('captured_at')->get()->each(function ($p) {
            $p->images = DB::table('progress_images')->where('physical_progress_id', $p->id)->get();
        });
        $inspections = $r->inspections->each(function ($i) {
            $i->remarks_list = DB::table('inspection_remarks')->leftJoin('users', 'users.id', '=', 'inspection_remarks.created_by')->where('inspection_id', $i->id)->select('inspection_remarks.*', 'users.name as created_by_name')->orderBy('id')->get();
            $i->documents = DB::table('inspection_documents')->join('documents', 'documents.id', '=', 'inspection_documents.document_id')->where('inspection_id', $i->id)->select('documents.id', 'documents.original_name', 'documents.title', 'documents.mime_type', 'inspection_documents.caption')->get();
        });
        $r->my_assignment = $r->assignments->firstWhere('officer_id', $actor->id);
        $r->my_inspection = $r->inspections->firstWhere('inspected_by', $actor->id);
        return response()->json([
            'request' => $r, 'activity' => $activity, 'gp' => $gp, 'work_order' => $wo, 'technical' => $tech, 'progress' => $progress,
            'documents' => [
                'technical_estimate' => $tech && $tech->estimate_document_id ? DB::table('documents')->find($tech->estimate_document_id) : null,
                'nit' => $tech && $tech->nit_document_id ? DB::table('documents')->find($tech->nit_document_id) : null,
                'work_order' => $wo && $wo->document_id ? DB::table('documents')->find($wo->document_id) : null,
            ],
            'thresholds' => self::thresholds(),
            'allowed_results' => self::RESULTS, 'allowed_recommendations' => self::RECOMMENDATIONS,
        ]);
    }

    /** Mobile dashboard counts for an inspection officer. */
    public function mobileDashboard(Request $request)
    {
        $actor = $request->user();
        $rows = $this->base($request, true)->get();
        $counts = ['new' => 0, 'pending' => 0, 'accepted' => 0, 'completed' => 0, 'returned' => 0];
        foreach ($rows as $r) {
            $mine = DB::table('inspection_assignments')->where('inspection_request_id', $r->id)->where('officer_id', $actor->id)->first();
            $ins = DB::table('inspections')->where('inspection_request_id', $r->id)->where('inspected_by', $actor->id)->orderByDesc('id')->first();
            if ($r->status === 'Pending' && $mine && !$mine->accepted_at) $counts['new']++;
            elseif (in_array($r->status, ['Accepted', 'In Progress'], true)) $counts['pending']++;
            elseif ($r->status === 'Approved' && $ins) $counts['completed']++;
            elseif ($r->status === 'Returned') $counts['returned']++;
            if ($mine && $mine->accepted_at) $counts['accepted']++;
            if ($ins && in_array($ins->status, ['Submitted', 'Approved'], true)) $counts['completed']++;
        }
        return response()->json(array_merge($counts, ['officer' => ['id' => $actor->id, 'name' => $actor->name], 'server_time' => now()->toIso8601String()]));
    }

    public function mobileList(Request $request)
    {
        $q = $this->base($request, true);
        if ($request->filled('status')) $q->where('inspection_requests.status', $request->status);
        return response()->json(['data' => $this->decorate($q->orderByDesc('inspection_requests.id')->limit(200)->get())]);
    }

    public function mobileDetail(Request $request, int $id)
    {
        return $this->show($request, $id);
    }

    public function accept(Request $request, int $id)
    {
        [$req, $assignment] = $this->assignedOrFail($request, $id);
        if ($req->status === 'Returned') return response()->json(['message' => 'This report was returned. Open the request and resubmit your inspection report.'], 422);
        if (in_array($req->status, ['Completed', 'Approved', 'Rejected'], true) && $assignment->accepted_at) return response()->json(['message' => 'This inspection is already completed.']);
        DB::transaction(function () use ($req, $assignment, $request) {
            if (!$assignment->accepted_at) DB::table('inspection_assignments')->where('id', $assignment->id)->update(['accepted_at' => now(), 'status' => 'Accepted', 'updated_at' => now()]);
            if (in_array($req->status, ['Pending', 'Pending Assignment'], true)) DB::table('inspection_requests')->where('id', $req->id)->update(['status' => 'Accepted', 'updated_at' => now()]);
            Audit::log('inspection.accept', 'inspection_requests', "Accepted inspection request {$req->request_number}", 'inspection_request', $req->id, null, null, $request->user());
        });
        return response()->json(['message' => 'Inspection accepted. Navigate to the worksite and start the inspection.']);
    }

    public function start(Request $request, int $id)
    {
        [$req, $assignment] = $this->assignedOrFail($request, $id);
        if (!$assignment->accepted_at) return response()->json(['message' => 'Accept the inspection request first.'], 422);
        if (in_array($req->status, ['Completed', 'Approved', 'Rejected'], true)) return response()->json(['message' => 'This inspection is already completed and cannot be edited.'], 422);
        if ($req->status === 'Returned') return response()->json(['message' => 'This report was returned. You can edit and resubmit it using the submit action.'], 422);
        $data = $request->validate([
            'inspection_date' => ['required', 'date', 'before_or_equal:today'],
            'latitude' => ['required', 'numeric', 'between:-90,90'], 'longitude' => ['required', 'numeric', 'between:-180,180'],
            'gps_accuracy' => ['nullable', 'numeric', 'min:0', 'max:500'], 'observations' => ['nullable', 'string', 'max:5000'], 'remarks' => ['nullable', 'string', 'max:3000'],
        ]);
        $act = DB::table('activities')->find($req->activity_id);
        if ($act->latitude !== null && $act->longitude !== null) {
            $distance = $this->haversine((float) $data['latitude'], (float) $data['longitude'], (float) $act->latitude, (float) $act->longitude);
            if ($distance > 1000) return response()->json(['message' => 'Your GPS location is ' . round($distance) . ' m from the worksite. Start the inspection within 1 km of the site.'], 422);
        }
        if (!empty($data['gps_accuracy']) && (float) $data['gps_accuracy'] > 150) return response()->json(['message' => 'GPS accuracy is too low. Move to an open area and retry.'], 422);
        $inspectionId = DB::transaction(function () use ($req, $data, $request, $assignment) {
            $existing = DB::table('inspections')->where('inspection_request_id', $req->id)->where('inspected_by', $request->user()->id)->orderByDesc('id')->first();
            $row = ['inspection_date' => $data['inspection_date'], 'observations' => $data['observations'] ?? null, 'remarks' => $data['remarks'] ?? null, 'latitude' => $data['latitude'], 'longitude' => $data['longitude'], 'gps_accuracy' => $data['gps_accuracy'] ?? null, 'started_at' => $existing->started_at ?? now(), 'status' => 'Draft', 'updated_at' => now()];
            if ($existing) { DB::table('inspections')->where('id', $existing->id)->update($row); $iid = $existing->id; }
            else $iid = DB::table('inspections')->insertGetId(array_merge($row, ['inspection_request_id' => $req->id, 'activity_id' => $req->activity_id, 'inspected_by' => $request->user()->id, 'created_at' => now()]));
            if ($request->filled('remarks')) DB::table('inspection_remarks')->insert(['inspection_id' => $iid, 'remark' => $data['remarks'], 'created_by' => $request->user()->id, 'created_at' => now()]);
            DB::table('inspection_assignments')->where('id', $assignment->id)->update(['status' => 'In Progress', 'updated_at' => now()]);
            DB::table('inspection_requests')->where('id', $req->id)->update(['status' => 'In Progress', 'updated_at' => now()]);
            Audit::log('inspection.start', 'inspections', "Started on-site inspection for {$req->request_number}", 'inspection', $iid, null, null, $request->user());
            return $iid;
        });
        return response()->json(['message' => 'Inspection started and location verified. Record your observations and submit the report.', 'inspection_id' => $inspectionId]);
    }

    public function submitReport(Request $request, int $id)
    {
        [$req, $assignment] = $this->assignedOrFail($request, $id);
        if (!$assignment->accepted_at) return response()->json(['message' => 'Accept the inspection request first.'], 422);
        if (in_array($req->status, ['Completed', 'Approved', 'Rejected'], true)) return response()->json(['message' => 'This inspection is already completed.'], 422);
        $data = $request->validate([
            'inspection_date' => ['required', 'date', 'before_or_equal:today'],
            'latitude' => ['required', 'numeric', 'between:-90,90'], 'longitude' => ['required', 'numeric', 'between:-180,180'], 'gps_accuracy' => ['nullable', 'numeric', 'min:0', 'max:500'],
            'result' => ['required', Rule::in(self::RESULTS)], 'recommendation' => ['required', Rule::in(self::RECOMMENDATIONS)],
            'observations' => ['required', 'string', 'min:5', 'max:5000'], 'remarks' => ['nullable', 'string', 'max:3000'],
            'images' => ['nullable', 'array', 'max:3'], 'images.*' => ['file', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
        ]);
        $act = DB::table('activities')->find($req->activity_id);
        if ($act->latitude !== null && $act->longitude !== null) {
            $distance = $this->haversine((float) $data['latitude'], (float) $data['longitude'], (float) $act->latitude, (float) $act->longitude);
            if ($distance > 1000) return response()->json(['message' => 'Submission rejected: GPS shows you are ' . round($distance) . ' m from the worksite. Submit the report from the site (within 1 km).'], 422);
        }
        $uploadedDocIds = [];
        if ($request->hasFile('images')) {
            foreach ($request->file('images') as $file) $uploadedDocIds[] = DocumentService::store($file, 'inspection-evidence', $request->user(), 'Inspection photo – ' . $req->request_number);
        }
        $inspectionId = DB::transaction(function () use ($req, $assignment, $data, $request, $uploadedDocIds) {
            $existing = DB::table('inspections')->where('inspection_request_id', $req->id)->where('inspected_by', $request->user()->id)->orderByDesc('id')->first();
            $row = ['inspection_date' => $data['inspection_date'], 'result' => $data['result'], 'recommendation' => $data['recommendation'], 'observations' => $data['observations'], 'remarks' => $data['remarks'] ?? null, 'latitude' => $data['latitude'], 'longitude' => $data['longitude'], 'gps_accuracy' => $data['gps_accuracy'] ?? null, 'submitted_at' => now(), 'status' => 'Submitted', 'updated_at' => now()];
            if ($existing) { DB::table('inspections')->where('id', $existing->id)->update($row); $iid = $existing->id; }
            else $iid = DB::table('inspections')->insertGetId(array_merge($row, ['inspection_request_id' => $req->id, 'activity_id' => $req->activity_id, 'inspected_by' => $request->user()->id, 'started_at' => now(), 'created_at' => now()]));
            if (!empty($data['remarks'])) DB::table('inspection_remarks')->insert(['inspection_id' => $iid, 'remark' => $data['remarks'], 'created_by' => $request->user()->id, 'created_at' => now()]);
            foreach ($uploadedDocIds as $docId) DB::table('inspection_documents')->insert(['inspection_id' => $iid, 'document_id' => $docId, 'caption' => 'On-site inspection photograph', 'created_at' => now(), 'updated_at' => now()]);
            DB::table('inspection_assignments')->where('id', $assignment->id)->update(['status' => 'Submitted', 'updated_at' => now()]);
            $pending = DB::table('inspection_assignments')->where('inspection_request_id', $req->id)->whereNotIn('status', ['Submitted', 'Approved'])->exists();
            DB::table('inspection_requests')->where('id', $req->id)->update(['status' => $pending ? 'In Progress' : 'Completed', 'updated_at' => now()]);
            Audit::log('inspection.submit', 'inspections', "Submitted inspection report for {$req->request_number} – {$data['result']}", 'inspection', $iid, null, null, $request->user());
            return $iid;
        });
        return response()->json(['message' => 'Inspection report submitted. The competent authority will review it.', 'inspection_id' => $inspectionId, 'request_status' => DB::table('inspection_requests')->where('id', $req->id)->value('status')]);
    }

    /** Review (approve / reject / return) by the competent administrative authority. */
    public function review(Request $request, int $id)
    {
        $actor = $request->user();
        $req = DB::table('inspection_requests')->find($id);
        if (!$req) return response()->json(['message' => 'Inspection request not found.'], 404);
        if (!Jurisdiction::canAccessGp($actor, (int) $req->gp_id)) return response()->json(['message' => 'This request is outside your jurisdiction.'], 403);
        $allowedRoles = $req->inspection_type === 'GP Level (self-inspection)' ? ['block_admin', 'subdivision_admin', 'district_admin', 'state_admin', 'super_admin'] : ['subdivision_admin', 'district_admin', 'state_admin', 'super_admin'];
        if (!$actor->isRole(...$allowedRoles)) return response()->json(['message' => 'Your role cannot review this inspection type (' . $req->inspection_type . ').'], 403);
        if (!in_array($req->status, ['Completed', 'Returned'], true)) return response()->json(['message' => 'Only a completed inspection report can be approved, rejected or returned.'], 422);
        $data = $request->validate(['action' => ['required', 'in:approve,reject,return'], 'remarks' => ['required_if:action,return', 'required_if:action,reject', 'nullable', 'string', 'max:3000']]);
        try {
            DB::transaction(function () use ($req, $data, $actor) {
                $inspections = DB::table('inspections')->where('inspection_request_id', $req->id)->get();
                if ($inspections->isEmpty()) throw new \RuntimeException('No submitted inspection report found.');
                if ($data['action'] === 'return') {
                    if (!in_array($req->status, ['Completed', 'Returned'], true)) throw new \RuntimeException('This inspection cannot be returned now.');
                    DB::table('inspections')->where('inspection_request_id', $req->id)->update(['status' => 'Returned', 'reviewer_id' => $actor->id, 'reviewed_at' => now(), 'review_remarks' => $data['remarks'], 'updated_at' => now()]);
                    DB::table('inspection_assignments')->where('inspection_request_id', $req->id)->update(['status' => 'Returned', 'updated_at' => now()]);
                    DB::table('inspection_requests')->where('id', $req->id)->update(['status' => 'Returned', 'updated_at' => now()]);
                    Audit::log('inspection.return', 'inspection_requests', "Returned inspection {$req->request_number}: {$data['remarks']}", 'inspection_request', $req->id);
                    return;
                }
                if ($req->status !== 'Completed') throw new \RuntimeException('Only a completed report can be approved or rejected. The inspection is currently ' . $req->status . '.');
                if ($data['action'] === 'approve') {
                    DB::table('inspections')->where('inspection_request_id', $req->id)->update(['status' => 'Approved', 'reviewer_id' => $actor->id, 'reviewed_at' => now(), 'review_remarks' => $data['remarks'] ?? null, 'updated_at' => now()]);
                    DB::table('inspection_assignments')->where('inspection_request_id', $req->id)->update(['status' => 'Approved', 'updated_at' => now()]);
                    DB::table('inspection_requests')->where('id', $req->id)->update(['status' => 'Approved', 'updated_at' => now()]);
                    StatusEngine::transition($req->activity_id, StatusEngine::INSPECTION_COMPLETED, $actor, 'Inspection approved: ' . ($data['remarks'] ?? 'Satisfactory'), null);
                    Audit::log('inspection.approve', 'inspection_requests', "Approved inspection {$req->request_number}", 'inspection_request', $req->id);
                } else {
                    DB::table('inspections')->where('inspection_request_id', $req->id)->update(['status' => 'Rejected', 'reviewer_id' => $actor->id, 'reviewed_at' => now(), 'review_remarks' => $data['remarks'], 'updated_at' => now()]);
                    DB::table('inspection_assignments')->where('inspection_request_id', $req->id)->update(['status' => 'Rejected', 'updated_at' => now()]);
                    DB::table('inspection_requests')->where('id', $req->id)->update(['status' => 'Rejected', 'updated_at' => now()]);
                    if (DB::table('activities')->where('id', $req->activity_id)->value('status') === StatusEngine::INSPECTION_PENDING) {
                        StatusEngine::transition($req->activity_id, StatusEngine::WORK_COMPLETED, $actor, 'Inspection rejected: ' . $data['remarks'], null);
                    }
                    Audit::log('inspection.reject', 'inspection_requests', "Rejected inspection {$req->request_number}: {$data['remarks']}", 'inspection_request', $req->id);
                }
            });
        } catch (\RuntimeException $e) { return response()->json(['message' => $e->getMessage()], 422); }
        return response()->json(['message' => match ($data['action']) { 'approve' => 'Inspection approved. Activity moved to Inspection Completed.', 'return' => 'Inspection returned to the officer for correction.', default => 'Inspection rejected. Activity returned to Work Completed for a fresh inspection.' }]);
    }

    private function assignedOrFail(Request $request, int $id): array
    {
        $actor = $request->user();
        if (!$actor->isRole('inspection_user')) abort(403, 'Only assigned inspection officers can use this action.');
        $req = DB::table('inspection_requests')->find($id);
        if (!$req) abort(404, 'Inspection request not found.');
        $assignment = DB::table('inspection_assignments')->where('inspection_request_id', $id)->where('officer_id', $actor->id)->first();
        if (!$assignment) abort(403, 'This inspection request is not assigned to you.');
        return [$req, $assignment];
    }

    private function officerCoversGp(object $officer, object $gp): bool
    {
        if ($officer->gp_id) return (int) $officer->gp_id === (int) $gp->id;
        if ($officer->block_id) return (int) $officer->block_id === (int) $gp->block_id;
        if ($officer->subdivision_id) return (int) $officer->subdivision_id === (int) $gp->subdivision_id;
        return (int) $officer->district_id === (int) $gp->district_id;
    }

    private function haversine(float $lat1, float $lon1, float $lat2, float $lon2): float
    {
        $r = 6371000;
        $dLat = deg2rad($lat2 - $lat1); $dLon = deg2rad($lon2 - $lon1);
        $a = sin($dLat / 2) ** 2 + cos(deg2rad($lat1)) * cos(deg2rad($lat2)) * sin($dLon / 2) ** 2;
        return 2 * $r * asin(min(1, sqrt($a)));
    }
}
