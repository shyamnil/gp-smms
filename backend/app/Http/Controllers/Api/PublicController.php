<?php

namespace App\Http\Controllers\Api;

use App\Services\PdfService;
use App\Services\StatusEngine;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PublicController extends Controller
{
    private const POST_APPROVED = [StatusEngine::PLAN_APPROVED, StatusEngine::TECHNICAL_APPROVED, StatusEngine::ADMIN_PENDING, StatusEngine::WORK_ONGOING, StatusEngine::WORK_COMPLETED, StatusEngine::INSPECTION_PENDING, StatusEngine::INSPECTION_COMPLETED, StatusEngine::FINAL_BILL_SUBMITTED, StatusEngine::PAYMENT_PROCESSED];
    private const COMPLETED = [StatusEngine::WORK_COMPLETED, StatusEngine::INSPECTION_PENDING, StatusEngine::INSPECTION_COMPLETED, StatusEngine::FINAL_BILL_SUBMITTED, StatusEngine::PAYMENT_PROCESSED];
    private const REPORT_TYPES = ['action_plan', 'annual_plan', 'supplementary_plan', 'activity_progress', 'fund_receipt', 'financial_statement', 'expenditure', 'work_order', 'sansad_wise', 'inspection', 'public_reports'];

    /** Publicly displayed constitutional/administrative leadership. Source verified on 24 December 2026. */
    private function leaders(): array
    {
        return [
            'chief_minister' => [
                'name' => 'Shri Suvendu Adhikari', 'title' => 'Hon\'ble Chief Minister, West Bengal',
                'photo' => '/images/leaders/suvendu-adhikari.jpg', 'photo_credit' => 'Prime Minister\'s Office, Government of India (GODL-India) via Wikimedia Commons',
                'profile_url' => 'https://cmo.wb.gov.in/', 'in_office_since' => '9 May 2026',
            ],
            'panchayat_minister' => [
                'name' => 'Shri Dilip Ghosh', 'title' => 'Hon\'ble Minister-in-Charge, Panchayats and Rural Development',
                'photo' => '/images/leaders/dilip-ghosh.png', 'photo_credit' => 'KTV Kalimpong (CC BY 3.0) via Wikimedia Commons',
                'profile_url' => 'https://wb.gov.in/departments-details.aspx?id=D171018172611445&page=Panchayats-and-Rural-Development', 'in_office_since' => '9 May 2026',
            ],
            'minister_of_state' => [
                'name' => 'Shri Santanu Pramanik', 'title' => 'Minister of State, Panchayats and Rural Development', 'photo' => null,
            ],
            'department' => ['name' => 'Panchayats and Rural Development Department', 'government' => 'Government of West Bengal', 'website' => 'https://prd.wb.gov.in/'],
            'source_note' => 'Names, portfolios and in-office dates checked against the Government of West Bengal portal and the Chief Minister\'s Office on 24 December 2026. Portrait images are public-domain or Creative Commons licensed images from Wikimedia Commons and are used for illustration; replace them with the official press kit before production.',
            'verified_on' => '2026-12-24',
        ];
    }

    public function home()
    {
        $gpIds = DB::table('gram_panchayats')->pluck('id')->all() ?: [0];
        $approved = DB::table('activities')->whereIn('gp_id', $gpIds)->whereIn('status', self::POST_APPROVED)->where('is_abandoned', 0);
        $stats = [
            'gram_panchayats' => DB::table('gram_panchayats')->count(),
            'blocks' => DB::table('blocks')->count(),
            'districts' => DB::table('districts')->count(),
            'sansads' => DB::table('sansads')->count(),
            'approved_activities' => (clone $approved)->count(),
            'completed_activities' => DB::table('activities')->whereIn('gp_id', $gpIds)->whereIn('status', self::COMPLETED)->where('is_abandoned', 0)->count(),
            'approved_value' => (float) (clone $approved)->sum('estimated_amount'),
            'funds_received' => (float) DB::table('fund_receipts')->sum('amount'),
            'expenditure' => (float) DB::table('financial_transactions')->where('type', 'Expenditure')->sum('amount'),
            'published_photographs' => (int) DB::table('progress_images')->join('physical_progress', 'physical_progress.id', '=', 'progress_images.physical_progress_id')->where('physical_progress.is_verified', 1)->where('physical_progress.is_public', 1)->where('physical_progress.status', '!=', 'Rejected')->count(),
        ];
        $schemes = DB::table('activities')->whereIn('status', self::POST_APPROVED)->where('is_abandoned', 0)
            ->selectRaw("COALESCE(scheme_category,'Other') as name, COUNT(*) as activities, SUM(estimated_amount) as value")->groupBy('scheme_category')->orderByDesc('activities')->limit(8)->get();
        $recent = DB::table('activities')->join('gram_panchayats', 'gram_panchayats.id', '=', 'activities.gp_id')->join('blocks', 'blocks.id', '=', 'gram_panchayats.block_id')->join('financial_years', 'financial_years.id', '=', 'activities.financial_year_id')
            ->whereIn('activities.status', self::POST_APPROVED)->where('activities.is_abandoned', 0)
            ->select('activities.id', 'activities.activity_code', 'activities.name', 'activities.scheme_category', 'activities.estimated_amount', 'activities.status', 'activities.location', 'gram_panchayats.id as gp_id', 'gram_panchayats.name as gp_name', 'blocks.name as block_name', 'financial_years.name as fy_name')
            ->orderByDesc('activities.updated_at')->limit(6)->get();
        $notices = DB::table('report_publications')->where('is_published', 1)->orderByDesc('published_at')->limit(5)->get(['verification_id', 'title', 'report_type', 'published_at']);
        return response()->json(['leaders' => $this->leaders(), 'stats' => $stats, 'schemes' => $schemes, 'recent_works' => $recent, 'notices' => $notices, 'is_test_data' => true]);
    }

    public function meta()
    {
        return response()->json([
            'states' => DB::table('states')->orderBy('name')->get(),
            'districts' => DB::table('districts')->orderBy('name')->get(),
            'subdivisions' => DB::table('subdivisions')->orderBy('name')->get(),
            'blocks' => DB::table('blocks')->orderBy('name')->get(),
            'gram_panchayats' => DB::table('gram_panchayats')->orderBy('name')->get(),
            'financial_years' => DB::table('financial_years')->orderByDesc('name')->get(),
            'report_types' => collect(PdfService::REPORT_TITLES)->map(fn ($title, $key) => ['key' => $key, 'title' => $title])->values(),
            'leaders' => $this->leaders(),
        ]);
    }

    /** GP public profile + summary. */
    public function gpSummary(int $gpId, ?int $fyId = null)
    {
        $gp = $this->gp($gpId);
        if (!$gp) return response()->json(['message' => 'Gram Panchayat not found.'], 404);
        $profile = DB::table('gp_profiles')->where('gp_id', $gpId)->first(['contact_person', 'mobile', 'email', 'office_contact']);
        $base = fn () => DB::table('activities')->where('gp_id', $gpId)->when($fyId, fn ($q) => $q->where('financial_year_id', $fyId));
        return response()->json([
            'gp' => $gp, 'profile' => $profile,
            'stats' => [
                'population' => (int) $gp->population,
                'sansads' => DB::table('sansads')->where('gp_id', $gpId)->count(),
                'approved_activities' => $base()->whereIn('status', self::POST_APPROVED)->where('is_abandoned', 0)->count(),
                'ongoing_activities' => $base()->where('status', StatusEngine::WORK_ONGOING)->count(),
                'completed_activities' => $base()->whereIn('status', self::COMPLETED)->where('is_abandoned', 0)->count(),
                'approved_value' => (float) $base()->whereIn('status', self::POST_APPROVED)->where('is_abandoned', 0)->sum('estimated_amount'),
                'funds_received' => (float) DB::table('fund_receipts')->where('gp_id', $gpId)->when($fyId, fn ($q) => $q->where('financial_year_id', $fyId))->sum('amount'),
                'expenditure' => (float) DB::table('financial_transactions')->where('gp_id', $gpId)->where('type', 'Expenditure')->when($fyId, fn ($q) => $q->where('financial_year_id', $fyId))->sum('amount'),
            ],
            'financial_years' => DB::table('financial_years')->orderByDesc('name')->get(),
        ]);
    }

    public function contact(int $gpId)
    {
        $gp = $this->gp($gpId);
        if (!$gp) return response()->json(['message' => 'Gram Panchayat not found.'], 404);
        // Only official GP contact fields are exposed. Alternate mobile, staff and member numbers stay private.
        $profile = DB::table('gp_profiles')->where('gp_id', $gpId)->first(['contact_person', 'mobile', 'email', 'office_contact']);
        return response()->json(['gp' => $gp, 'profile' => $profile, 'office_hours' => 'Monday to Friday, 10:30 AM to 5:00 PM (except government holidays)']);
    }

    public function actionPlan(Request $request, int $gpId)
    {
        $fyId = $request->filled('financial_year_id') ? (int) $request->financial_year_id : null;
        $rows = $this->publicActivities($gpId, $fyId, self::POST_APPROVED, ['Annual', 'Supplementary']);
        if ($request->filled('sansad_id')) $rows = $rows->where('sansad_id', (int) $request->sansad_id)->values();
        return response()->json(['gp' => $this->gp($gpId), 'financial_year' => $fyId ? DB::table('financial_years')->find($fyId) : null, 'data' => $rows, 'total' => (float) $rows->sum('estimated_amount')]);
    }

    public function approvedActivities(Request $request, int $gpId)
    {
        $fyId = $request->filled('financial_year_id') ? (int) $request->financial_year_id : null;
        $rows = $this->publicActivities($gpId, $fyId, self::POST_APPROVED, ['Annual']);
        if ($request->filled('sansad_id')) $rows = $rows->where('sansad_id', (int) $request->sansad_id)->values();
        return response()->json(['gp' => $this->gp($gpId), 'data' => $rows, 'total' => (float) $rows->sum('estimated_amount')]);
    }

    private function publicActivities(int $gpId, ?int $fyId, array $statuses, array $planTypes)
    {
        return DB::table('activities')->join('funds', 'funds.id', '=', 'activities.fund_id')->join('financial_years', 'financial_years.id', '=', 'activities.financial_year_id')->leftJoin('sansads', 'sansads.id', '=', 'activities.sansad_id')->leftJoin('activity_approvals', 'activity_approvals.activity_id', '=', 'activities.id')
            ->where('activities.gp_id', $gpId)->whereIn('activities.status', $statuses)->whereIn('activities.plan_type', $planTypes)->where('activities.is_abandoned', 0)->when($fyId, fn ($q) => $q->where('activities.financial_year_id', $fyId))
            ->select('activities.id', 'activities.activity_code', 'activities.name', 'activities.description', 'activities.plan_type', 'activities.scheme_category', 'activities.estimated_amount', 'activities.status', 'activities.location', 'activities.sansad_id', 'activities.financial_year_id', 'funds.name as fund_name', 'financial_years.name as fy_name', 'sansads.number as sansad_number', 'sansads.name as sansad_name', 'activity_approvals.approval_date', 'activity_approvals.approval_type')
            ->orderBy('activities.activity_code')->get();
    }

    public function progress(Request $request, int $gpId)
    {
        $fyId = $request->filled('financial_year_id') ? (int) $request->financial_year_id : null;
        $activities = DB::table('activities')->join('work_orders', 'work_orders.activity_id', '=', 'activities.id')->join('funds', 'funds.id', '=', 'activities.fund_id')->join('financial_years', 'financial_years.id', '=', 'activities.financial_year_id')
            ->where('activities.gp_id', $gpId)->where('work_orders.status', 'Issued')->whereIn('activities.status', [StatusEngine::WORK_ONGOING, ...self::COMPLETED])->when($fyId, fn ($q) => $q->where('activities.financial_year_id', $fyId))
            ->select('activities.id', 'activities.activity_code', 'activities.name', 'activities.status', 'activities.location', 'activities.estimated_amount', 'activities.scheme_category', 'funds.name as fund_name', 'financial_years.name as fy_name', 'work_orders.work_order_number', 'work_orders.work_order_date')
            ->orderByDesc('activities.id')->limit(200)->get();
        $ids = $activities->pluck('id')->all() ?: [0];
        // Only backend-verified AND published photographs are shown publicly.
        $progress = DB::table('physical_progress')->whereIn('activity_id', $ids)->where('is_verified', 1)->where('is_public', 1)->where('status', '!=', 'Rejected')->orderBy('captured_at')->get();
        $images = DB::table('progress_images')->whereIn('physical_progress_id', $progress->pluck('id')->all() ?: [0])->get()->groupBy('physical_progress_id');
        foreach ($progress as $p) $p->images = $images->get($p->id, collect())->map(fn ($img) => ['id' => $img->id, 'url' => '/' . $img->file_path, 'captured_at' => $img->captured_at])->values();
        $byAct = $progress->groupBy('activity_id');
        foreach ($activities as $a) $a->progress = $byAct->get($a->id, collect())->values();
        return response()->json(['gp' => $this->gp($gpId), 'data' => $activities]);
    }

    public function funds(Request $request, int $gpId)
    {
        $fyId = $request->filled('financial_year_id') ? (int) $request->financial_year_id : null;
        $budgets = DB::table('budgets')->join('funds', 'funds.id', '=', 'budgets.fund_id')->join('financial_years', 'financial_years.id', '=', 'budgets.financial_year_id')->where('budgets.gp_id', $gpId)->when($fyId, fn ($q) => $q->where('budgets.financial_year_id', $fyId))
            ->select('budgets.id', 'budgets.amount', 'budgets.sanction_number', 'budgets.sanction_date', 'budgets.remarks', 'funds.name as fund_name', 'funds.code as fund_code', 'financial_years.name as fy_name')->orderByDesc('budgets.sanction_date')->get();
        $summary = DB::table('funds')->orderBy('name')->get()->map(function ($f) use ($gpId, $fyId) {
            return [
                'fund' => $f->name, 'code' => $f->code, 'type' => $f->fund_type,
                'budget' => (float) DB::table('budgets')->where('gp_id', $gpId)->where('fund_id', $f->id)->when($fyId, fn ($q) => $q->where('financial_year_id', $fyId))->sum('amount'),
                'receipts' => (float) DB::table('fund_receipts')->where('gp_id', $gpId)->where('fund_id', $f->id)->when($fyId, fn ($q) => $q->where('financial_year_id', $fyId))->sum('amount'),
                'allocations' => (float) DB::table('fund_allocations')->where('gp_id', $gpId)->where('fund_id', $f->id)->when($fyId, fn ($q) => $q->where('financial_year_id', $fyId))->sum('amount'),
                'expenditure' => (float) DB::table('financial_transactions')->where('gp_id', $gpId)->where('fund_id', $f->id)->where('type', 'Expenditure')->when($fyId, fn ($q) => $q->where('financial_year_id', $fyId))->sum('amount'),
            ];
        })->filter(fn ($r) => $r['budget'] > 0 || $r['receipts'] > 0 || $r['allocations'] > 0 || $r['expenditure'] > 0)->values();
        return response()->json(['gp' => $this->gp($gpId), 'budgets' => $budgets, 'funds' => $summary]);
    }

    public function sansads(int $gpId)
    {
        $gp = $this->gp($gpId);
        if (!$gp) return response()->json(['message' => 'Gram Panchayat not found.'], 404);
        $sansads = DB::table('sansads')->where('gp_id', $gpId)->orderBy('number')->get();
        foreach ($sansads as $s) {
            // Member mobile numbers are personal data and are never exposed publicly.
            $s->members = DB::table('sansad_members')->where('sansad_id', $s->id)->select('id', 'name', 'designation', 'ward_no')->orderBy('id')->get();
        }
        return response()->json(['gp' => $gp, 'data' => $sansads]);
    }

    public function financial(Request $request, int $gpId)
    {
        $fyId = $request->filled('financial_year_id') ? (int) $request->financial_year_id : null;
        $byFund = DB::table('funds')->orderBy('name')->get()->map(function ($f) use ($gpId, $fyId) {
            $r = (float) DB::table('financial_transactions')->where('gp_id', $gpId)->where('fund_id', $f->id)->where('type', 'Receipt')->when($fyId, fn ($q) => $q->where('financial_year_id', $fyId))->sum('amount');
            $a = (float) DB::table('financial_transactions')->where('gp_id', $gpId)->where('fund_id', $f->id)->where('type', 'Allocation')->when($fyId, fn ($q) => $q->where('financial_year_id', $fyId))->sum('amount');
            $e = (float) DB::table('financial_transactions')->where('gp_id', $gpId)->where('fund_id', $f->id)->where('type', 'Expenditure')->when($fyId, fn ($q) => $q->where('financial_year_id', $fyId))->sum('amount');
            return ['fund' => $f->name, 'receipts' => $r, 'allocations' => $a, 'expenditure' => $e, 'balance' => $r + $a - $e];
        })->filter(fn ($r) => $r['receipts'] > 0 || $r['allocations'] > 0 || $r['expenditure'] > 0)->values();
        $payments = DB::table('payments')->join('activities', 'activities.id', '=', 'payments.activity_id')->join('final_bills', 'final_bills.id', '=', 'payments.final_bill_id')->join('funds', 'funds.id', '=', 'activities.fund_id')->where('payments.gp_id', $gpId)->when($fyId, fn ($q) => $q->where('payments.financial_year_id', $fyId))
            ->select('payments.id', 'payments.amount', 'payments.payment_date', 'payments.reference_number', 'payments.status', 'activities.activity_code', 'activities.name as activity_name', 'final_bills.bill_number', 'final_bills.amount as bill_amount', 'funds.name as fund_name')->orderByDesc('payments.payment_date')->get();
        return response()->json([
            'gp' => $this->gp($gpId), 'by_fund' => $byFund, 'payments' => $payments,
            'summary' => ['receipts' => (float) $byFund->sum('receipts'), 'allocations' => (float) $byFund->sum('allocations'), 'expenditure' => (float) $byFund->sum('expenditure'), 'balance' => (float) $byFund->sum('balance'), 'payments' => (float) $payments->sum('amount')],
        ]);
    }

    public function workOrders(Request $request, int $gpId)
    {
        $fyId = $request->filled('financial_year_id') ? (int) $request->financial_year_id : null;
        $rows = DB::table('work_orders')->join('activities', 'activities.id', '=', 'work_orders.activity_id')->join('financial_years', 'financial_years.id', '=', 'work_orders.financial_year_id')->join('funds', 'funds.id', '=', 'activities.fund_id')->where('work_orders.gp_id', $gpId)->where('work_orders.status', 'Issued')->when($fyId, fn ($q) => $q->where('work_orders.financial_year_id', $fyId))
            ->select('work_orders.id', 'work_orders.work_order_number', 'work_orders.work_order_date', 'work_orders.amount', 'activities.activity_code', 'activities.name as activity_name', 'activities.status as activity_status', 'financial_years.name as fy_name', 'funds.name as fund_name')->orderByDesc('work_orders.work_order_date')->get();
        return response()->json(['gp' => $this->gp($gpId), 'data' => $rows, 'total' => (float) $rows->sum('amount')]);
    }

    public function inspections(Request $request, int $gpId)
    {
        $fyId = $request->filled('financial_year_id') ? (int) $request->financial_year_id : null;
        // Only completed and approved inspections are public.
        $rows = DB::table('inspection_requests')->join('activities', 'activities.id', '=', 'inspection_requests.activity_id')->join('inspections', 'inspections.inspection_request_id', '=', 'inspection_requests.id')->where('inspection_requests.gp_id', $gpId)->where('inspection_requests.status', 'Approved')->where('inspections.status', 'Approved')->when($fyId, fn ($q) => $q->where('activities.financial_year_id', $fyId))
            ->select('inspection_requests.request_number', 'inspection_requests.inspection_type', 'inspection_requests.status', 'activities.activity_code', 'activities.name as activity_name', 'inspections.inspection_date', 'inspections.result', 'inspections.observations', 'inspections.recommendation', 'inspections.remarks', 'inspections.reviewed_at')->orderByDesc('inspections.inspection_date')->get();
        return response()->json(['gp' => $this->gp($gpId), 'data' => $rows]);
    }

    public function supplementary(Request $request, int $gpId)
    {
        $fyId = $request->filled('financial_year_id') ? (int) $request->financial_year_id : null;
        $plans = DB::table('supplementary_plans')->join('financial_years', 'financial_years.id', '=', 'supplementary_plans.financial_year_id')->where('supplementary_plans.gp_id', $gpId)->where('supplementary_plans.status', 'Approved by District')->when($fyId, fn ($q) => $q->where('supplementary_plans.financial_year_id', $fyId))
            ->select('supplementary_plans.*', 'financial_years.name as fy_name')->orderByDesc('supplementary_plans.approval_date')->get();
        foreach ($plans as $p) {
            $p->items = DB::table('supplementary_items')->leftJoin('activities', 'activities.id', '=', 'supplementary_items.activity_id')->leftJoin('funds', 'funds.id', '=', 'activities.fund_id')->where('supplementary_items.plan_id', $p->id)
                ->select('supplementary_items.item_type', 'supplementary_items.amount', 'supplementary_items.remarks', 'activities.activity_code', 'activities.name', 'activities.scheme_category', 'activities.location', 'funds.name as fund_name')->orderBy('supplementary_items.id')->get();
            $p->total = (float) $p->items->sum('amount');
        }
        return response()->json(['gp' => $this->gp($gpId), 'data' => $plans]);
    }

    public function reports(Request $request, int $gpId)
    {
        $q = DB::table('report_publications')->join('financial_years', 'financial_years.id', '=', 'report_publications.financial_year_id')->where('report_publications.gp_id', $gpId)->where('report_publications.is_published', 1)
            ->select('report_publications.id', 'report_publications.report_type', 'report_publications.title', 'report_publications.verification_id', 'report_publications.published_at', 'financial_years.name as fy_name')->orderByDesc('report_publications.id')->limit(100);
        if ($request->filled('report_type')) $q->where('report_publications.report_type', $request->report_type);
        if ($request->filled('financial_year_id')) $q->where('report_publications.financial_year_id', $request->financial_year_id);
        return response()->json(['gp' => $this->gp($gpId), 'data' => $q->get(), 'available_reports' => collect(PdfService::REPORT_TITLES)->map(fn ($title, $key) => ['key' => $key, 'title' => $title])->values()]);
    }

    public function reportDownload(Request $request, int $gpId, string $type)
    {
        if (!in_array($type, self::REPORT_TYPES, true)) return response()->json(['message' => 'Unknown report type.'], 404);
        $gp = $this->gp($gpId);
        if (!$gp) return response()->json(['message' => 'Gram Panchayat not found.'], 404);
        $fy = null;
        if ($request->filled('financial_year_id')) { $fy = DB::table('financial_years')->find((int) $request->financial_year_id); if (!$fy) return response()->json(['message' => 'Financial year not found.'], 404); }
        return PdfService::reportResponse($type, $gp, $fy, null, true);
    }

    public function verify(string $verificationId)
    {
        $row = DB::table('report_publications')->join('gram_panchayats', 'gram_panchayats.id', '=', 'report_publications.gp_id')->leftJoin('financial_years', 'financial_years.id', '=', 'report_publications.financial_year_id')
            ->where('report_publications.verification_id', $verificationId)->select('report_publications.verification_id', 'report_publications.report_type', 'report_publications.title', 'report_publications.is_published', 'report_publications.published_at', 'gram_panchayats.name as gp_name', 'gram_panchayats.code as gp_code', 'financial_years.name as fy_name')->first();
        if (!$row) return response()->json(['valid' => false, 'message' => 'No report was issued with this verification ID.'], 404);
        return response()->json(['valid' => (bool) $row->is_published, 'report' => $row, 'verified_at' => now()->toIso8601String()]);
    }

    private function gp(int $gpId): ?object
    {
        return DB::table('gram_panchayats')->join('blocks', 'blocks.id', '=', 'gram_panchayats.block_id')->join('subdivisions', 'subdivisions.id', '=', 'gram_panchayats.subdivision_id')->join('districts', 'districts.id', '=', 'gram_panchayats.district_id')
            ->where('gram_panchayats.id', $gpId)->select('gram_panchayats.*', 'blocks.name as block_name', 'blocks.id as block_id', 'subdivisions.name as subdivision_name', 'subdivisions.id as subdivision_id', 'districts.name as district_name', 'districts.id as district_id')->first();
    }
}
