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

class SupplementaryController extends Controller
{
    private function planQuery(Request $request)
    {
        $q = DB::table('supplementary_plans')
            ->join('gram_panchayats', 'gram_panchayats.id', '=', 'supplementary_plans.gp_id')
            ->join('financial_years', 'financial_years.id', '=', 'supplementary_plans.financial_year_id')
            ->join('blocks', 'blocks.id', '=', 'gram_panchayats.block_id')
            ->leftJoin('users', 'users.id', '=', 'supplementary_plans.submitted_by')
            ->select('supplementary_plans.*', 'gram_panchayats.name as gp_name', 'gram_panchayats.code as gp_code', 'blocks.name as block_name', 'blocks.id as block_id', 'financial_years.name as fy_name', 'users.name as submitted_by_name',
                DB::raw('(SELECT COALESCE(SUM(amount),0) FROM supplementary_items WHERE supplementary_items.plan_id = supplementary_plans.id AND item_type = "Abandoned") as abandoned_total'),
                DB::raw('(SELECT COALESCE(SUM(amount),0) FROM supplementary_items WHERE supplementary_items.plan_id = supplementary_plans.id AND item_type = "New") as new_total'),
                DB::raw('(SELECT COUNT(*) FROM supplementary_items WHERE supplementary_items.plan_id = supplementary_plans.id) as item_count'));
        Jurisdiction::scopeGp($q, $request->user(), 'supplementary_plans.gp_id');
        return $q;
    }

    public function index(Request $request)
    {
        $q = $this->planQuery($request);
        if ($request->filled('status')) $q->where('supplementary_plans.status', $request->status);
        if ($request->filled('financial_year_id')) $q->where('supplementary_plans.financial_year_id', $request->financial_year_id);
        if ($request->filled('origin_level')) $q->where('supplementary_plans.origin_level', $request->origin_level);
        if ($request->filled('gp_id')) $q->where('supplementary_plans.gp_id', $request->gp_id);
        if ($request->filled('block_id')) $q->where('blocks.id', $request->block_id);
        if ($request->filled('q')) $q->where(fn ($w) => $w->where('supplementary_plans.plan_number', 'like', '%' . $request->q . '%')->orWhere('supplementary_plans.title', 'like', '%' . $request->q . '%')->orWhere('gram_panchayats.name', 'like', '%' . $request->q . '%'));
        $rows = $q->orderByDesc('supplementary_plans.id')->limit(500)->get();
        return response()->json(['data' => $rows]);
    }

    public function show(Request $request, int $id)
    {
        $plan = $this->planQuery($request)->where('supplementary_plans.id', $id)->first();
        if (!$plan) return response()->json(['message' => 'Supplementary plan not found or outside your jurisdiction.'], 404);
        $items = DB::table('supplementary_items')->leftJoin('activities', 'activities.id', '=', 'supplementary_items.activity_id')->leftJoin('funds', 'funds.id', '=', 'activities.fund_id')->leftJoin('sansads', 'sansads.id', '=', 'activities.sansad_id')->leftJoin('abandoned_activities', 'abandoned_activities.activity_id', '=', 'supplementary_items.activity_id')
            ->where('supplementary_items.plan_id', $id)
            ->select('supplementary_items.*', 'activities.activity_code', 'activities.name', 'activities.status as activity_status', 'activities.scheme_category', 'activities.location', 'funds.name as fund_name', 'sansads.number as sansad_number', 'abandoned_activities.reason as abandoned_reason')
            ->orderBy('supplementary_items.item_type')->orderBy('supplementary_items.id')->get();
        $approvals = DB::table('supplementary_approvals')->leftJoin('users', 'users.id', '=', 'supplementary_approvals.acted_by')->leftJoin('documents', 'documents.id', '=', 'supplementary_approvals.document_id')->where('plan_id', $id)->select('supplementary_approvals.*', 'users.name as acted_by_name', 'users.designation as acted_by_designation', 'documents.original_name as document_name')->orderBy('id')->get();
        $docNames = [];
        foreach (['template_document_id' => 'template', 'resolution_document_id' => 'resolution', 'recommendation_document_id' => 'recommendation', 'signed_recommendation_document_id' => 'signed_recommendation', 'final_approval_document_id' => 'final_approval'] as $col => $key) {
            $docNames[$key] = $plan->$col ? DB::table('documents')->where('id', $plan->$col)->first(['id', 'original_name', 'title']) : null;
        }
        return response()->json(['plan' => $plan, 'items' => $items, 'approvals' => $approvals, 'documents' => $docNames]);
    }

    public function availableAbandoned(Request $request)
    {
        $data = $request->validate(['gp_id' => ['required', 'integer', 'exists:gram_panchayats,id'], 'financial_year_id' => ['required', 'integer', 'exists:financial_years,id']]);
        if (!Jurisdiction::canAccessGp($request->user(), (int) $data['gp_id'])) return response()->json(['message' => 'This Gram Panchayat is outside your jurisdiction.'], 403);
        $rows = DB::table('abandoned_activities')
            ->join('activities', 'activities.id', '=', 'abandoned_activities.activity_id')
            ->join('funds', 'funds.id', '=', 'activities.fund_id')
            ->join('financial_years', 'financial_years.id', '=', 'activities.financial_year_id')
            ->leftJoin('activity_approvals', 'activity_approvals.activity_id', '=', 'activities.id')
            ->where('abandoned_activities.gp_id', $data['gp_id'])->where('activities.financial_year_id', $data['financial_year_id'])->where('abandoned_activities.is_used_in_supplementary', 0)
            ->select('activities.id as activity_id', 'activities.activity_code', 'activities.name', 'activities.estimated_amount as amount', 'activities.fund_id', 'funds.name as fund_name', 'financial_years.name as fy_name', 'abandoned_activities.reason', 'abandoned_activities.abandoned_at', 'activity_approvals.approval_date', 'activity_approvals.approval_document_id')
            ->orderBy('activities.activity_code')->get();
        return response()->json(['data' => $rows]);
    }

