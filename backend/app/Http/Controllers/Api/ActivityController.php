<?php

namespace App\Http\Controllers\Api;

use App\Exports\ArrayExport;
use App\Services\Audit;
use App\Services\DocumentService;
use App\Services\Jurisdiction;
use App\Services\PdfService;
use App\Services\StatusEngine;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Maatwebsite\Excel\Facades\Excel;

class ActivityController extends Controller
{
    private function base(Request $request)
    {
        $q = DB::table('activities')
            ->join('funds', 'funds.id', '=', 'activities.fund_id')
            ->join('financial_years', 'financial_years.id', '=', 'activities.financial_year_id')
            ->join('gram_panchayats', 'gram_panchayats.id', '=', 'activities.gp_id')
            ->join('blocks', 'blocks.id', '=', 'gram_panchayats.block_id')
            ->leftJoin('sansads', 'sansads.id', '=', 'activities.sansad_id')
            ->leftJoin('activity_approvals', 'activity_approvals.activity_id', '=', 'activities.id')
            ->leftJoin('documents as approval_docs', 'approval_docs.id', '=', 'activity_approvals.approval_document_id')
            ->select('activities.*', 'funds.name as fund_name', 'funds.code as fund_code', 'financial_years.name as fy_name',
                'gram_panchayats.name as gp_name', 'gram_panchayats.code as gp_code', 'blocks.name as block_name', 'blocks.id as block_id',
                'sansads.number as sansad_number', 'sansads.name as sansad_name',
                'activity_approvals.approval_date', 'activity_approvals.remarks as approval_remarks', 'activity_approvals.approval_document_id', 'approval_docs.original_name as approval_document_name');
        Jurisdiction::scopeGp($q, $request->user(), 'activities.gp_id');
        return $q;
    }

    private function applyFilters($q, Request $request, bool $withStatus = true): void
    {
        if ($request->filled('financial_year_id')) $q->where('activities.financial_year_id', $request->financial_year_id);
        if ($request->filled('fund_id')) $q->where('activities.fund_id', $request->fund_id);
        if ($request->filled('plan_type')) $q->where('activities.plan_type', $request->plan_type);
        if ($withStatus && $request->filled('status')) $q->where('activities.status', $request->status);
        if ($request->filled('gp_id')) $q->where('activities.gp_id', $request->gp_id);
        if ($request->filled('block_id')) $q->where('blocks.id', $request->block_id);
        if ($request->filled('sansad_id')) $q->where('activities.sansad_id', $request->sansad_id);
        if ($request->filled('scheme_category')) $q->where('activities.scheme_category', $request->scheme_category);
        if ($request->filled('q')) {
            $term = '%' . $request->q . '%';
            $q->where(fn ($w) => $w->where('activities.activity_code', 'like', $term)->orWhere('activities.name', 'like', $term)->orWhere('activities.description', 'like', $term));
        }
        if ($request->filled('min_amount')) $q->where('activities.estimated_amount', '>=', (float) $request->min_amount);
        if ($request->filled('max_amount')) $q->where('activities.estimated_amount', '<=', (float) $request->max_amount);
    }

    public function index(Request $request)
    {
        $q = $this->base($request);
        $this->applyFilters($q, $request);
        if ($request->boolean('exclude_draft')) $q->where('activities.status', '!=', StatusEngine::DRAFT);
        $total = (clone $q)->count();
        $rows = $q->orderByDesc('activities.id')->forPage(max(1, (int) $request->page), min(200, (int) ($request->per_page ?? 25)))->get();
        $statusCounts = DB::table('activities')->selectRaw('status, COUNT(*) as c')->groupBy('status');
        Jurisdiction::scopeGp($statusCounts, $request->user(), 'gp_id');
        return response()->json(['data' => $rows, 'total' => $total, 'status_counts' => $statusCounts->pluck('c', 'status')]);
    }

