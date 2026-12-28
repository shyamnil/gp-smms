<?php

namespace App\Http\Controllers\Api;

use App\Services\Jurisdiction;
use App\Services\StatusEngine;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class DashboardController extends Controller
{
    public function index(Request $request)
    {
        $user = $request->user();
        $gpIds = Jurisdiction::gpIds($user) ?: [0];
        $fyId = $request->filled('financial_year_id') ? (int) $request->financial_year_id : null;
        $postApproved = [StatusEngine::PLAN_APPROVED, StatusEngine::TECHNICAL_APPROVED, StatusEngine::ADMIN_PENDING, StatusEngine::WORK_ONGOING, StatusEngine::WORK_COMPLETED, StatusEngine::INSPECTION_PENDING, StatusEngine::INSPECTION_COMPLETED, StatusEngine::FINAL_BILL_SUBMITTED, StatusEngine::PAYMENT_PROCESSED];
        $completedStatuses = [StatusEngine::WORK_COMPLETED, StatusEngine::INSPECTION_PENDING, StatusEngine::INSPECTION_COMPLETED, StatusEngine::FINAL_BILL_SUBMITTED, StatusEngine::PAYMENT_PROCESSED];

        $activities = DB::table('activities')->whereIn('gp_id', $gpIds)->when($fyId, fn ($q) => $q->where('financial_year_id', $fyId));
        $approved = (clone $activities)->whereIn('status', $postApproved)->count();
        $ongoing = (clone $activities)->where('status', StatusEngine::WORK_ONGOING)->count();
        $completed = (clone $activities)->whereIn('status', $completedStatuses)->count();
        $techPending = (clone $activities)->where('status', StatusEngine::PLAN_APPROVED)->count();
        $adminPending = (clone $activities)->whereIn('status', [StatusEngine::TECHNICAL_APPROVED, StatusEngine::ADMIN_PENDING])->count();
        $planPending = (clone $activities)->where('status', StatusEngine::PLAN_PENDING)->count();
        $geoPending = (clone $activities)->where('status', StatusEngine::WORK_ONGOING)->whereExists(fn ($w) => $w->select(DB::raw(1))->from('work_orders')->whereColumn('work_orders.activity_id', 'activities.id')->where('work_orders.status', 'Issued'))->count();

        $receipts = (float) DB::table('fund_receipts')->whereIn('gp_id', $gpIds)->when($fyId, fn ($q) => $q->where('financial_year_id', $fyId))->sum('amount');
        $allocations = (float) DB::table('fund_allocations')->whereIn('gp_id', $gpIds)->when($fyId, fn ($q) => $q->where('financial_year_id', $fyId))->sum('amount');
        $expenditure = (float) DB::table('financial_transactions')->whereIn('gp_id', $gpIds)->where('type', 'Expenditure')->when($fyId, fn ($q) => $q->where('financial_year_id', $fyId))->sum('amount');
        $inspectionPending = DB::table('inspection_requests')->whereIn('gp_id', $gpIds)->whereIn('status', ['Pending Assignment', 'Pending', 'Accepted', 'In Progress', 'Completed', 'Returned'])->count();
        $paymentPending = DB::table('final_bills')->whereIn('gp_id', $gpIds)->when($fyId, fn ($q) => $q->where('financial_year_id', $fyId))->whereNotExists(fn ($w) => $w->select(DB::raw(1))->from('payments')->whereColumn('payments.final_bill_id', 'final_bills.id'))->count();

        $kpis = [
            'total_approved_activities' => $approved, 'total_ongoing_activities' => $ongoing, 'total_completed_activities' => $completed,
            'fund_received' => $receipts, 'total_allocations' => $allocations, 'total_expenditure' => $expenditure, 'remaining_balance' => $receipts + $allocations - $expenditure,
            'geo_tagging_pending' => $geoPending, 'inspection_pending' => $inspectionPending, 'technical_approval_pending' => $techPending,
            'administrative_approval_pending' => $adminPending, 'payment_pending' => $paymentPending, 'plan_pending' => $planPending,
        ];

        // 1. Financial-year-wise receipts and expenditure
        $fyRows = DB::table('financial_years')->orderBy('starts_on')->get();
        $fyExpenditure = $fyRows->map(function ($fy) use ($gpIds) {
            return [
                'name' => $fy->name,
                'receipts' => (float) DB::table('fund_receipts')->whereIn('gp_id', $gpIds)->where('financial_year_id', $fy->id)->sum('amount'),
                'expenditure' => (float) DB::table('financial_transactions')->whereIn('gp_id', $gpIds)->where('financial_year_id', $fy->id)->where('type', 'Expenditure')->sum('amount'),
            ];
        })->values();

        // 2. Fund received versus expenditure
        $funds = DB::table('funds')->orderBy('name')->get();
        $fundVsExpenditure = $funds->map(fn ($f) => [
            'name' => $f->name,
            'received' => (float) DB::table('fund_receipts')->whereIn('gp_id', $gpIds)->where('fund_id', $f->id)->when($fyId, fn ($q) => $q->where('financial_year_id', $fyId))->sum('amount'),
            'allocation' => (float) DB::table('fund_allocations')->whereIn('gp_id', $gpIds)->where('fund_id', $f->id)->when($fyId, fn ($q) => $q->where('financial_year_id', $fyId))->sum('amount'),
            'expenditure' => (float) DB::table('financial_transactions')->whereIn('gp_id', $gpIds)->where('fund_id', $f->id)->where('type', 'Expenditure')->when($fyId, fn ($q) => $q->where('financial_year_id', $fyId))->sum('amount'),
        ])->values();

        // 3. Activity progress status
        $activityProgress = DB::table('activities')->whereIn('gp_id', $gpIds)->when($fyId, fn ($q) => $q->where('financial_year_id', $fyId))
            ->selectRaw('status as name, COUNT(*) as value')->groupBy('status')->orderBy('value', 'desc')->get();

        // 4. Scheme-wise completion
        $schemeRows = DB::table('activities')->whereIn('gp_id', $gpIds)->whereIn('status', $postApproved)->when($fyId, fn ($q) => $q->where('financial_year_id', $fyId))
            ->selectRaw("COALESCE(scheme_category,'Other') as name, COUNT(*) as total, SUM(CASE WHEN status IN ('Work Completed','Inspection Pending','Inspection Completed','Final Bill Submitted','Payment Processed') THEN 1 ELSE 0 END) as completed, SUM(estimated_amount) as value")->groupBy('scheme_category')->orderByDesc('total')->get()
            ->map(function ($r) { $r->completed = (int) $r->completed; $r->total = (int) $r->total; $r->value = (float) $r->value; return $r; });

        // 5. GP-wise performance
        $gps = DB::table('gram_panchayats')->whereIn('id', $gpIds)->orderBy('name')->get();
        $gpPerformance = $gps->map(function ($gp) use ($fyId) {
            $base = fn () => DB::table('activities')->where('gp_id', $gp->id)->when($fyId, fn ($q) => $q->where('financial_year_id', $fyId));
            return [
                'name' => $gp->name, 'approved' => $base()->whereIn('status', [StatusEngine::PLAN_APPROVED, StatusEngine::TECHNICAL_APPROVED, StatusEngine::ADMIN_PENDING, StatusEngine::WORK_ONGOING, StatusEngine::WORK_COMPLETED, StatusEngine::INSPECTION_PENDING, StatusEngine::INSPECTION_COMPLETED, StatusEngine::FINAL_BILL_SUBMITTED, StatusEngine::PAYMENT_PROCESSED])->count(),
                'completed' => $base()->whereIn('status', [StatusEngine::WORK_COMPLETED, StatusEngine::INSPECTION_PENDING, StatusEngine::INSPECTION_COMPLETED, StatusEngine::FINAL_BILL_SUBMITTED, StatusEngine::PAYMENT_PROCESSED])->count(),
                'expenditure' => (float) DB::table('financial_transactions')->where('gp_id', $gp->id)->where('type', 'Expenditure')->when($fyId, fn ($q) => $q->where('financial_year_id', $fyId))->sum('amount'),
            ];
        })->values();

        // 6. Block-wise performance
        $blocks = DB::table('blocks')->whereIn('id', DB::table('gram_panchayats')->whereIn('id', $gpIds)->pluck('block_id'))->orderBy('name')->get();
        $blockPerformance = $blocks->map(function ($block) use ($fyId) {
            $ids = DB::table('gram_panchayats')->where('block_id', $block->id)->pluck('id')->all() ?: [0];
            $base = fn () => DB::table('activities')->whereIn('gp_id', $ids)->when($fyId, fn ($q) => $q->where('financial_year_id', $fyId));
            return [
                'name' => $block->name, 'approved' => $base()->whereIn('status', [StatusEngine::PLAN_APPROVED, StatusEngine::TECHNICAL_APPROVED, StatusEngine::ADMIN_PENDING, StatusEngine::WORK_ONGOING, StatusEngine::WORK_COMPLETED, StatusEngine::INSPECTION_PENDING, StatusEngine::INSPECTION_COMPLETED, StatusEngine::FINAL_BILL_SUBMITTED, StatusEngine::PAYMENT_PROCESSED])->count(),
                'completed' => $base()->whereIn('status', [StatusEngine::WORK_COMPLETED, StatusEngine::INSPECTION_PENDING, StatusEngine::INSPECTION_COMPLETED, StatusEngine::FINAL_BILL_SUBMITTED, StatusEngine::PAYMENT_PROCESSED])->count(),
                'expenditure' => (float) DB::table('financial_transactions')->whereIn('gp_id', $ids)->where('type', 'Expenditure')->when($fyId, fn ($q) => $q->where('financial_year_id', $fyId))->sum('amount'),
            ];
        })->values();

        // 7. Inspection status
        $inspectionStatus = DB::table('inspection_requests')->whereIn('gp_id', $gpIds)->selectRaw('status as name, COUNT(*) as value')->groupBy('status')->get();

        // 8. Geo-tagging completion
        $woActivities = DB::table('activities')->whereIn('gp_id', $gpIds)->when($fyId, fn ($q) => $q->where('financial_year_id', $fyId))->whereExists(fn ($w) => $w->select(DB::raw(1))->from('work_orders')->whereColumn('work_orders.activity_id', 'activities.id')->where('work_orders.status', 'Issued'))->where('activities.is_abandoned', 0)->pluck('id')->all() ?: [0];
        $progressRows = DB::table('physical_progress')->whereIn('activity_id', $woActivities)->where('is_verified', 1)->where('status', '!=', 'Rejected')->select('activity_id', 'stage')->get();
        $geotagging = [
            'stages' => collect(['Before', 'Ongoing', 'Completed'])->map(fn ($s) => ['name' => $s, 'value' => $progressRows->where('stage', $s)->pluck('activity_id')->unique()->count()])->values(),
            'fully_completed' => $progressRows->where('stage', 'Completed')->pluck('activity_id')->unique()->count(),
            'pending' => max(0, count($woActivities) - $progressRows->where('stage', 'Completed')->pluck('activity_id')->unique()->count()),
            'total' => count($woActivities),
        ];

        // Supplementary plan monitoring
        $supplementaryStatus = DB::table('supplementary_plans')->whereIn('gp_id', $gpIds)->selectRaw('status as name, COUNT(*) as value')->groupBy('status')->get();

        return response()->json([
            'scope' => ['gp_count' => count(array_filter($gpIds)), 'role' => $user->role?->name, 'financial_year_id' => $fyId, 'label' => $user->isRole('super_admin', 'state_admin') ? 'West Bengal' : ($user->isRole('district_admin') ? 'District jurisdiction' : ($user->isRole('subdivision_admin') ? 'Sub-Division jurisdiction' : ($user->isRole('block_admin') ? 'Block jurisdiction' : 'Gram Panchayat jurisdiction')))],
            'kpis' => $kpis,
            'charts' => ['fy_expenditure' => $fyExpenditure, 'fund_vs_expenditure' => $fundVsExpenditure, 'activity_progress' => $activityProgress, 'scheme_completion' => $schemeRows, 'gp_performance' => $gpPerformance, 'block_performance' => $blockPerformance, 'inspection_status' => $inspectionStatus, 'geotagging' => $geotagging, 'supplementary_status' => $supplementaryStatus],
            'recent_activities' => DB::table('activities')->join('gram_panchayats', 'gram_panchayats.id', '=', 'activities.gp_id')->join('financial_years', 'financial_years.id', '=', 'activities.financial_year_id')->whereIn('activities.gp_id', $gpIds)->select('activities.id', 'activities.activity_code', 'activities.name', 'activities.status', 'activities.estimated_amount', 'activities.updated_at', 'gram_panchayats.name as gp_name', 'financial_years.name as fy_name')->orderByDesc('activities.updated_at')->limit(8)->get(),
        ]);
    }
}