    public function store(Request $request)
    {
        $actor = $request->user();
        if (!$actor->isRole('gp_admin', 'block_admin', 'super_admin')) return response()->json(['message' => 'Only GP Admin or Block Admin can start a supplementary plan.'], 403);
        $data = $request->validate([
            'gp_id' => ['required', 'integer', 'exists:gram_panchayats,id'],
            'financial_year_id' => ['required', 'integer', 'exists:financial_years,id'],
            'title' => ['required', 'string', 'max:200'],
            'origin_level' => ['nullable', 'in:GP,Block'],
            'items' => ['nullable', 'array'],
            'items.*.item_type' => ['required', 'in:Abandoned,New'],
            'items.*.activity_id' => ['nullable', 'integer'],
            'items.*.name' => ['nullable', 'string', 'max:255'],
            'items.*.fund_id' => ['nullable', 'integer', 'exists:funds,id'],
            'items.*.sansad_id' => ['nullable', 'integer', 'exists:sansads,id'],
            'items.*.scheme_category' => ['nullable', 'string', 'max:100'],
            'items.*.amount' => ['nullable', 'numeric', 'min:1'],
            'items.*.remarks' => ['nullable', 'string', 'max:1000'],
            'items.*.description' => ['nullable', 'string', 'max:3000'],
            'items.*.location' => ['nullable', 'string', 'max:255'],
        ]);
        $origin = $actor->isRole('block_admin') || ($actor->isRole('super_admin') && ($data['origin_level'] ?? 'GP') === 'Block') ? 'Block' : 'GP';
        if ($origin === 'GP' && !$actor->isRole('gp_admin', 'super_admin')) return response()->json(['message' => 'Only GP Admin can create a GP-originated supplementary plan.'], 403);
        if (!$actor->isRole('super_admin') && !Jurisdiction::canAccessGp($actor, (int) $data['gp_id'])) return response()->json(['message' => 'This Gram Panchayat is outside your jurisdiction.'], 403);
        if (!empty($data['items'])) {
            foreach ($data['items'] as $i => $item) if ($item['item_type'] === 'New') {
                foreach (['name', 'fund_id', 'sansad_id', 'amount'] as $req) if (empty($item[$req])) return response()->json(['message' => 'New activity row ' . ($i + 1) . ' needs ' . str_replace('_', ' ', $req) . '.', 'errors' => ["items.{$i}.{$req}" => ['Required for new activity.']]], 422);
            }
            foreach ($data['items'] as $i => $item) if ($item['item_type'] === 'Abandoned' && empty($item['activity_id'])) {
                foreach (['name', 'fund_id', 'amount'] as $req) if (empty($item[$req])) return response()->json(['message' => 'Section A activity row ' . ($i + 1) . ' needs ' . str_replace('_', ' ', $req) . '.', 'errors' => ["items.{$i}.{$req}" => ['Required for Section A activity.']]], 422);
            }
        }
        try {
            $result = DB::transaction(function () use ($data, $actor, $origin) {
                $gp = DB::table('gram_panchayats')->find($data['gp_id']);
                $fy = DB::table('financial_years')->find($data['financial_year_id']);
                $planId = DB::table('supplementary_plans')->insertGetId([
                    'plan_number' => $this->nextPlanNumber($gp, $fy), 'gp_id' => $gp->id, 'financial_year_id' => $fy->id, 'title' => $data['title'],
                    'origin_level' => $origin, 'status' => 'Draft', 'current_level' => $origin === 'Block' ? 'Block' : 'GP',
                    'created_at' => now(), 'updated_at' => now(),
                ]);
                foreach ($data['items'] ?? [] as $item) $this->insertItem($planId, $item, $gp, $actor);
                DB::table('supplementary_approvals')->insert(['plan_id' => $planId, 'level' => $origin, 'action' => 'Created', 'remarks' => 'Plan created as draft', 'acted_by' => $actor->id, 'acted_at' => now()]);
                return $planId;
            });
        } catch (\RuntimeException $e) { return response()->json(['message' => $e->getMessage()], 422); }
        Audit::log('supplementary.create', 'supplementary', "Created supplementary plan #{$result}", 'supplementary_plan', $result);
        return response()->json(['message' => 'Supplementary plan saved as draft.', 'id' => $result], 201);
    }

    public function update(Request $request, int $id)
    {
        $plan = DB::table('supplementary_plans')->find($id);
        if (!$plan) return response()->json(['message' => 'Supplementary plan not found.'], 404);
        $this->assertEditable($request, $plan);
        $data = $request->validate(['title' => ['required', 'string', 'max:200']]);
        DB::table('supplementary_plans')->where('id', $id)->update(['title' => $data['title'], 'updated_at' => now()]);
        Audit::log('supplementary.update', 'supplementary', "Updated supplementary plan {$plan->plan_number}", 'supplementary_plan', $id, ['title' => $plan->title], $data);
        return response()->json(['message' => 'Plan title updated.']);
    }