    public function show(Request $request, int $id)
    {
        $q = $this->base($request)->where('activities.id', $id);
        $activity = $q->first();
        if (!$activity) return response()->json(['message' => 'Activity not found or outside your jurisdiction.'], 404);
        return response()->json([
            'activity' => $activity,
            'documents' => DB::table('activity_documents')->join('documents', 'documents.id', '=', 'activity_documents.document_id')->where('activity_documents.activity_id', $id)->select('documents.id', 'documents.title', 'documents.original_name', 'documents.category', 'documents.mime_type', 'documents.size', 'activity_documents.doc_type')->get(),
            'transitions' => DB::table('status_transitions')->leftJoin('users', 'users.id', '=', 'status_transitions.user_id')->where('activity_id', $id)->select('status_transitions.*', 'users.name as user_name')->orderBy('id')->get(),
            'technical' => DB::table('technical_approvals')->leftJoin('documents as nit', 'nit.id', '=', 'technical_approvals.nit_document_id')->leftJoin('documents as est', 'est.id', '=', 'technical_approvals.estimate_document_id')->where('activity_id', $id)->select('technical_approvals.*', 'nit.original_name as nit_name', 'est.original_name as estimate_name')->first(),
            'work_order' => DB::table('work_orders')->leftJoin('documents', 'documents.id', '=', 'work_orders.document_id')->where('activity_id', $id)->select('work_orders.*', 'documents.original_name as document_name')->first(),
            'progress' => DB::table('physical_progress')->leftJoin('users', 'users.id', '=', 'physical_progress.uploaded_by')->where('activity_id', $id)->select('physical_progress.*', 'users.name as uploaded_by_name')->orderByDesc('captured_at')->get()->each(function ($p) {
                $p->images = DB::table('progress_images')->where('physical_progress_id', $p->id)->get();
            }),
            'inspection_requests' => DB::table('inspection_requests')->where('activity_id', $id)->orderByDesc('id')->get(),
            'final_bill' => DB::table('final_bills')->where('activity_id', $id)->first(),
            'payment' => DB::table('payments')->where('activity_id', $id)->orderByDesc('id')->first(),
        ]);
    }

    public function store(Request $request)
    {
        $actor = $request->user();
        if (!$actor->isRole('gp_admin', 'super_admin')) return response()->json(['message' => 'Only GP Admin can add activities.'], 403);
        if ($actor->isRole('gp_admin')) $request->merge(['gp_id' => $actor->gp_id]);
        $data = $this->validateActivity($request, true);
        $gp = DB::table('gram_panchayats')->find($data['gp_id']);
        if (!$gp || !Jurisdiction::canAccessGp($actor, (int) $gp->id)) return response()->json(['message' => 'Selected Gram Panchayat is outside your jurisdiction.'], 403);
        if (!DB::table('sansads')->where('id', $data['sansad_id'])->where('gp_id', $gp->id)->exists()) return response()->json(['message' => 'Selected Sansad does not belong to this Gram Panchayat.', 'errors' => ['sansad_id' => ['Invalid Sansad for this GP.']]], 422);

        $result = DB::transaction(function () use ($request, $data, $gp, $actor) {
            $fy = DB::table('financial_years')->find($data['financial_year_id']);
            $code = $this->nextActivityCode($gp, $fy);
            $id = DB::table('activities')->insertGetId([
                'gp_id' => $gp->id, 'financial_year_id' => $data['financial_year_id'], 'fund_id' => $data['fund_id'], 'sansad_id' => $data['sansad_id'],
                'activity_code' => $code, 'name' => $data['name'], 'description' => $data['description'] ?? null, 'plan_type' => $data['plan_type'] ?? 'Annual',
                'scheme_category' => $data['scheme_category'] ?? null, 'estimated_amount' => $data['estimated_amount'], 'location' => $data['location'] ?? null,
                'latitude' => $data['latitude'] ?? null, 'longitude' => $data['longitude'] ?? null, 'beneficiary_details' => $data['beneficiary_details'] ?? null,
                'technical_details' => $data['technical_details'] ?? null, 'status' => StatusEngine::DRAFT, 'created_by' => $actor->id, 'created_at' => now(), 'updated_at' => now(),
            ]);
            $this->saveDocuments($request, $id, $actor);
            if ($request->input('action') === 'submit') {
                StatusEngine::transition($id, StatusEngine::PLAN_PENDING, $actor, 'Activity submitted for plan approval');
            }
            return ['id' => $id, 'code' => $code];
        });
        Audit::log('activity.create', 'activities', "Created activity {$result['code']} – {$data['name']}", 'activity', $result['id'], null, ['activity_code' => $result['code'], 'amount' => $data['estimated_amount']]);
        return response()->json(['message' => 'Activity created with code ' . $result['code'] . '.', 'id' => $result['id'], 'activity_code' => $result['code']], 201);
    }

