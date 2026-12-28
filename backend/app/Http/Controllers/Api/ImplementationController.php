<?php

namespace App\Http\Controllers\Api;

use App\Services\Audit;
use App\Services\DocumentService;
use App\Services\Jurisdiction;
use App\Services\PdfService;
use App\Services\StatusEngine;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class ImplementationController extends Controller
{
    /* ---------------- A. Technical approval ---------------- */

    public function technicalIndex(Request $request)
    {
        $q = $this->approvedActivities($request)
            ->leftJoin('technical_approvals', 'technical_approvals.activity_id', '=', 'activities.id')
            ->leftJoin('documents as nit_docs', 'nit_docs.id', '=', 'technical_approvals.nit_document_id')
            ->leftJoin('documents as est_docs', 'est_docs.id', '=', 'technical_approvals.estimate_document_id')
            ->addSelect('technical_approvals.status as technical_status', 'technical_approvals.remarks as technical_remarks', 'technical_approvals.approved_at', 'technical_approvals.nit_document_id', 'technical_approvals.estimate_document_id', 'nit_docs.original_name as nit_name', 'est_docs.original_name as estimate_name');
        if ($request->filled('technical_status')) {
            if ($request->technical_status === 'Pending') $q->where(fn ($w) => $w->whereNull('technical_approvals.status')->orWhere('technical_approvals.status', 'Pending'));
            else $q->where('technical_approvals.status', $request->technical_status);
        }
        return response()->json(['data' => $q->orderByDesc('activities.id')->limit(500)->get()]);
    }

    public function technicalAction(Request $request, int $activityId)
    {
        $actor = $request->user();
        if (!$actor->isRole('block_admin', 'subdivision_admin', 'district_admin', 'state_admin', 'super_admin')) return response()->json(['message' => 'Only Block or higher technical authority can approve technical estimates.'], 403);
        $act = $this->findActivity($request, $activityId);
        if (!$act) return response()->json(['message' => 'Activity not found or outside your jurisdiction.'], 404);
        $data = $request->validate([
            'action' => ['required', 'in:approve,reject'], 'remarks' => ['nullable', 'string', 'max:2000'],
            'nit_document' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:10240'],
            'estimate_document' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:10240'],
        ]);
        if ($act->status !== StatusEngine::PLAN_APPROVED) return response()->json(['message' => 'Technical approval is allowed only for Plan Approved activities.'], 422);
        $existing = DB::table('technical_approvals')->where('activity_id', $activityId)->first();
        $nitId = $existing->nit_document_id ?? null;
        $estId = $existing->estimate_document_id ?? null;
        if ($request->hasFile('nit_document')) $nitId = DocumentService::store($request->file('nit_document'), 'technical-nit', $actor, 'NIT – ' . $act->activity_code);
        if ($request->hasFile('estimate_document')) $estId = DocumentService::store($request->file('estimate_document'), 'technical-estimate', $actor, 'Technical estimate – ' . $act->activity_code);
        if ($data['action'] === 'approve' && (!$nitId || !$estId)) return response()->json(['message' => 'Upload both the NIT document and the technical estimate before approving.'], 422);
        DB::transaction(function () use ($activityId, $existing, $data, $nitId, $estId, $actor) {
            $row = ['nit_document_id' => $nitId, 'estimate_document_id' => $estId, 'status' => $data['action'] === 'approve' ? 'Approved' : 'Rejected', 'remarks' => $data['remarks'] ?? null, 'approved_by' => $data['action'] === 'approve' ? $actor->id : null, 'approved_at' => $data['action'] === 'approve' ? now() : null, 'updated_at' => now()];
            if ($existing) DB::table('technical_approvals')->where('id', $existing->id)->update($row);
            else DB::table('technical_approvals')->insert(array_merge($row, ['activity_id' => $activityId, 'created_at' => now()]));
            if ($data['action'] === 'approve') {
                StatusEngine::transition($activityId, StatusEngine::TECHNICAL_APPROVED, $actor, $data['remarks'] ?: 'Technical estimate and NIT approved', $estId);
            } else {
                Audit::log('technical.reject', 'technical_approvals', "Rejected technical estimate for {$this->activityCode($activityId)}: " . ($data['remarks'] ?? ''), 'activity', $activityId);
            }
        });
        return response()->json(['message' => $data['action'] === 'approve' ? 'Technical approval granted. Activity is now ready for administrative approval / Work Order.' : 'Technical approval rejected. The GP can correct and resubmit.']);
    }

    /* ---------------- B. Administrative approval / Work Order ---------------- */

    public function administrativeIndex(Request $request)
    {
        $q = $this->approvedActivities($request)
            ->join('technical_approvals', 'technical_approvals.activity_id', '=', 'activities.id')
            ->leftJoin('administrative_approvals', 'administrative_approvals.activity_id', '=', 'activities.id')
            ->leftJoin('work_orders', 'work_orders.activity_id', '=', 'activities.id')
            ->leftJoin('documents', 'documents.id', '=', 'work_orders.document_id')
            ->where('technical_approvals.status', 'Approved')
            ->whereIn('activities.status', [StatusEngine::TECHNICAL_APPROVED, StatusEngine::ADMIN_PENDING, StatusEngine::WORK_ONGOING])
            ->addSelect('technical_approvals.status as technical_status', 'administrative_approvals.status as administrative_status', 'administrative_approvals.remarks as administrative_remarks', 'work_orders.id as work_order_id', 'work_orders.work_order_number', 'work_orders.work_order_date', 'work_orders.amount as work_order_amount', 'work_orders.status as work_order_status', 'documents.original_name as work_order_document', 'work_orders.document_id as work_order_document_id');
        if ($request->filled('administrative_status')) $q->where('administrative_approvals.status', $request->administrative_status);
        return response()->json(['data' => $q->orderByDesc('activities.id')->limit(500)->get()]);
    }

    public function workOrderSave(Request $request, int $activityId)
    {
        $actor = $request->user();
        $act = $this->findActivity($request, $activityId);
        if (!$act) return response()->json(['message' => 'Activity not found or outside your jurisdiction.'], 404);
        if (!$actor->isRole('gp_admin', 'block_admin', 'subdivision_admin', 'district_admin', 'state_admin', 'super_admin')) return response()->json(['message' => 'You cannot submit a Work Order.'], 403);
        $tech = DB::table('technical_approvals')->where('activity_id', $activityId)->where('status', 'Approved')->exists();
        if (!$tech) return response()->json(['message' => 'Administrative approval is available only after technical approval.'], 422);
        if (!in_array($act->status, [StatusEngine::TECHNICAL_APPROVED, StatusEngine::ADMIN_PENDING], true)) return response()->json(['message' => 'A Work Order cannot be changed after work has started (status: ' . $act->status . ').'], 422);
        $data = $request->validate([
            'action' => ['required', 'in:draft,submit'], 'work_order_number' => ['required', 'string', 'max:80'], 'work_order_date' => ['required', 'date', 'before_or_equal:today'],
            'amount' => ['nullable', 'numeric', 'min:1', 'max:999999999999'], 'remarks' => ['nullable', 'string', 'max:2000'], 'work_order_document' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:10240'],
        ]);
        $existing = DB::table('work_orders')->where('activity_id', $activityId)->first();
        if (DB::table('work_orders')->where('work_order_number', $data['work_order_number'])->where('activity_id', '!=', $activityId)->exists()) return response()->json(['message' => 'This Work Order number is already used by another activity.', 'errors' => ['work_order_number' => ['Work Order number must be unique.']]], 422);
        $docId = $existing->document_id ?? null;
        if ($request->hasFile('work_order_document')) $docId = DocumentService::store($request->file('work_order_document'), 'work-orders', $actor, 'Work Order ' . $data['work_order_number']);
        if ($data['action'] === 'submit' && !$docId) return response()->json(['message' => 'Upload the signed Work Order before submitting.'], 422);
        $amount = $data['amount'] ?? ($existing->amount ?? $act->estimated_amount);
        DB::transaction(function () use ($activityId, $existing, $data, $amount, $docId, $actor, $act) {
            $wo = ['activity_id' => $activityId, 'gp_id' => $act->gp_id, 'financial_year_id' => $act->financial_year_id, 'work_order_number' => $data['work_order_number'], 'work_order_date' => $data['work_order_date'], 'amount' => $amount, 'document_id' => $docId, 'status' => $data['action'] === 'submit' ? 'Issued' : 'Draft', 'created_by' => $existing->created_by ?? $actor->id, 'updated_at' => now()];
            if ($existing) { DB::table('work_orders')->where('id', $existing->id)->update($wo); $woId = $existing->id; }
            else $woId = DB::table('work_orders')->insertGetId(array_merge($wo, ['created_at' => now()]));
            DB::table('administrative_approvals')->updateOrInsert(['activity_id' => $activityId], [
                'work_order_id' => $woId, 'status' => $data['action'] === 'submit' ? 'Submitted' : 'Pending', 'remarks' => $data['remarks'] ?? null,
                'submitted_by' => $data['action'] === 'submit' ? $actor->id : null, 'submitted_at' => $data['action'] === 'submit' ? now() : null, 'created_at' => now(), 'updated_at' => now(),
            ]);
            if ($data['action'] === 'submit') {
                if ($act->status === StatusEngine::TECHNICAL_APPROVED) StatusEngine::transition($activityId, StatusEngine::ADMIN_PENDING, $actor, 'Work Order submitted for administrative approval', $docId);
                if (DB::table('activities')->where('id', $activityId)->value('status') === StatusEngine::ADMIN_PENDING) {
                    StatusEngine::transition($activityId, StatusEngine::WORK_ONGOING, $actor, 'Work Order ' . $data['work_order_number'] . ' issued. Work is ongoing.', $docId);
                }
            }
        });
        Audit::log('work_order.' . $data['action'], 'work_orders', "Work Order {$data['work_order_number']} " . ($data['action'] === 'submit' ? 'issued' : 'saved as draft') . " for {$act->activity_code}", 'activity', $activityId);
        return response()->json(['message' => $data['action'] === 'submit' ? 'Work Order submitted. Activity moved to Work Ongoing.' : 'Work Order saved as draft.']);
    }

    /* ---------------- C. Physical progress (web) ---------------- */

    public function progressIndex(Request $request)
    {
        $q = $this->approvedActivities($request)
            ->join('work_orders', 'work_orders.activity_id', '=', 'activities.id')
            ->whereIn('activities.status', [StatusEngine::WORK_ONGOING, StatusEngine::WORK_COMPLETED, StatusEngine::INSPECTION_PENDING, StatusEngine::INSPECTION_COMPLETED, StatusEngine::FINAL_BILL_SUBMITTED, StatusEngine::PAYMENT_PROCESSED])
            ->select('activities.id', 'activities.activity_code', 'activities.name', 'activities.gp_id', 'gram_panchayats.name as gp_name', 'blocks.name as block_name', 'funds.name as fund_name', 'activities.estimated_amount', 'activities.status', 'activities.latitude', 'activities.longitude', 'activities.location', 'work_orders.work_order_number', 'work_orders.id as work_order_id', 'activities.financial_year_id', 'financial_years.name as fy_name');
        $rows = $q->orderByDesc('activities.id')->limit(300)->get();
        $ids = $rows->pluck('id')->all();
        $progress = DB::table('physical_progress')->leftJoin('users', 'users.id', '=', 'physical_progress.uploaded_by')->whereIn('activity_id', $ids ?: [0])->select('physical_progress.*', 'users.name as uploaded_by_name')->orderByDesc('captured_at')->get()->groupBy('activity_id');
        $images = DB::table('progress_images')->whereIn('physical_progress_id', $progress->flatten(1)->pluck('id')->all() ?: [0])->get()->groupBy('physical_progress_id');
        foreach ($progress as $pid => $items) foreach ($items as $p) $p->images = $images->get($p->id, collect());
        foreach ($rows as $r) $r->progress = $progress->get($r->id, collect())->values();
        return response()->json(['data' => $rows]);
    }

    public function progressVerify(Request $request, int $progressId)
    {
        $actor = $request->user();
        if (!$actor->isRole('block_admin', 'subdivision_admin', 'district_admin', 'state_admin', 'super_admin')) return response()->json(['message' => 'Only Block or higher authority can verify or publish geo-tagged photographs.'], 403);
        $progress = DB::table('physical_progress')->find($progressId);
        if (!$progress) return response()->json(['message' => 'Progress record not found.'], 404);
        $act = $this->findActivity($request, (int) $progress->activity_id);
        if (!$act) return response()->json(['message' => 'This progress record is outside your jurisdiction.'], 403);
        $data = $request->validate(['action' => ['required', 'in:verify,reject,publish,unpublish'], 'remarks' => ['nullable', 'string', 'max:1000']]);
        $update = match ($data['action']) {
            'verify' => ['is_verified' => 1, 'status' => 'Verified', 'verified_by' => $actor->id, 'verified_at' => now(), 'is_public' => 1],
            'reject' => ['is_verified' => 0, 'status' => 'Rejected', 'verified_by' => $actor->id, 'verified_at' => now(), 'is_public' => 0],
            'publish' => ['is_public' => 1],
            'unpublish' => ['is_public' => 0],
        };
        if (in_array($data['action'], ['publish', 'unpublish'], true) && !$progress->is_verified) return response()->json(['message' => 'Only backend-verified photographs can be published.'], 422);
        if ($data['action'] === 'unpublish' || $data['action'] === 'verify') {
            DB::table('physical_progress')->where('id', $progressId)->update($update + ['updated_at' => now()]);
        } else {
            DB::table('physical_progress')->where('id', $progressId)->update($update);
        }
        Audit::log('progress.' . $data['action'], 'physical_progress', ucfirst($data['action']) . " progress stage {$progress->stage} for {$act->activity_code}", 'physical_progress', $progressId, ['status' => $progress->status, 'is_public' => (bool) $progress->is_public], $update);
        return response()->json(['message' => match ($data['action']) { 'verify' => 'Photograph verified and published to the Citizen Portal.', 'reject' => 'Photograph rejected.', 'publish' => 'Photograph published to the Citizen Portal.', default => 'Photograph removed from the Citizen Portal.' }]);
    }

    /* ---------------- Work Order register, PDF and ZIP ---------------- */

    public function workOrders(Request $request)
    {
        $q = DB::table('work_orders')->join('activities', 'activities.id', '=', 'work_orders.activity_id')->join('gram_panchayats', 'gram_panchayats.id', '=', 'work_orders.gp_id')->join('blocks', 'blocks.id', '=', 'gram_panchayats.block_id')->join('financial_years', 'financial_years.id', '=', 'work_orders.financial_year_id')
            ->leftJoin('documents', 'documents.id', '=', 'work_orders.document_id')->where('work_orders.status', 'Issued')
            ->select('work_orders.*', 'activities.activity_code', 'activities.name as activity_name', 'activities.status as activity_status', 'gram_panchayats.name as gp_name', 'gram_panchayats.code as gp_code', 'blocks.name as block_name', 'blocks.id as block_id', 'financial_years.name as fy_name', 'documents.original_name as document_name');
        Jurisdiction::scopeGp($q, $request->user(), 'work_orders.gp_id');
        if ($request->filled('financial_year_id')) $q->where('work_orders.financial_year_id', $request->financial_year_id);
        if ($request->filled('block_id')) $q->where('blocks.id', $request->block_id);
        if ($request->filled('gp_id')) $q->where('work_orders.gp_id', $request->gp_id);
        if ($request->filled('q')) $q->where(fn ($w) => $w->where('work_orders.work_order_number', 'like', '%' . $request->q . '%')->orWhere('activities.activity_code', 'like', '%' . $request->q . '%')->orWhere('activities.name', 'like', '%' . $request->q . '%'));
        $rows = $q->orderByDesc('work_orders.work_order_date')->get();
        return response()->json(['data' => $rows, 'total' => (float) $rows->sum('amount')]);
    }

    public function workOrdersZip(Request $request)
    {
        $data = $request->validate(['work_order_ids' => ['required', 'array', 'min:1', 'max:50'], 'work_order_ids.*' => ['integer']]);
        $q = DB::table('work_orders')->join('activities', 'activities.id', '=', 'work_orders.activity_id')->whereIn('work_orders.id', $data['work_order_ids']);
        Jurisdiction::scopeGp($q, $request->user(), 'work_orders.gp_id');
        $orders = $q->get();
        if ($orders->isEmpty()) return response()->json(['message' => 'No work orders found in your jurisdiction for the selected rows.'], 422);
        $zip = new \ZipArchive();
        $tmp = tempnam(sys_get_temp_dir(), 'gpzip');
        if ($zip->open($tmp, \ZipArchive::CREATE | \ZipArchive::OVERWRITE) !== true) return response()->json(['message' => 'Could not create ZIP archive.'], 500);
        foreach ($orders as $wo) {
            $zip->addFromString('Work-Order-' . preg_replace('/[^A-Za-z0-9_\-]/', '_', $wo->work_order_number) . '.pdf', $this->workOrderPdfContent($wo->id));
        }
        $zip->close();
        $content = file_get_contents($tmp);
        @unlink($tmp);
        Audit::log('work_order.zip', 'work_orders', 'Downloaded ZIP of ' . $orders->count() . ' work orders', 'work_order', null);
        return response($content, 200, [
            'Content-Type' => 'application/zip',
            'Content-Disposition' => 'attachment; filename="GP-SMMS-Work-Orders-' . now()->format('Ymd-His') . '.zip"',
            'Cache-Control' => 'private, no-store',
        ]);
    }

    private function workOrderPdfContent(int $workOrderId): string
    {
        $activity = DB::table('activities')->join('funds', 'funds.id', '=', 'activities.fund_id')->join('financial_years', 'financial_years.id', '=', 'activities.financial_year_id')->leftJoin('sansads', 'sansads.id', '=', 'activities.sansad_id')
            ->where('activities.id', DB::table('work_orders')->where('id', $workOrderId)->value('activity_id'))
            ->select('activities.*', 'funds.name as fund_name', 'financial_years.name as fy_name', 'sansads.number as sansad_number', 'sansads.name as sansad_name')->first();
        $workOrder = DB::table('work_orders')->find($workOrderId);
        $gp = DB::table('gram_panchayats')->join('blocks', 'blocks.id', '=', 'gram_panchayats.block_id')->join('subdivisions', 'subdivisions.id', '=', 'gram_panchayats.subdivision_id')->join('districts', 'districts.id', '=', 'gram_panchayats.district_id')
            ->where('gram_panchayats.id', $workOrder->gp_id)->select('gram_panchayats.*', 'blocks.name as block_name', 'subdivisions.name as subdivision_name', 'districts.name as district_name')->first();
        $fy = DB::table('financial_years')->find($workOrder->financial_year_id);
        $verificationId = 'WBP' . now()->format('ymd') . strtoupper(Str::random(7));
        $verifyUrl = PdfService::verificationUrl($verificationId);
        return PdfService::make('pdf.work_order', [
            'gp' => $gp, 'fy' => $fy, 'workOrder' => $workOrder, 'activity' => $activity, 'verificationId' => $verificationId, 'verifyUrl' => $verifyUrl, 'qr' => PdfService::qrDataUri($verifyUrl),
        ])->output();
    }

    /* ---------------- GeoTrack mobile API ---------------- */

    public function geoDashboard(Request $request)
    {
        $gpIds = Jurisdiction::gpIds($request->user());
        $assigned = DB::table('activities')->join('work_orders', 'work_orders.activity_id', '=', 'activities.id')
            ->whereIn('activities.gp_id', $gpIds ?: [0])->where('work_orders.status', 'Issued')
            ->whereNotIn('activities.status', [StatusEngine::ABANDONED])->pluck('activities.id')->all();
        $accepted = DB::table('physical_progress')->whereIn('activity_id', $assigned ?: [0])->where('is_verified', 1)->where('status', '!=', 'Rejected')->get();
        $done = fn ($id, $stage) => $accepted->where('activity_id', $id)->where('stage', $stage)->isNotEmpty();
        $pendingBefore = $pendingOngoing = $pendingCompleted = $completed = 0;
        foreach ($assigned as $id) {
            if (!$done($id, 'Before')) $pendingBefore++;
            elseif (!$done($id, 'Ongoing')) $pendingOngoing++;
            elseif (!$done($id, 'Completed')) $pendingCompleted++;
            else $completed++;
        }
        return response()->json([
            'total_assigned' => count($assigned), 'before_pending' => $pendingBefore, 'ongoing_pending' => $pendingOngoing,
            'completion_pending' => $pendingCompleted, 'completed' => $completed,
            'pending_sync' => $request->integer('pending_sync', 0), 'server_time' => now()->toIso8601String(),
            'gp' => DB::table('gram_panchayats')->whereIn('id', $gpIds ?: [0])->select('id', 'name', 'code')->first(),
        ]);
    }

    public function geoActivities(Request $request)
    {
        $q = DB::table('activities')->join('work_orders', 'work_orders.activity_id', '=', 'activities.id')->join('gram_panchayats', 'gram_panchayats.id', '=', 'activities.gp_id')->join('blocks', 'blocks.id', '=', 'gram_panchayats.block_id')->join('financial_years', 'financial_years.id', '=', 'activities.financial_year_id')
            ->whereIn('activities.gp_id', Jurisdiction::gpIds($request->user()) ?: [0])->where('work_orders.status', 'Issued')->where('activities.status', '!=', StatusEngine::ABANDONED)
            ->select('activities.id', 'activities.activity_code', 'activities.name', 'activities.description', 'activities.gp_id', 'activities.latitude', 'activities.longitude', 'activities.location', 'activities.status', 'activities.estimated_amount', 'activities.financial_year_id', 'gram_panchayats.name as gp_name', 'blocks.name as block_name', 'financial_years.name as fy_name', 'work_orders.work_order_number', 'work_orders.work_order_date');
        if ($request->filled('financial_year_id')) $q->where('activities.financial_year_id', $request->financial_year_id);
        if ($request->filled('q')) $q->where(fn ($w) => $w->where('activities.activity_code', 'like', '%' . $request->q . '%')->orWhere('activities.name', 'like', '%' . $request->q . '%'));
        $rows = $q->orderBy('activities.activity_code')->get();
        $progress = DB::table('physical_progress')->whereIn('activity_id', $rows->pluck('id')->all() ?: [0])->where('status', '!=', 'Rejected')->get()->groupBy('activity_id');
        foreach ($rows as $r) {
            $r->stages_done = $progress->get($r->id, collect())->pluck('stage')->unique()->values();
            $r->next_stage = !$r->stages_done->contains('Before') ? 'Before' : (!$r->stages_done->contains('Ongoing') ? 'Ongoing' : (!$r->stages_done->contains('Completed') ? 'Completed' : null));
        }
        return response()->json(['data' => $rows]);
    }

    public function geoHistory(Request $request, int $activityId)
    {
        $act = $this->findActivity($request, $activityId);
        if (!$act) return response()->json(['message' => 'Activity not found or outside your jurisdiction.'], 404);
        $rows = DB::table('physical_progress')->where('activity_id', $activityId)->orderByDesc('captured_at')->get();
        foreach ($rows as $p) $p->images = DB::table('progress_images')->where('physical_progress_id', $p->id)->get();
        return response()->json(['data' => $rows]);
    }

    public function geoUpload(Request $request)
    {
        $actor = $request->user();
        if (!$actor->isRole('gp_admin', 'super_admin')) return response()->json(['message' => 'Only GP field accounts can upload physical progress.'], 403);
        $data = $request->validate([
            'activity_code' => ['required', 'string', 'max:40'], 'stage' => ['required', 'in:Before,Ongoing,Completed'],
            'client_uuid' => ['required', 'string', 'max:80', 'regex:/^[A-Za-z0-9_\-]+$/'],
            'latitude' => ['required', 'numeric', 'between:-90,90'], 'longitude' => ['required', 'numeric', 'between:-180,180'],
            'gps_accuracy' => ['required', 'numeric', 'min:0', 'max:500'], 'captured_at' => ['required', 'date'],
            'device_id' => ['nullable', 'string', 'max:120'], 'image' => ['required', 'file', 'mimes:jpg,jpeg,png,webp', 'max:6144'],
        ]);
        $dupe = DB::table('physical_progress')->where('client_uuid', $data['client_uuid'])->first();
        if ($dupe) return response()->json(['message' => 'This photograph was already uploaded. Duplicate ignored.', 'duplicate' => true, 'id' => $dupe->id], 200);

        $act = DB::table('activities')->where('activity_code', $data['activity_code'])->first();
        if (!$act) return response()->json(['message' => 'Activity code not found.'], 404);
        if (!Jurisdiction::canAccessGp($actor, (int) $act->gp_id)) return response()->json(['message' => 'This activity is outside your assigned Gram Panchayat.'], 403);
        $wo = DB::table('work_orders')->where('activity_id', $act->id)->where('status', 'Issued')->first();
        if (!$wo) return response()->json(['message' => 'Work Order has not been issued for this activity.'], 422);
        if ($act->status !== StatusEngine::WORK_ONGOING) return response()->json(['message' => "Geo-tagging is not open for this activity (status: {$act->status})."], 422);

        $lat = (float) $data['latitude']; $lng = (float) $data['longitude'];
        if ($act->latitude === null || $act->longitude === null) return response()->json(['message' => 'The worksite coordinates are not recorded. Ask the GP office to update the activity location before capture.'], 422);
        if (abs($lat) < 0.0001 && abs($lng) < 0.0001) return response()->json(['message' => 'GPS coordinates are invalid. Move to an open area and capture again.'], 422);
        if ((float) $data['gps_accuracy'] > 100) return response()->json(['message' => 'GPS accuracy is too low (' . round((float) $data['gps_accuracy']) . ' m). Wait for a clear signal (100 m or better) and retry.'], 422);
        $distance = $this->haversine($lat, $lng, (float) $act->latitude, (float) $act->longitude);
        $limit = (float) SettingsController::geoFence();
        if ($distance > $limit) return response()->json(['message' => 'You are ' . round($distance) . ' m away from the worksite. Move within ' . $limit . ' m of the recorded location.'], 422);
        $captured = \Carbon\Carbon::parse($data['captured_at']);
        if ($captured->isFuture() && $captured->diffInMinutes(now()) > 5) return response()->json(['message' => 'Capture time cannot be in the future.'], 422);
        if ($captured->lt(now()->subDays(7))) return response()->json(['message' => 'This capture is more than 7 days old and cannot be synced. Capture a fresh photograph.'], 422);

        // Enforce stage order and avoid duplicate stage submissions.
        $accepted = DB::table('physical_progress')->where('activity_id', $act->id)->where('is_verified', 1)->where('status', '!=', 'Rejected')->pluck('stage')->all();
        $need = ['Before' => [], 'Ongoing' => ['Before'], 'Completed' => ['Before', 'Ongoing']][$data['stage']];
        foreach ($need as $n) if (!in_array($n, $accepted, true)) return response()->json(['message' => "Capture the '{$n}' stage first."], 422);
        if (in_array($data['stage'], $accepted, true)) return response()->json(['message' => "The '{$data['stage']}' photograph is already uploaded for this activity."], 422);

        $binary = file_get_contents($request->file('image')->getRealPath());
        try { $img = DocumentService::storeProgressImage($binary, 'jpg'); } catch (\RuntimeException $e) { return response()->json(['message' => $e->getMessage()], 422); }

        try {
            $id = DB::transaction(function () use ($data, $act, $img, $captured, $distance, $actor, $lat, $lng) {
                $pid = DB::table('physical_progress')->insertGetId([
                    'activity_id' => $act->id, 'stage' => $data['stage'], 'status' => 'Verified', 'captured_at' => $captured,
                    'verified_latitude' => $lat, 'verified_longitude' => $lng, 'gps_accuracy' => $data['gps_accuracy'], 'distance_from_site_m' => round($distance, 2),
                    'device_id' => $data['device_id'] ?? null, 'uploaded_by' => $actor->id, 'is_verified' => 1, 'verified_by' => null, 'verified_at' => now(),
                    'is_public' => 0, 'client_uuid' => $data['client_uuid'], 'created_at' => now(),
                ]);
                DB::table('progress_images')->insert([
                    'physical_progress_id' => $pid, 'file_path' => $img['path'], 'original_name' => $data['activity_code'] . '-' . $data['stage'] . '.jpg', 'mime_type' => $img['mime'], 'size' => $img['size'],
                    'checksum' => $img['checksum'], 'latitude' => $lat, 'longitude' => $lng, 'captured_at' => $captured, 'uploaded_at' => now(),
                ]);
                if ($data['stage'] === 'Completed') StatusEngine::transition($act->id, StatusEngine::WORK_COMPLETED, $actor, 'Work completion photograph geo-tagged and validated by the backend', null);
                return $pid;
            });
        } catch (\RuntimeException $e) { return response()->json(['message' => $e->getMessage()], 422); }
        Audit::log('geo.progress_upload', 'physical_progress', "Geo-tagged {$data['stage']} photograph for {$act->activity_code} (distance {$distance}m)", 'physical_progress', $id);
        return response()->json(['message' => "{$data['stage']} photograph uploaded and verified.", 'id' => $id, 'distance_from_site_m' => round($distance, 1), 'image_url' => '/' . $img['path'], 'status' => 'Verified'], 201);
    }

    private function haversine(float $lat1, float $lon1, float $lat2, float $lon2): float
    {
        $r = 6371000;
        $dLat = deg2rad($lat2 - $lat1); $dLon = deg2rad($lon2 - $lon1);
        $a = sin($dLat / 2) ** 2 + cos(deg2rad($lat1)) * cos(deg2rad($lat2)) * sin($dLon / 2) ** 2;
        return 2 * $r * asin(min(1, sqrt($a)));
    }

    private function approvedActivities(Request $request)
    {
        $q = DB::table('activities')->join('funds', 'funds.id', '=', 'activities.fund_id')->join('financial_years', 'financial_years.id', '=', 'activities.financial_year_id')->join('gram_panchayats', 'gram_panchayats.id', '=', 'activities.gp_id')->join('blocks', 'blocks.id', '=', 'gram_panchayats.block_id')
            ->whereNotIn('activities.status', [StatusEngine::DRAFT, StatusEngine::PLAN_PENDING, StatusEngine::ABANDONED])
            ->select('activities.*', 'funds.name as fund_name', 'financial_years.name as fy_name', 'gram_panchayats.name as gp_name', 'blocks.name as block_name', 'blocks.id as block_id', 'gram_panchayats.subdivision_id as subdivision_id');
        Jurisdiction::scopeGp($q, $request->user(), 'activities.gp_id');
        if ($request->filled('financial_year_id')) $q->where('activities.financial_year_id', $request->financial_year_id);
        if ($request->filled('gp_id')) $q->where('activities.gp_id', $request->gp_id);
        if ($request->filled('block_id')) $q->where('blocks.id', $request->block_id);
        if ($request->filled('q')) $q->where(fn ($w) => $w->where('activities.activity_code', 'like', '%' . $request->q . '%')->orWhere('activities.name', 'like', '%' . $request->q . '%'));
        return $q;
    }

    private function findActivity(Request $request, int $id): ?object
    {
        $act = DB::table('activities')->where('id', $id)->first();
        if (!$act || !Jurisdiction::canAccessGp($request->user(), (int) $act->gp_id)) return null;
        return $act;
    }

    private function activityCode(int $id): string
    {
        return (string) DB::table('activities')->where('id', $id)->value('activity_code');
    }
}