    public function addItem(Request $request, int $planId)
    {
        $plan = DB::table('supplementary_plans')->find($planId);
        if (!$plan) return response()->json(['message' => 'Supplementary plan not found.'], 404);
        $this->assertEditable($request, $plan);
        $data = $request->validate([
            'item_type' => ['required', 'in:Abandoned,New'], 'activity_id' => ['nullable', 'integer'],
            'name' => ['nullable', 'string', 'max:255'], 'fund_id' => ['nullable', 'integer', 'exists:funds,id'], 'sansad_id' => ['nullable', 'integer', 'exists:sansads,id'],
            'scheme_category' => ['nullable', 'string', 'max:100'], 'amount' => ['nullable', 'numeric', 'min:1'], 'remarks' => ['nullable', 'string', 'max:1000'], 'description' => ['nullable', 'string', 'max:3000'], 'location' => ['nullable', 'string', 'max:255'],
        ]);
        if ($data['item_type'] === 'New') {
            foreach (['name', 'fund_id', 'sansad_id', 'amount'] as $req) if (empty($data[$req])) return response()->json(['message' => str_replace('_', ' ', ucfirst($req)) . ' is required for a new activity.'], 422);
        } else if (empty($data['activity_id'])) {
            foreach (['name', 'fund_id', 'amount'] as $req) if (empty($data[$req])) return response()->json(['message' => str_replace('_', ' ', ucfirst($req)) . ' is required for a Section A main plan activity.'], 422);
        }
        $gp = DB::table('gram_panchayats')->find($plan->gp_id);
        try { $itemId = DB::transaction(fn () => $this->insertItem($planId, $data, $gp, $request->user())); }
        catch (\RuntimeException $e) { return response()->json(['message' => $e->getMessage()], 422); }
        Audit::log('supplementary.add_item', 'supplementary', "Added {$data['item_type']} item to plan {$plan->plan_number}", 'supplementary_plan', $planId);
        return response()->json(['message' => $data['item_type'] === 'New' ? 'New activity added to plan with a unique activity code.' : 'Abandoned activity added to plan.', 'id' => $itemId], 201);
    }

    public function removeItem(Request $request, int $planId, int $itemId)
    {
        $plan = DB::table('supplementary_plans')->find($planId);
        if (!$plan) return response()->json(['message' => 'Supplementary plan not found.'], 404);
        $this->assertEditable($request, $plan);
        $item = DB::table('supplementary_items')->where('id', $itemId)->where('plan_id', $planId)->first();
        if (!$item) return response()->json(['message' => 'Plan item not found.'], 404);
        DB::transaction(function () use ($item, $plan) {
            if ($item->item_type === 'Abandoned' && $item->activity_id) {
                DB::table('abandoned_activities')->where('activity_id', $item->activity_id)->update(['is_used_in_supplementary' => 0, 'updated_at' => now()]);
            }
            if ($item->item_type === 'New' && $item->activity_id) {
                $act = DB::table('activities')->find($item->activity_id);
                if ($act && $act->status === StatusEngine::DRAFT && $act->supplementary_plan_id == $plan->id) {
                    DB::table('activities')->where('id', $act->id)->delete();
                    return;
                }
            }
            DB::table('supplementary_items')->where('id', $item->id)->delete();
        });
        Audit::log('supplementary.remove_item', 'supplementary', "Removed item #{$itemId} from plan {$plan->plan_number}", 'supplementary_plan', $planId);
        return response()->json(['message' => 'Item removed from the supplementary plan.']);
    }