    public function update(Request $request, int $id)
    {
        $actor = $request->user();
        $activity = DB::table('activities')->find($id);
        if (!$activity) return response()->json(['message' => 'Activity not found.'], 404);
        if (!$actor->isRole('gp_admin', 'super_admin') || !Jurisdiction::canAccessGp($actor, (int) $activity->gp_id)) return response()->json(['message' => 'You cannot edit this activity.'], 403);
        if (!in_array($activity->status, [StatusEngine::DRAFT, StatusEngine::PLAN_PENDING], true)) {
            return response()->json(['message' => 'Only Draft or Plan Pending activities can be edited. Approved activities can only be abandoned.'], 422);
        }
        $request->merge(['gp_id' => $activity->gp_id]);
        $data = $this->validateActivity($request, false);
        if (!DB::table('sansads')->where('id', $data['sansad_id'])->where('gp_id', $activity->gp_id)->exists()) return response()->json(['message' => 'Selected Sansad does not belong to this Gram Panchayat.', 'errors' => ['sansad_id' => ['Invalid Sansad.']]], 422);
        DB::transaction(function () use ($data, $activity, $request, $actor, $id) {
            DB::table('activities')->where('id', $id)->update([
                'financial_year_id' => $data['financial_year_id'], 'fund_id' => $data['fund_id'], 'sansad_id' => $data['sansad_id'], 'name' => $data['name'],
                'description' => $data['description'] ?? null, 'plan_type' => $data['plan_type'] ?? $activity->plan_type, 'scheme_category' => $data['scheme_category'] ?? null,
                'estimated_amount' => $data['estimated_amount'], 'location' => $data['location'] ?? null, 'latitude' => $data['latitude'] ?? null, 'longitude' => $data['longitude'] ?? null,
                'beneficiary_details' => $data['beneficiary_details'] ?? null, 'technical_details' => $data['technical_details'] ?? null, 'updated_at' => now(),
            ]);
            $this->saveDocuments($request, $id, $actor);
            if ($activity->status === StatusEngine::DRAFT && $request->input('action') === 'submit') {
                StatusEngine::transition($id, StatusEngine::PLAN_PENDING, $actor, 'Activity submitted for plan approval');
            }
        });
        Audit::log('activity.update', 'activities', "Updated activity {$activity->activity_code}", 'activity', $id, (array) $activity, $data);
        return response()->json(['message' => 'Activity updated.']);
    }

    public function submit(Request $request, int $id)
    {
        $actor = $request->user();
        $activity = DB::table('activities')->find($id);
        if (!$activity) return response()->json(['message' => 'Activity not found.'], 404);
        if (!$actor->isRole('gp_admin', 'super_admin') || !Jurisdiction::canAccessGp($actor, (int) $activity->gp_id)) return response()->json(['message' => 'You cannot submit this activity.'], 403);
        try {
            DB::transaction(fn () => StatusEngine::transition($id, StatusEngine::PLAN_PENDING, $actor, 'Activity submitted for plan approval'));
        } catch (\RuntimeException $e) { return response()->json(['message' => $e->getMessage()], 422); }
        return response()->json(['message' => 'Activity moved to Plan Pending.']);
    }

    public function destroy(Request $request, int $id)
    {
        $actor = $request->user();
        $activity = DB::table('activities')->find($id);
        if (!$activity) return response()->json(['message' => 'Activity not found.'], 404);
        if (!$actor->isRole('gp_admin', 'super_admin') || !Jurisdiction::canAccessGp($actor, (int) $activity->gp_id)) return response()->json(['message' => 'You cannot delete this activity.'], 403);
        if (!in_array($activity->status, [StatusEngine::DRAFT, StatusEngine::PLAN_PENDING], true)) {
            return response()->json(['message' => 'Only Draft or Plan Pending activities can be deleted. Approved activities can only be abandoned.'], 422);
        }
        DB::table('activities')->where('id', $id)->delete();
        Audit::log('activity.delete', 'activities', "Deleted activity {$activity->activity_code}", 'activity', $id, (array) $activity);
        return response()->json(['message' => 'Activity deleted.']);
    }

    public function abandon(Request $request, int $id)
    {
        $actor = $request->user();
        $activity = DB::table('activities')->find($id);
        if (!$activity) return response()->json(['message' => 'Activity not found.'], 404);
        if (!$actor->isRole('gp_admin', 'super_admin') || !Jurisdiction::canAccessGp($actor, (int) $activity->gp_id)) return response()->json(['message' => 'You cannot abandon this activity.'], 403);
        $data = $request->validate(['reason' => ['required', 'string', 'min:5', 'max:2000']]);
        try {
            DB::transaction(function () use ($id, $activity, $data, $actor) {
                StatusEngine::transition($id, StatusEngine::ABANDONED, $actor, $data['reason']);
                DB::table('abandoned_activities')->insert([
                    'activity_id' => $id, 'gp_id' => $activity->gp_id, 'reason' => $data['reason'], 'abandoned_by' => $actor->id, 'abandoned_at' => now(), 'is_used_in_supplementary' => false, 'created_at' => now(), 'updated_at' => now(),
                ]);
            });
        } catch (\RuntimeException $e) { return response()->json(['message' => $e->getMessage()], 422); }
        Audit::log('activity.abandon', 'activities', "Abandoned activity {$activity->activity_code}: {$data['reason']}", 'activity', $id, ['status' => $activity->status], ['status' => StatusEngine::ABANDONED]);
        return response()->json(['message' => 'Activity abandoned. It is now available for a supplementary plan and cannot be reused or modified.']);
    }

    public function pending(Request $request)
    {
        $q = $this->base($request)->where('activities.status', StatusEngine::PLAN_PENDING);
        $this->applyFilters($q, $request, false);
        return response()->json(['data' => $q->orderBy('activities.gp_id')->orderBy('activities.id')->get()]);
    }

    public function approve(Request $request)
    {
        $actor = $request->user();
        if (!$actor->isRole('gp_admin', 'block_admin', 'subdivision_admin', 'district_admin', 'state_admin', 'super_admin')) return response()->json(['message' => 'You cannot approve plans.'], 403);
        $data = $request->validate([
            'activity_ids' => ['required', 'array', 'min:1'],
            'activity_ids.*' => ['integer'],
            'approval_date' => ['required', 'date', 'before_or_equal:today'],
            'approval_remarks' => ['nullable', 'string', 'max:2000'],
            'approval_document' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:10240'],
        ]);
        $q = DB::table('activities')->whereIn('id', $data['activity_ids'])->where('status', StatusEngine::PLAN_PENDING);
        Jurisdiction::scopeGp($q, $actor);
        $activities = $q->get();
        if ($activities->isEmpty()) return response()->json(['message' => 'No Plan Pending activities found in your jurisdiction for the selected rows.'], 422);
        if ($activities->count() !== count(array_unique($data['activity_ids']))) return response()->json(['message' => 'Some selected activities are not pending, are outside your jurisdiction, or are already approved. Refresh and try again.'], 422);

        $docId = null;
        if ($request->hasFile('approval_document')) $docId = DocumentService::store($request->file('approval_document'), 'plan-approvals', $actor, 'Annual plan approval order dated ' . $data['approval_date']);
        DB::transaction(function () use ($activities, $data, $docId, $actor) {
            foreach ($activities as $a) {
                DB::table('activity_approvals')->updateOrInsert(['activity_id' => $a->id, 'approval_type' => 'Annual'], [
                    'financial_year_id' => $a->financial_year_id, 'approval_date' => $data['approval_date'], 'approval_document_id' => $docId,
                    'remarks' => $data['approval_remarks'] ?? null, 'approved_by' => $actor->id, 'created_at' => now(),
                ]);
                StatusEngine::transition($a->id, StatusEngine::PLAN_APPROVED, $actor, $data['approval_remarks'] ?: 'Annual plan approved', $docId);
            }
        });
        Audit::log('plan.bulk_approve', 'activities', 'Bulk approved ' . $activities->count() . ' activities', 'activity', null, null, ['ids' => $activities->pluck('id')->all()]);
        return response()->json(['message' => $activities->count() . ' activities approved.', 'approved' => $activities->count()]);
    }

    public function approved(Request $request)
    {
        $q = $this->base($request)->whereNotIn('activities.status', [StatusEngine::DRAFT, StatusEngine::PLAN_PENDING, StatusEngine::ABANDONED])->whereNotNull('activity_approvals.id');
        $this->applyFilters($q, $request, false);
        return response()->json(['data' => $q->orderByDesc('activity_approvals.approval_date')->orderBy('activities.id')->get()]);
    }

    public function export(Request $request)
    {
        $q = $this->base($request);
        $this->applyFilters($q, $request);
        $rows = $q->orderByDesc('activities.id')->limit(5000)->get()->map(fn ($a) => [
            $a->activity_code, $a->name, $a->gp_name, $a->block_name, $a->fy_name, $a->plan_type, $a->fund_name, $a->sansad_number, $a->scheme_category,
            (float) $a->estimated_amount, $a->status, $a->approval_date, $a->location,
        ])->all();
        $headings = ['Activity Code', 'Activity Name', 'Gram Panchayat', 'Block', 'Financial Year', 'Plan Type', 'Fund', 'Sansad No.', 'Scheme Category', 'Estimated Amount (INR)', 'Status', 'Approval Date', 'Location'];
        return Excel::download(new ArrayExport($headings, $rows), 'GP-SMMS-Activities-' . now()->format('Ymd-His') . '.xlsx');
    }