    public function uploadDocument(Request $request, int $id)
    {
        $plan = DB::table('supplementary_plans')->find($id);
        if (!$plan) return response()->json(['message' => 'Supplementary plan not found.'], 404);
        $data = $request->validate([
            'doc_type' => ['required', 'in:template,resolution,recommendation,signed_recommendation,final_approval'],
            'file' => ['required', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:10240'],
        ]);
        $actor = $request->user();
        $col = $data['doc_type'] . '_document_id';
        $role = $actor->role?->name;
        $ok = match ($data['doc_type']) {
            'template', 'resolution' => ($actor->isRole('gp_admin') && $plan->origin_level === 'GP' && $actor->gp_id == $plan->gp_id && in_array($plan->status, ['Draft', 'Returned'], true)) || $actor->isRole('super_admin'),
            'recommendation', 'signed_recommendation' => ($actor->isRole('block_admin') && $plan->status === 'Verified by Sub-Division') || ($actor->isRole('block_admin') && $plan->origin_level === 'Block' && in_array($plan->status, ['Draft', 'Returned'], true)) || $actor->isRole('super_admin'),
            'final_approval' => ($actor->isRole('district_admin') && $plan->status === 'Recommended by Block') || $actor->isRole('super_admin'),
        };
        if (!$ok || !Jurisdiction::canAccessGp($actor, (int) $plan->gp_id)) return response()->json(['message' => 'You cannot upload this document at the current workflow stage.'], 403);
        $labels = ['template' => 'Completed supplementary plan template', 'resolution' => 'Gram Panchayat resolution', 'recommendation' => 'Block recommendation letter', 'signed_recommendation' => 'Signed Block recommendation', 'final_approval' => 'District final approval document'];
        $docId = DocumentService::store($request->file('file'), 'supplementary-' . $data['doc_type'], $actor, $labels[$data['doc_type']] . ' – ' . $plan->plan_number);
        DB::table('supplementary_plans')->where('id', $id)->update([$col => $docId, 'updated_at' => now()]);
        Audit::log('supplementary.upload_document', 'supplementary', "Uploaded {$data['doc_type']} for plan {$plan->plan_number}", 'supplementary_plan', $id);
        return response()->json(['message' => $labels[$data['doc_type']] . ' uploaded.', 'document_id' => $docId]);
    }

    public function templatePdf(Request $request, int $id, bool $download = false)
    {
        $plan = $this->planQuery($request)->where('supplementary_plans.id', $id)->first();
        if (!$plan) return response()->json(['message' => 'Supplementary plan not found or outside your jurisdiction.'], 404);
        $gp = DB::table('gram_panchayats')->join('blocks', 'blocks.id', '=', 'gram_panchayats.block_id')->join('subdivisions', 'subdivisions.id', '=', 'gram_panchayats.subdivision_id')->join('districts', 'districts.id', '=', 'gram_panchayats.district_id')
            ->where('gram_panchayats.id', $plan->gp_id)->select('gram_panchayats.*', 'blocks.name as block_name', 'subdivisions.name as subdivision_name', 'districts.name as district_name')->first();
        $fy = DB::table('financial_years')->find($plan->financial_year_id);
        $items = DB::table('supplementary_items')->leftJoin('activities', 'activities.id', '=', 'supplementary_items.activity_id')->leftJoin('funds', 'funds.id', '=', 'activities.fund_id')->leftJoin('sansads', 'sansads.id', '=', 'activities.sansad_id')
            ->where('supplementary_items.plan_id', $id)->select('supplementary_items.*', 'activities.activity_code', 'activities.name', 'activities.scheme_category', 'activities.estimated_amount', 'funds.name as fund_name', 'sansads.number as sansad_number')->get();
        $abandoned = $items->where('item_type', 'Abandoned')->map(function ($r) { $r->amount = $r->amount ?: $r->estimated_amount; return $r; })->values();
        $newItems = $items->where('item_type', 'New')->values();
        $fundLabel = $items->pluck('fund_name')->filter()->unique()->implode(', ');
        $pdf = PdfService::make('pdf.supplementary_template', [
            'gp' => $gp, 'fy' => $fy, 'plan' => $plan, 'abandoned' => $abandoned, 'newItems' => $newItems, 'fundLabel' => $fundLabel,
            'abandonedTotal' => (float) $abandoned->sum('amount'), 'newTotal' => (float) $newItems->sum('amount'), 'generatedAt' => now(),
        ]);
        return PdfService::download($pdf, 'Supplementary-Plan-' . $plan->plan_number . '.pdf');
    }

    public function submit(Request $request, int $id)
    {
        $plan = DB::table('supplementary_plans')->find($id);
        if (!$plan) return response()->json(['message' => 'Supplementary plan not found.'], 404);
        $actor = $request->user();
        $isBlockOrigin = $plan->origin_level === 'Block';
        $allowed = $isBlockOrigin ? ($actor->isRole('block_admin') && Jurisdiction::canAccessGp($actor, (int) $plan->gp_id)) || $actor->isRole('super_admin') : ($actor->isRole('gp_admin') && $actor->gp_id == $plan->gp_id) || $actor->isRole('super_admin');
        if (!$allowed) return response()->json(['message' => 'Only the originating office can submit this plan.'], 403);
        if (!in_array($plan->status, ['Draft', 'Returned'], true)) return response()->json(['message' => 'Only Draft or Returned plans can be submitted.'], 422);
        if (!DB::table('supplementary_items')->where('plan_id', $id)->exists()) return response()->json(['message' => 'Add at least one abandoned or new activity before submitting.'], 422);
        if ($isBlockOrigin) {
            if (!$plan->recommendation_document_id || !$plan->signed_recommendation_document_id) return response()->json(['message' => 'Upload both the recommendation letter and the signed recommendation before submitting to the District.'], 422);
            $newStatus = 'Recommended by Block'; $level = 'District'; $action = 'Submitted by Block (Sub-Division verification bypassed)';
        } else {
            if (!$plan->template_document_id || !$plan->resolution_document_id) return response()->json(['message' => 'Upload the completed supplementary plan template and the GP resolution before submitting.'], 422);
            $newStatus = 'Submitted to Sub-Division'; $level = 'Sub-Division'; $action = 'Submitted by GP';
        }
        DB::transaction(function () use ($id, $newStatus, $level, $action, $actor) {
            DB::table('supplementary_plans')->where('id', $id)->update(['status' => $newStatus, 'current_level' => $level, 'submitted_by' => $actor->id, 'submitted_at' => now(), 'updated_at' => now()]);
            DB::table('supplementary_approvals')->insert(['plan_id' => $id, 'level' => $actor->isRole('block_admin') ? 'Block' : 'GP', 'action' => $action, 'remarks' => $action, 'document_id' => null, 'acted_by' => $actor->id, 'acted_at' => now()]);
        });
        Audit::log('supplementary.submit', 'supplementary', "Submitted plan {$plan->plan_number} → {$newStatus}", 'supplementary_plan', $id, ['status' => $plan->status], ['status' => $newStatus]);
        return response()->json(['message' => "Plan submitted: {$newStatus}."]);
    }

    public function subDivisionAction(Request $request, int $id)
    {
        $plan = DB::table('supplementary_plans')->find($id);
        if (!$plan) return response()->json(['message' => 'Supplementary plan not found.'], 404);
        $actor = $request->user();
        if (!$actor->isRole('subdivision_admin') && !$actor->isRole('super_admin')) return response()->json(['message' => 'Only Sub-Division authority can verify this plan.'], 403);
        if (!Jurisdiction::canAccessGp($actor, (int) $plan->gp_id)) return response()->json(['message' => 'This plan is outside your jurisdiction.'], 403);
        if ($plan->origin_level === 'Block') return response()->json(['message' => 'Block-originated supplementary plans bypass Sub-Division verification.'], 422);
        if ($plan->status !== 'Submitted to Sub-Division') return response()->json(['message' => 'This plan is not awaiting Sub-Division verification.'], 422);
        $data = $request->validate(['action' => ['required', 'in:verify,return'], 'remarks' => ['nullable', 'string', 'max:2000'], 'document' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:10240']]);
        $docId = $request->hasFile('document') ? DocumentService::store($request->file('document'), 'supplementary-subdivision', $actor, 'Sub-Division verification note – ' . $plan->plan_number) : null;
        $newStatus = $data['action'] === 'verify' ? 'Verified by Sub-Division' : 'Returned';
        DB::transaction(function () use ($id, $newStatus, $data, $docId, $actor) {
            DB::table('supplementary_plans')->where('id', $id)->update(['status' => $newStatus, 'current_level' => $newStatus === 'Returned' ? 'GP' : 'Block', 'updated_at' => now()]);
            DB::table('supplementary_approvals')->insert(['plan_id' => $id, 'level' => 'Sub-Division', 'action' => $data['action'] === 'verify' ? 'Verified & forwarded' : 'Returned', 'remarks' => $data['remarks'] ?? null, 'document_id' => $docId, 'acted_by' => $actor->id, 'acted_at' => now()]);
        });
        Audit::log('supplementary.subdivision_' . $data['action'], 'supplementary', "Sub-Division {$data['action']} plan {$plan->plan_number}", 'supplementary_plan', $id, ['status' => $plan->status], ['status' => $newStatus]);
        return response()->json(['message' => $newStatus === 'Returned' ? 'Plan returned to the Gram Panchayat for correction.' : 'Plan verified and forwarded to the Block for BDO recommendation.']);
    }

    public function blockAction(Request $request, int $id)
    {
        $plan = DB::table('supplementary_plans')->find($id);
        if (!$plan) return response()->json(['message' => 'Supplementary plan not found.'], 404);
        $actor = $request->user();
        if (!$actor->isRole('block_admin') && !$actor->isRole('super_admin')) return response()->json(['message' => 'Only Block authority can recommend this plan.'], 403);
        if (!Jurisdiction::canAccessGp($actor, (int) $plan->gp_id)) return response()->json(['message' => 'This plan is outside your jurisdiction.'], 403);
        if ($plan->status !== 'Verified by Sub-Division') return response()->json(['message' => 'This plan is not awaiting BDO/Block recommendation.'], 422);
        $data = $request->validate(['action' => ['required', 'in:recommend,return'], 'remarks' => ['nullable', 'string', 'max:2000']]);
        if ($data['action'] === 'recommend' && (!$plan->recommendation_document_id || !$plan->signed_recommendation_document_id)) return response()->json(['message' => 'Upload both the recommendation letter and the signed recommendation before forwarding to the District.'], 422);
        $newStatus = $data['action'] === 'recommend' ? 'Recommended by Block' : 'Returned';
        DB::transaction(function () use ($id, $newStatus, $data, $actor) {
            DB::table('supplementary_plans')->where('id', $id)->update(['status' => $newStatus, 'current_level' => $newStatus === 'Returned' ? 'GP' : 'District', 'updated_at' => now()]);
            DB::table('supplementary_approvals')->insert(['plan_id' => $id, 'level' => 'Block', 'action' => $data['action'] === 'recommend' ? 'Recommended by BDO/Block' : 'Returned', 'remarks' => $data['remarks'] ?? null, 'document_id' => $plan->signed_recommendation_document_id, 'acted_by' => $actor->id, 'acted_at' => now()]);
        });
        Audit::log('supplementary.block_' . $data['action'], 'supplementary', "Block {$data['action']} plan {$plan->plan_number}", 'supplementary_plan', $id, ['status' => $plan->status], ['status' => $newStatus]);
        return response()->json(['message' => $newStatus === 'Returned' ? 'Plan returned to the Gram Panchayat.' : 'Plan recommended and forwarded to the District for final approval.']);
    }

    public function districtAction(Request $request, int $id)
    {
        $plan = DB::table('supplementary_plans')->find($id);
        if (!$plan) return response()->json(['message' => 'Supplementary plan not found.'], 404);
        $actor = $request->user();
        if (!$actor->isRole('district_admin') && !$actor->isRole('super_admin')) return response()->json(['message' => 'Only District authority can give final approval.'], 403);
        if (!Jurisdiction::canAccessGp($actor, (int) $plan->gp_id)) return response()->json(['message' => 'This plan is outside your jurisdiction.'], 403);
        if ($plan->status !== 'Recommended by Block') return response()->json(['message' => 'This plan is not awaiting District approval.'], 422);
        $data = $request->validate(['action' => ['required', 'in:approve,return,reject'], 'approval_date' => ['required_if:action,approve', 'nullable', 'date', 'before_or_equal:today'], 'remarks' => ['nullable', 'string', 'max:3000'], 'final_approval_document' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:10240']]);
        if ($data['action'] === 'approve' && !$plan->final_approval_document_id && !$request->hasFile('final_approval_document')) return response()->json(['message' => 'Upload the final approval document or record it before approving.'], 422);
        try {
            DB::transaction(function () use ($plan, $data, $request, $actor) {
                if ($data['action'] === 'approve') {
                    $docId = $plan->final_approval_document_id;
                    if ($request->hasFile('final_approval_document')) $docId = DocumentService::store($request->file('final_approval_document'), 'supplementary-final', $actor, 'District final approval – ' . $plan->plan_number);
                    $this->approveSingle($plan, $data['approval_date'], $data['remarks'] ?? null, $docId, $actor);
                } else {
                    $newStatus = $data['action'] === 'return' ? 'Returned' : 'Rejected';
                    $level = $data['action'] === 'return' ? ($plan->origin_level === 'Block' ? 'Block' : 'GP') : 'Completed';
                    if ($data['action'] === 'reject') {
                        foreach (DB::table('supplementary_items')->where('plan_id', $plan->id)->where('item_type', 'Abandoned')->get() as $it) {
                            DB::table('abandoned_activities')->where('activity_id', $it->activity_id)->update(['is_used_in_supplementary' => 0, 'updated_at' => now()]);
                        }
                    }
                    DB::table('supplementary_plans')->where('id', $plan->id)->update(['status' => $newStatus, 'current_level' => $level, 'approval_remarks' => $data['remarks'] ?? null, 'updated_at' => now()]);
                    DB::table('supplementary_approvals')->insert(['plan_id' => $plan->id, 'level' => 'District', 'action' => ucfirst($data['action']), 'remarks' => $data['remarks'] ?? null, 'acted_by' => $actor->id, 'acted_at' => now()]);
                    Audit::log('supplementary.district_' . $data['action'], 'supplementary', "District {$data['action']} plan {$plan->plan_number}", 'supplementary_plan', $plan->id, ['status' => $plan->status], ['status' => $newStatus]);
                }
            });
        } catch (\RuntimeException $e) { return response()->json(['message' => $e->getMessage()], 422); }
        return response()->json(['message' => match ($data['action']) { 'approve' => 'Final approval granted. New activities are now part of the approved plan.', 'return' => 'Plan returned for correction.', default => 'Plan rejected.' }]);
    }

    public function bulkApprove(Request $request)
    {
        $actor = $request->user();
        if (!$actor->isRole('district_admin', 'super_admin')) return response()->json(['message' => 'Only District authority can give final approval.'], 403);
        $data = $request->validate([
            'plan_ids' => ['required', 'array', 'min:1'], 'plan_ids.*' => ['integer'],
            'approval_date' => ['required', 'date', 'before_or_equal:today'], 'remarks' => ['nullable', 'string', 'max:3000'],
            'final_approval_document' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:10240'],
        ]);
        $q = DB::table('supplementary_plans')->whereIn('id', $data['plan_ids'])->where('status', 'Recommended by Block');
        if (!$actor->isRole('super_admin')) $q->whereIn('gp_id', Jurisdiction::gpSubquery($actor));
        $plans = $q->get();
        if ($plans->count() !== count(array_unique($data['plan_ids']))) return response()->json(['message' => 'Some selected plans are not awaiting District approval or are outside your jurisdiction. Refresh and try again.'], 422);

        $orderDocId = DocumentService::storeContents($this->bulkApprovalPdf($plans, $data, $actor), 'District bulk supplementary approval order dated ' . $data['approval_date'], 'supplementary-bulk-approval', $actor);
        $docId = $request->hasFile('final_approval_document') ? DocumentService::store($request->file('final_approval_document'), 'supplementary-final', $actor, 'District final approval order') : $orderDocId;
        DB::transaction(function () use ($plans, $data, $docId, $actor) {
            foreach ($plans as $p) $this->approveSingle($p, $data['approval_date'], $data['remarks'] ?? 'Bulk approved by District', $docId, $actor, true);
        });
        Audit::log('supplementary.bulk_approve', 'supplementary', 'Bulk approved ' . $plans->count() . ' supplementary plans', 'supplementary_plan', null, null, ['ids' => $plans->pluck('id')->all()]);
        return response()->json(['message' => $plans->count() . ' supplementary plans approved by the District. Bulk approval order generated.', 'approved' => $plans->count(), 'order_document_id' => $orderDocId]);
    }

    private function approveSingle(object $plan, string $date, ?string $remarks, int $docId, $actor, bool $alreadyInTransaction = false): void
    {
        $run = function () use ($plan, $date, $remarks, $docId, $actor) {
            $items = DB::table('supplementary_items')->where('plan_id', $plan->id)->get();
            foreach ($items as $item) {
                if ($item->item_type !== 'New' || !$item->activity_id) continue;
                $act = DB::table('activities')->find($item->activity_id);
                if (!$act) continue;
                DB::table('activity_approvals')->updateOrInsert(['activity_id' => $act->id, 'approval_type' => 'Supplementary'], [
                    'financial_year_id' => $act->financial_year_id, 'approval_date' => $date, 'approval_document_id' => $docId,
                    'remarks' => 'Approved through supplementary plan ' . $plan->plan_number, 'approved_by' => $actor->id, 'created_at' => now(),
                ]);
                if ($act->status === StatusEngine::DRAFT) {
                    StatusEngine::transition($act->id, StatusEngine::PLAN_PENDING, $actor, 'Included in supplementary plan ' . $plan->plan_number, $docId);
                }
                if (DB::table('activities')->where('id', $act->id)->value('status') === StatusEngine::PLAN_PENDING) {
                    StatusEngine::transition($act->id, StatusEngine::PLAN_APPROVED, $actor, $remarks ?: 'Supplementary plan approved by District', $docId);
                }
            }
            DB::table('supplementary_plans')->where('id', $plan->id)->update([
                'status' => 'Approved by District', 'current_level' => 'Completed', 'final_approval_document_id' => $docId,
                'approval_date' => $date, 'approval_remarks' => $remarks, 'updated_at' => now(),
            ]);
            DB::table('supplementary_approvals')->insert(['plan_id' => $plan->id, 'level' => 'District', 'action' => 'Final approval', 'remarks' => $remarks, 'document_id' => $docId, 'acted_by' => $actor->id, 'acted_at' => now()]);
            Audit::log('supplementary.approve', 'supplementary', "District approved supplementary plan {$plan->plan_number}", 'supplementary_plan', $plan->id, ['status' => $plan->status], ['status' => 'Approved by District']);
        };
        $alreadyInTransaction ? $run() : DB::transaction($run);
    }

    private function insertItem(int $planId, array $data, object $gp, $actor): int
    {
        $plan = DB::table('supplementary_plans')->find($planId);
        if ($data['item_type'] === 'Abandoned') {
            if (empty($data['activity_id'])) {
                if (!DB::table('funds')->where('id', $data['fund_id'])->exists()) throw new \RuntimeException('The selected fund was not found.');
                if (!empty($data['sansad_id']) && !DB::table('sansads')->where('id', $data['sansad_id'])->where('gp_id', $gp->id)->exists()) throw new \RuntimeException('Selected Sansad does not belong to this Gram Panchayat.');
                $fy = DB::table('financial_years')->find($plan->financial_year_id);
                $code = $this->nextActivityCode($gp, $fy);
                $reason = trim((string) ($data['remarks'] ?? '')) ?: 'Added in Section A of the supplementary plan as a main plan activity.';
                $actId = DB::table('activities')->insertGetId([
                    'gp_id' => $gp->id, 'financial_year_id' => $plan->financial_year_id, 'fund_id' => $data['fund_id'], 'sansad_id' => $data['sansad_id'] ?? null,
                    'activity_code' => $code, 'name' => $data['name'], 'description' => $data['description'] ?? null, 'plan_type' => 'Annual',
                    'scheme_category' => $data['scheme_category'] ?? null, 'estimated_amount' => $data['amount'], 'location' => $data['location'] ?? null,
                    'status' => StatusEngine::PLAN_APPROVED, 'created_by' => $actor->id, 'created_at' => now(), 'updated_at' => now(),
                ]);
                DB::table('abandoned_activities')->insert(['activity_id' => $actId, 'gp_id' => $gp->id, 'reason' => $reason, 'abandoned_by' => $actor->id, 'abandoned_at' => now(), 'is_used_in_supplementary' => 1, 'created_at' => now(), 'updated_at' => now()]);
                return DB::table('supplementary_items')->insertGetId(['plan_id' => $planId, 'activity_id' => $actId, 'item_type' => 'Abandoned', 'name' => $data['name'], 'fund_id' => $data['fund_id'], 'sansad_id' => $data['sansad_id'] ?? null, 'amount' => $data['amount'], 'remarks' => $reason, 'created_at' => now(), 'updated_at' => now()]);
            }
            $ab = DB::table('abandoned_activities')->join('activities', 'activities.id', '=', 'abandoned_activities.activity_id')
                ->where('abandoned_activities.activity_id', $data['activity_id'])->where('abandoned_activities.gp_id', $gp->id)
                ->where('activities.financial_year_id', $plan->financial_year_id)->select('abandoned_activities.*', 'activities.estimated_amount')->first();
            if (!$ab) throw new \RuntimeException('The selected abandoned activity is not available for this GP and financial year.');
            if ($ab->is_used_in_supplementary) throw new \RuntimeException('This abandoned activity is already included in another supplementary plan.');
            $dup = DB::table('supplementary_items')->where('plan_id', $planId)->where('item_type', 'Abandoned')->where('activity_id', $data['activity_id'])->exists();
            if ($dup) throw new \RuntimeException('This abandoned activity is already in the plan.');
            DB::table('abandoned_activities')->where('activity_id', $data['activity_id'])->update(['is_used_in_supplementary' => 1, 'updated_at' => now()]);
            return DB::table('supplementary_items')->insertGetId(['plan_id' => $planId, 'activity_id' => $data['activity_id'], 'item_type' => 'Abandoned', 'name' => null, 'fund_id' => null, 'sansad_id' => null, 'amount' => $data['amount'] ?? $ab->estimated_amount, 'remarks' => $ab->reason, 'created_at' => now(), 'updated_at' => now()]);
        }
        if (!DB::table('sansads')->where('id', $data['sansad_id'])->where('gp_id', $gp->id)->exists()) throw new \RuntimeException('Selected Sansad does not belong to this Gram Panchayat.');
        $fy = DB::table('financial_years')->find($plan->financial_year_id);
        $code = $this->nextActivityCode($gp, $fy);
        $actId = DB::table('activities')->insertGetId([
            'gp_id' => $gp->id, 'financial_year_id' => $plan->financial_year_id, 'fund_id' => $data['fund_id'], 'sansad_id' => $data['sansad_id'],
            'activity_code' => $code, 'name' => $data['name'], 'description' => $data['description'] ?? null, 'plan_type' => 'Supplementary',
            'scheme_category' => $data['scheme_category'] ?? null, 'estimated_amount' => $data['amount'], 'location' => $data['location'] ?? null,
            'status' => StatusEngine::DRAFT, 'supplementary_plan_id' => $planId, 'created_by' => $actor->id, 'created_at' => now(), 'updated_at' => now(),
        ]);
        return DB::table('supplementary_items')->insertGetId(['plan_id' => $planId, 'activity_id' => $actId, 'item_type' => 'New', 'name' => $data['name'], 'fund_id' => $data['fund_id'], 'sansad_id' => $data['sansad_id'], 'amount' => $data['amount'], 'remarks' => $data['remarks'] ?? null, 'created_at' => now(), 'updated_at' => now()]);
    }

    private function assertEditable(Request $request, object $plan): void
    {
        $actor = $request->user();
        if (!in_array($plan->status, ['Draft', 'Returned'], true)) abort(422, 'This plan is no longer editable because it has been submitted.');
        $ok = $actor->isRole('super_admin')
            || ($plan->origin_level === 'GP' && $actor->isRole('gp_admin') && $actor->gp_id == $plan->gp_id)
            || ($plan->origin_level === 'Block' && $actor->isRole('block_admin') && Jurisdiction::canAccessGp($actor, (int) $plan->gp_id));
        if (!$ok) abort(403, 'Only the originating office can edit this plan.');
    }

    private function nextPlanNumber(object $gp, object $fy): string
    {
        $fyShort = substr(str_replace('-', '', $fy->name), -4);
        $prefix = 'SP-' . $gp->code . '-' . $fyShort . '-';
        $last = DB::table('supplementary_plans')->where('plan_number', 'like', $prefix . '%')->orderByDesc('id')->value('plan_number');
        $seq = $last ? ((int) substr($last, strlen($prefix))) + 1 : 1;
        do { $num = $prefix . str_pad((string) $seq, 3, '0', STR_PAD_LEFT); $exists = DB::table('supplementary_plans')->where('plan_number', $num)->exists(); $seq++; } while ($exists);
        return $num;
    }

    private function nextActivityCode(object $gp, object $fy): string
    {
        $short = str_replace('-', '', $gp->code);
        $fyShort = substr(str_replace('-', '', $fy->name), -4);
        $prefix = "WB-{$short}-{$fyShort}-";
        $last = DB::table('activities')->where('activity_code', 'like', $prefix . '%')->orderByDesc('id')->value('activity_code');
        $seq = $last ? ((int) substr($last, strlen($prefix))) + 1 : 1;
        do { $code = $prefix . str_pad((string) $seq, 3, '0', STR_PAD_LEFT); $exists = DB::table('activities')->where('activity_code', $code)->exists(); $seq++; } while ($exists);
        return $code;
    }

    private function bulkApprovalPdf($plans, array $data, $actor): string
    {
        $rows = $plans->map(fn ($p) => '<tr><td>' . e($p->plan_number) . '</td><td>' . e($p->gp_name ?? DB::table('gram_panchayats')->where('id', $p->gp_id)->value('name')) . '</td><td>' . e($p->origin_level) . '</td><td style="text-align:right">' . number_format((float) DB::table('supplementary_items')->where('plan_id', $p->id)->sum('amount'), 2) . '</td></tr>')->implode('');
        $html = '<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{font-family:"DejaVu Sans",sans-serif;font-size:10px;color:#1f2937}.top{height:5px;background:#14532d;border-bottom:3px solid #c2410c}h1{text-align:center;font-size:15px;color:#14532d;margin:18px 0 4px}.sub{text-align:center;font-size:8.5px;color:#475569;margin-bottom:14px}table{width:100%;border-collapse:collapse}th{background:#14532d;color:#fff;text-align:left;padding:6px;font-size:8.5px}td{border:1px solid #cbd5e1;padding:6px;font-size:9px}.note{margin-top:14px;font-size:8.5px;line-height:1.6;color:#475569}.sign{margin-top:38px;text-align:right}.line{display:inline-block;border-top:1px solid #334155;padding-top:4px;width:230px;text-align:center;font-size:9px}</style></head><body><div class="top"></div><h1>GOVERNMENT OF WEST BENGAL</h1><div style="text-align:center;font-weight:bold">Panchayats and Rural Development Department</div><h1 style="font-size:13px;margin-top:14px">DISTRICT BULK APPROVAL ORDER – SUPPLEMENTARY PLANS</h1><div class="sub">Approval date: ' . e($data['approval_date']) . ' &nbsp;|&nbsp; Generated on ' . now()->format('d-m-Y H:i') . ' IST &nbsp;|&nbsp; Approved by: ' . e($actor->name) . '</div><table><thead><tr><th>Plan No.</th><th>Gram Panchayat</th><th>Origin</th><th style="text-align:right">Total Amount (₹)</th></tr></thead><tbody>' . $rows . '</tbody></table><div class="note"><strong>Remarks:</strong> ' . e($data['remarks'] ?? 'Approved in bulk by the District authority.') . '<br><br>All new activities covered by the above supplementary plans are hereby approved and included in the approved plan. Abandoned activities listed in the plans stand confirmed. This order is valid with the digital record in GP-SMMS. <strong>TEST DATA – NOT A GOVERNMENT RECORD.</strong></div><div class="sign"><span class="line">District Approval Authority</span></div></body></html>';
        return PdfService::make('pdf.raw', ['html' => $html])->output();
    }
}