    public function workOrderPdf(Request $request, int $id)
    {
        $activity = $this->base($request)->where('activities.id', $id)->first();
        if (!$activity) return response()->json(['message' => 'Activity not found or outside your jurisdiction.'], 404);
        $wo = DB::table('work_orders')->where('activity_id', $id)->first();
        if (!$wo) return response()->json(['message' => 'Work Order has not been issued for this activity.'], 404);
        $gp = DB::table('gram_panchayats')->join('blocks', 'blocks.id', '=', 'gram_panchayats.block_id')->join('subdivisions', 'subdivisions.id', '=', 'gram_panchayats.subdivision_id')->join('districts', 'districts.id', '=', 'gram_panchayats.district_id')
            ->where('gram_panchayats.id', $activity->gp_id)->select('gram_panchayats.*', 'blocks.name as block_name', 'subdivisions.name as subdivision_name', 'districts.name as district_name')->first();
        $fy = DB::table('financial_years')->find($activity->financial_year_id);
        $verificationId = 'WBP' . now()->format('ymd') . strtoupper(\Illuminate\Support\Str::random(7));
        $verifyUrl = PdfService::verificationUrl($verificationId);
        $pdf = PdfService::make('pdf.work_order', [
            'gp' => $gp, 'fy' => $fy, 'workOrder' => $wo, 'activity' => $activity, 'verificationId' => $verificationId, 'verifyUrl' => $verifyUrl, 'qr' => PdfService::qrDataUri($verifyUrl),
        ]);
        Audit::log('work_order.pdf', 'work_orders', "Downloaded Work Order {$wo->work_order_number}", 'work_order', $wo->id);
        return PdfService::download($pdf, 'Work-Order-' . $wo->work_order_number . '.pdf');
    }

    private function validateActivity(Request $request, bool $creating): array
    {
        return $request->validate([
            'gp_id' => [$creating ? 'required' : 'nullable', 'integer', 'exists:gram_panchayats,id'],
            'name' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:5000'],
            'financial_year_id' => ['required', 'integer', 'exists:financial_years,id'],
            'plan_type' => ['nullable', Rule::in(['Annual', 'Supplementary'])],
            'fund_id' => ['required', 'integer', 'exists:funds,id'],
            'sansad_id' => ['required', 'integer', 'exists:sansads,id'],
            'scheme_category' => ['nullable', 'string', 'max:100'],
            'estimated_amount' => ['required', 'numeric', 'min:1', 'max:999999999999'],
            'location' => ['nullable', 'string', 'max:255'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'beneficiary_details' => ['nullable', 'string', 'max:3000'],
            'technical_details' => ['nullable', 'string', 'max:5000'],
            'supporting_documents' => ['nullable', 'array', 'max:5'],
            'supporting_documents.*' => ['file', 'mimes:pdf,jpg,jpeg,png,doc,docx', 'max:10240'],
            'action' => ['nullable', Rule::in(['draft', 'submit'])],
        ]);
    }

    private function saveDocuments(Request $request, int $activityId, $actor): void
    {
        if (!$request->hasFile('supporting_documents')) return;
        foreach ($request->file('supporting_documents') as $file) {
            $docId = DocumentService::store($file, 'activity-supporting', $actor, $file->getClientOriginalName());
            DB::table('activity_documents')->insert(['activity_id' => $activityId, 'document_id' => $docId, 'doc_type' => 'supporting', 'created_at' => now(), 'updated_at' => now()]);
        }
    }

    private function nextActivityCode(object $gp, object $fy): string
    {
        $short = str_replace('-', '', $gp->code);
        $fyShort = substr(str_replace('-', '', $fy->name), -4);
        $prefix = "WB-{$short}-{$fyShort}-";
        $last = DB::table('activities')->where('activity_code', 'like', $prefix . '%')->orderByDesc('id')->value('activity_code');
        $seq = $last ? ((int) substr($last, strlen($prefix))) + 1 : 1;
        do {
            $code = $prefix . str_pad((string) $seq, 3, '0', STR_PAD_LEFT);
            $exists = DB::table('activities')->where('activity_code', $code)->exists();
            $seq++;
        } while ($exists);
        return $code;
    }
}
