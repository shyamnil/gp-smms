<?php

namespace App\Http\Controllers\Api;

use App\Services\Audit;
use App\Services\DocumentService;
use App\Services\Jurisdiction;
use App\Services\StatusEngine;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class FinanceController extends Controller
{
    private function syncTx(int $gpId, int $fyId, int $fundId, string $type): void
    {
        DB::table('financial_transactions')->where(['gp_id' => $gpId, 'financial_year_id' => $fyId, 'fund_id' => $fundId, 'type' => $type])->delete();
        $table = $type === 'Receipt' ? 'fund_receipts' : 'fund_allocations';
        $dateCol = $type === 'Receipt' ? 'received_date' : 'allocation_date';
        $rows = DB::table($table)->where(['gp_id' => $gpId, 'financial_year_id' => $fyId, 'fund_id' => $fundId])->get();
        foreach ($rows as $r) {
            DB::table('financial_transactions')->insert([
                'gp_id' => $gpId, 'financial_year_id' => $fyId, 'fund_id' => $fundId, 'activity_id' => null, 'type' => $type,
                'amount' => $r->amount, 'transaction_date' => $r->$dateCol, 'reference_number' => $r->reference_number, 'remarks' => $r->remarks ?? null, 'created_by' => $r->created_by, 'created_at' => now(),
            ]);
        }
    }

    /* ---------------- A. Fund details ---------------- */

    public function funds(Request $request)
    {
        $funds = DB::table('funds')->orderBy('name')->get();
        foreach ($funds as $f) {
            $q = DB::table('fund_receipts')->where('fund_id', $f->id);
            $a = DB::table('fund_allocations')->where('fund_id', $f->id);
            $e = DB::table('financial_transactions')->where('fund_id', $f->id)->where('type', 'Expenditure');
            if ($request->filled('financial_year_id')) { $q->where('financial_year_id', $request->financial_year_id); $a->where('financial_year_id', $request->financial_year_id); $e->where('financial_year_id', $request->financial_year_id); }
            if (!in_array($request->user()->role?->name, ['super_admin', 'state_admin'], true)) { $ids = Jurisdiction::gpIds($request->user()) ?: [0]; $q->whereIn('gp_id', $ids); $a->whereIn('gp_id', $ids); $e->whereIn('gp_id', $ids); }
            $f->receipts = (float) $q->sum('amount'); $f->allocations = (float) $a->sum('amount'); $f->expenditure = (float) $e->sum('amount');
        }
        return response()->json(['data' => $funds]);
    }

    public function storeFund(Request $request)
    {
        if (!$request->user()->isRole('state_admin', 'super_admin')) return response()->json(['message' => 'Only State Admin can add or manage funds.'], 403);
        $data = $request->validate(['name' => ['required', 'string', 'max:150'], 'code' => ['required', 'string', 'max:30', 'unique:funds,code'], 'fund_type' => ['required', 'string', 'max:60'], 'source' => ['nullable', 'string', 'max:150'], 'description' => ['nullable', 'string', 'max:1000']]);
        $id = DB::table('funds')->insertGetId(array_merge($data, ['is_active' => true, 'created_at' => now(), 'updated_at' => now()]));
        Audit::log('fund.create', 'funds', "Created fund {$data['name']}", 'fund', $id, null, $data);
        return response()->json(['message' => 'Fund added.', 'id' => $id], 201);
    }

    public function updateFund(Request $request, int $id)
    {
        if (!$request->user()->isRole('state_admin', 'super_admin')) return response()->json(['message' => 'Only State Admin can add or manage funds.'], 403);
        $fund = DB::table('funds')->find($id);
        if (!$fund) return response()->json(['message' => 'Fund not found.'], 404);
        $data = $request->validate(['name' => ['required', 'string', 'max:150'], 'code' => ['required', 'string', 'max:30', 'unique:funds,code,' . $id], 'fund_type' => ['required', 'string', 'max:60'], 'source' => ['nullable', 'string', 'max:150'], 'description' => ['nullable', 'string', 'max:1000'], 'is_active' => ['nullable', 'boolean']]);
        DB::table('funds')->where('id', $id)->update(array_merge($data, ['is_active' => $request->boolean('is_active', $fund->is_active), 'updated_at' => now()]));
        Audit::log('fund.update', 'funds', "Updated fund {$data['name']}", 'fund', $id, (array) $fund, $data);
        return response()->json(['message' => 'Fund updated.']);
    }

    /* ---------------- Receipts & allocations ---------------- */

    public function receipts(Request $request)
    {
        $q = DB::table('fund_receipts')->join('funds', 'funds.id', '=', 'fund_receipts.fund_id')->join('financial_years', 'financial_years.id', '=', 'fund_receipts.financial_year_id')->join('gram_panchayats', 'gram_panchayats.id', '=', 'fund_receipts.gp_id')
            ->select('fund_receipts.*', 'funds.name as fund_name', 'financial_years.name as fy_name', 'gram_panchayats.name as gp_name');
        Jurisdiction::scopeGp($q, $request->user(), 'fund_receipts.gp_id');
        if ($request->filled('financial_year_id')) $q->where('fund_receipts.financial_year_id', $request->financial_year_id);
        if ($request->filled('fund_id')) $q->where('fund_receipts.fund_id', $request->fund_id);
        if ($request->filled('gp_id')) $q->where('fund_receipts.gp_id', $request->gp_id);
        $rows = $q->orderByDesc('fund_receipts.received_date')->get();
        return response()->json(['data' => $rows, 'total' => (float) $rows->sum('amount')]);
    }

    public function storeReceipt(Request $request)
    {
        $actor = $request->user();
        if (!$actor->isRole('gp_admin', 'super_admin')) return response()->json(['message' => 'Only GP Admin can record fund receipts.'], 403);
        if ($actor->isRole('gp_admin')) $request->merge(['gp_id' => $actor->gp_id]);
        $data = $request->validate(['gp_id' => ['required', 'integer', 'exists:gram_panchayats,id'], 'financial_year_id' => ['required', 'integer', 'exists:financial_years,id'], 'fund_id' => ['required', 'integer', 'exists:funds,id'], 'amount' => ['required', 'numeric', 'min:1'], 'received_date' => ['required', 'date', 'before_or_equal:today'], 'reference_number' => ['required', 'string', 'max:80'], 'source' => ['nullable', 'string', 'max:150'], 'remarks' => ['nullable', 'string', 'max:1000']]);
        if (!Jurisdiction::canAccessGp($actor, (int) $data['gp_id'])) return response()->json(['message' => 'This Gram Panchayat is outside your jurisdiction.'], 403);
        $id = DB::transaction(function () use ($data, $actor) {
            $id = DB::table('fund_receipts')->insertGetId(array_merge($data, ['created_by' => $actor->id, 'created_at' => now(), 'updated_at' => now()]));
            $this->syncTx((int) $data['gp_id'], (int) $data['financial_year_id'], (int) $data['fund_id'], 'Receipt');
            return $id;
        });
        Audit::log('fund_receipt.create', 'funds', "Recorded fund receipt ₹{$data['amount']} ({$data['reference_number']})", 'fund_receipt', $id, null, $data);
        return response()->json(['message' => 'Fund receipt recorded.', 'id' => $id], 201);
    }

    public function destroyReceipt(Request $request, int $id)
    {
        $actor = $request->user();
        $r = DB::table('fund_receipts')->find($id);
        if (!$r) return response()->json(['message' => 'Receipt not found.'], 404);
        if (!$actor->isRole('gp_admin', 'super_admin') || !Jurisdiction::canAccessGp($actor, (int) $r->gp_id)) return response()->json(['message' => 'You cannot delete this receipt.'], 403);
        DB::transaction(function () use ($r) { DB::table('fund_receipts')->where('id', $r->id)->delete(); $this->syncTx((int) $r->gp_id, (int) $r->financial_year_id, (int) $r->fund_id, 'Receipt'); });
        Audit::log('fund_receipt.delete', 'funds', "Deleted fund receipt {$r->reference_number}", 'fund_receipt', $id, (array) $r);
        return response()->json(['message' => 'Fund receipt deleted.']);
    }

    public function allocations(Request $request)
    {
        $q = DB::table('fund_allocations')->join('funds', 'funds.id', '=', 'fund_allocations.fund_id')->join('financial_years', 'financial_years.id', '=', 'fund_allocations.financial_year_id')->join('gram_panchayats', 'gram_panchayats.id', '=', 'fund_allocations.gp_id')
            ->select('fund_allocations.*', 'funds.name as fund_name', 'financial_years.name as fy_name', 'gram_panchayats.name as gp_name');
        Jurisdiction::scopeGp($q, $request->user(), 'fund_allocations.gp_id');
        if ($request->filled('financial_year_id')) $q->where('fund_allocations.financial_year_id', $request->financial_year_id);
        if ($request->filled('fund_id')) $q->where('fund_allocations.fund_id', $request->fund_id);
        $rows = $q->orderByDesc('fund_allocations.allocation_date')->get();
        return response()->json(['data' => $rows, 'total' => (float) $rows->sum('amount')]);
    }

    public function storeAllocation(Request $request)
    {
        $actor = $request->user();
        if (!$actor->isRole('gp_admin', 'block_admin', 'subdivision_admin', 'district_admin', 'state_admin', 'super_admin')) return response()->json(['message' => 'You cannot record fund allocations.'], 403);
        if ($actor->isRole('gp_admin')) $request->merge(['gp_id' => $actor->gp_id]);
        $data = $request->validate(['gp_id' => ['required', 'integer', 'exists:gram_panchayats,id'], 'financial_year_id' => ['required', 'integer', 'exists:financial_years,id'], 'fund_id' => ['required', 'integer', 'exists:funds,id'], 'amount' => ['required', 'numeric', 'min:1'], 'allocation_date' => ['required', 'date', 'before_or_equal:today'], 'reference_number' => ['required', 'string', 'max:80'], 'remarks' => ['nullable', 'string', 'max:1000']]);
        if (!Jurisdiction::canAccessGp($actor, (int) $data['gp_id'])) return response()->json(['message' => 'This Gram Panchayat is outside your jurisdiction.'], 403);
        $id = DB::transaction(function () use ($data, $actor) {
            $id = DB::table('fund_allocations')->insertGetId(array_merge($data, ['created_by' => $actor->id, 'created_at' => now(), 'updated_at' => now()]));
            $this->syncTx((int) $data['gp_id'], (int) $data['financial_year_id'], (int) $data['fund_id'], 'Allocation');
            return $id;
        });
        Audit::log('fund_allocation.create', 'funds', "Recorded fund allocation ₹{$data['amount']}", 'fund_allocation', $id, null, $data);
        return response()->json(['message' => 'Fund allocation recorded.', 'id' => $id], 201);
    }

    public function destroyAllocation(Request $request, int $id)
    {
        $actor = $request->user();
        $r = DB::table('fund_allocations')->find($id);
        if (!$r) return response()->json(['message' => 'Allocation not found.'], 404);
        if (!in_array($actor->role?->name, ['gp_admin', 'super_admin'], true) || !Jurisdiction::canAccessGp($actor, (int) $r->gp_id)) return response()->json(['message' => 'You cannot delete this allocation.'], 403);
        DB::transaction(function () use ($r) { DB::table('fund_allocations')->where('id', $r->id)->delete(); $this->syncTx((int) $r->gp_id, (int) $r->financial_year_id, (int) $r->fund_id, 'Allocation'); });
        Audit::log('fund_allocation.delete', 'funds', "Deleted allocation {$r->reference_number}", 'fund_allocation', $id, (array) $r);
        return response()->json(['message' => 'Fund allocation deleted.']);
    }

    /* ---------------- B. Financial stage ---------------- */

    public function financeIndex(Request $request)
    {
        $actor = $request->user();
        if ($actor->isRole('inspection_user')) return response()->json(['message' => 'Inspection users cannot access financial records.'], 403);
        $q = DB::table('activities')->join('funds', 'funds.id', '=', 'activities.fund_id')->join('gram_panchayats', 'gram_panchayats.id', '=', 'activities.gp_id')->join('financial_years', 'financial_years.id', '=', 'activities.financial_year_id')->join('blocks', 'blocks.id', '=', 'gram_panchayats.block_id')
            ->leftJoin('final_bills', 'final_bills.activity_id', '=', 'activities.id')->leftJoin('documents', 'documents.id', '=', 'final_bills.document_id')->leftJoin('payments', 'payments.final_bill_id', '=', 'final_bills.id')
            ->whereIn('activities.status', [StatusEngine::INSPECTION_COMPLETED, StatusEngine::FINAL_BILL_SUBMITTED, StatusEngine::PAYMENT_PROCESSED])
            ->select('activities.id', 'activities.activity_code', 'activities.name', 'activities.gp_id', 'activities.estimated_amount', 'activities.status', 'activities.financial_year_id', 'activities.fund_id', 'funds.name as fund_name', 'gram_panchayats.name as gp_name', 'blocks.name as block_name', 'blocks.id as block_id', 'financial_years.name as fy_name',
                'final_bills.id as final_bill_id', 'final_bills.bill_number', 'final_bills.amount as bill_amount', 'final_bills.status as bill_status', 'final_bills.submitted_at', 'final_bills.verified_at', 'final_bills.remarks as bill_remarks', 'documents.original_name as bill_document', 'final_bills.document_id as bill_document_id',
                'payments.id as payment_id', 'payments.amount as paid_amount', 'payments.payment_date', 'payments.reference_number as payment_reference', 'payments.status as payment_status');
        Jurisdiction::scopeGp($q, $actor, 'activities.gp_id');
        if ($request->filled('financial_year_id')) $q->where('activities.financial_year_id', $request->financial_year_id);
        if ($request->filled('gp_id')) $q->where('activities.gp_id', $request->gp_id);
        if ($request->filled('fund_id')) $q->where('activities.fund_id', $request->fund_id);
        if ($request->filled('q')) $q->where(fn ($w) => $w->where('activities.activity_code', 'like', '%' . $request->q . '%')->orWhere('activities.name', 'like', '%' . $request->q . '%'));
        if ($request->filled('stage')) {
            if ($request->stage === 'bill_pending') $q->whereIn('activities.status', [StatusEngine::INSPECTION_COMPLETED, StatusEngine::FINAL_BILL_SUBMITTED])->whereNull('payments.id');
            if ($request->stage === 'payment_pending') $q->where('activities.status', StatusEngine::FINAL_BILL_SUBMITTED)->whereNull('payments.id');
            if ($request->stage === 'paid') $q->whereNotNull('payments.id');
        }
        return response()->json(['data' => $q->orderByDesc('activities.id')->limit(500)->get()]);
    }

    public function submitFinalBill(Request $request, int $activityId)
    {
        $actor = $request->user();
        $act = DB::table('activities')->find($activityId);
        if (!$act) return response()->json(['message' => 'Activity not found.'], 404);
        if (!$actor->isRole('gp_admin', 'super_admin') || !Jurisdiction::canAccessGp($actor, (int) $act->gp_id)) return response()->json(['message' => 'Only the GP Admin of this Gram Panchayat can submit the final bill.'], 403);
        if (!in_array($act->status, [StatusEngine::INSPECTION_COMPLETED, StatusEngine::FINAL_BILL_SUBMITTED], true)) return response()->json(['message' => 'Final bill can be submitted only after the required inspection is completed and approved.'], 422);
        $data = $request->validate(['bill_number' => ['required', 'string', 'max:60'], 'amount' => ['required', 'numeric', 'min:1', 'max:999999999999'], 'remarks' => ['nullable', 'string', 'max:2000'], 'final_bill_document' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:10240']]);
        $existing = DB::table('final_bills')->where('activity_id', $activityId)->first();
        $docId = $existing->document_id ?? null;
        if ($request->hasFile('final_bill_document')) $docId = DocumentService::store($request->file('final_bill_document'), 'final-bills', $actor, 'Final bill ' . $data['bill_number'] . ' – ' . $act->activity_code);
        if (!$docId) return response()->json(['message' => 'Upload the final bill PDF.'], 422);
        DB::transaction(function () use ($act, $activityId, $existing, $data, $docId, $actor) {
            $row = ['bill_number' => $data['bill_number'], 'amount' => $data['amount'], 'document_id' => $docId, 'status' => 'Submitted', 'remarks' => $data['remarks'] ?? null, 'updated_at' => now()];
            if ($existing) DB::table('final_bills')->where('id', $existing->id)->update($row);
            else DB::table('final_bills')->insert(array_merge($row, ['activity_id' => $activityId, 'gp_id' => $act->gp_id, 'financial_year_id' => $act->financial_year_id, 'submitted_by' => $actor->id, 'submitted_at' => now(), 'created_at' => now()]));
            if ($act->status === StatusEngine::INSPECTION_COMPLETED) StatusEngine::transition($activityId, StatusEngine::FINAL_BILL_SUBMITTED, $actor, 'Final bill ' . $data['bill_number'] . ' submitted for ₹' . $data['amount'], $docId);
        });
        Audit::log('final_bill.submit', 'finance', "Submitted final bill {$data['bill_number']} for {$act->activity_code}", 'activity', $activityId, null, $data);
        return response()->json(['message' => 'Final bill submitted. It is now pending payment processing.']);
    }

    public function processPayment(Request $request, int $activityId)
    {
        $actor = $request->user();
        if (!$actor->isRole('block_admin', 'subdivision_admin', 'district_admin', 'state_admin', 'super_admin')) return response()->json(['message' => 'Payment is processed by Block or higher finance authority, not by the GP.'], 403);
        $act = DB::table('activities')->where('id', $activityId)->first();
        if (!$act) return response()->json(['message' => 'Activity not found.'], 404);
        if (!Jurisdiction::canAccessGp($actor, (int) $act->gp_id)) return response()->json(['message' => 'This activity is outside your jurisdiction.'], 403);
        if ($act->status !== StatusEngine::FINAL_BILL_SUBMITTED) return response()->json(['message' => 'Payment can be processed only after the final bill is submitted (status: ' . $act->status . ').'], 422);
        $bill = DB::table('final_bills')->where('activity_id', $activityId)->first();
        if (!$bill) return response()->json(['message' => 'Final bill not found.'], 422);
        $data = $request->validate(['payment_date' => ['required', 'date', 'before_or_equal:today'], 'reference_number' => ['required', 'string', 'max:80', 'unique:payments,reference_number'], 'amount' => ['required', 'numeric', 'min:1'], 'remarks' => ['nullable', 'string', 'max:1000']]);
        if (abs((float) $data['amount'] - (float) $bill->amount) > 0.01) return response()->json(['message' => 'Payment amount must equal the final bill amount (₹' . number_format((float) $bill->amount, 2) . '). Partial payments are not supported in this release.'], 422);
        $paymentId = DB::transaction(function () use ($act, $bill, $data, $actor, $activityId) {
            $pid = DB::table('payments')->insertGetId(['activity_id' => $activityId, 'final_bill_id' => $bill->id, 'gp_id' => $act->gp_id, 'financial_year_id' => $act->financial_year_id, 'amount' => $data['amount'], 'payment_date' => $data['payment_date'], 'reference_number' => $data['reference_number'], 'status' => 'Processed', 'processed_by' => $actor->id, 'remarks' => $data['remarks'] ?? null, 'created_at' => now(), 'updated_at' => now()]);
            DB::table('final_bills')->where('id', $bill->id)->update(['status' => 'Verified', 'verified_by' => $actor->id, 'verified_at' => now(), 'updated_at' => now()]);
            DB::table('financial_transactions')->insert(['gp_id' => $act->gp_id, 'financial_year_id' => $act->financial_year_id, 'fund_id' => $act->fund_id, 'activity_id' => $activityId, 'type' => 'Expenditure', 'amount' => $data['amount'], 'transaction_date' => $data['payment_date'], 'reference_number' => $data['reference_number'], 'remarks' => 'Payment against final bill ' . $bill->bill_number, 'created_by' => $actor->id, 'created_at' => now()]);
            StatusEngine::transition($activityId, StatusEngine::PAYMENT_PROCESSED, $actor, 'Payment ₹' . $data['amount'] . ' processed (Ref: ' . $data['reference_number'] . ')', $bill->document_id);
            return $pid;
        });
        Audit::log('payment.process', 'finance', "Processed payment for {$act->activity_code}: ₹{$data['amount']} (Ref {$data['reference_number']})", 'payment', $paymentId, null, $data);
        return response()->json(['message' => 'Payment processed. Activity moved to Payment Processed.', 'id' => $paymentId]);
    }

    public function history(Request $request)
    {
        $actor = $request->user();
        $gpIds = Jurisdiction::gpIds($actor) ?: [0];
        $fyId = $request->financial_year_id;
        $transactions = DB::table('financial_transactions')->join('funds', 'funds.id', '=', 'financial_transactions.fund_id')->join('financial_years', 'financial_years.id', '=', 'financial_transactions.financial_year_id')->leftJoin('activities', 'activities.id', '=', 'financial_transactions.activity_id')->leftJoin('gram_panchayats', 'gram_panchayats.id', '=', 'financial_transactions.gp_id')
            ->whereIn('financial_transactions.gp_id', $gpIds)->when($request->filled('gp_id'), fn ($q) => $q->where('financial_transactions.gp_id', $request->gp_id))->when($fyId, fn ($q) => $q->where('financial_transactions.financial_year_id', $fyId))->when($request->filled('fund_id'), fn ($q) => $q->where('financial_transactions.fund_id', $request->fund_id))
            ->select('financial_transactions.*', 'funds.name as fund_name', 'financial_years.name as fy_name', 'activities.activity_code', 'activities.name as activity_name', 'gram_panchayats.name as gp_name')->orderByDesc('transaction_date')->orderByDesc('id')->limit(1000)->get();
        $sum = fn (string $type) => (float) $transactions->where('type', $type)->sum('amount');
        $byFund = $transactions->groupBy('fund_name')->map(fn ($g, $name) => ['fund' => $name, 'receipts' => (float) $g->where('type', 'Receipt')->sum('amount'), 'allocations' => (float) $g->where('type', 'Allocation')->sum('amount'), 'expenditure' => (float) $g->where('type', 'Expenditure')->sum('amount')])->values()->each(function ($r) { $r['balance'] = $r['receipts'] + $r['allocations'] - $r['expenditure']; });
        $byActivity = DB::table('payments')->join('activities', 'activities.id', '=', 'payments.activity_id')->join('final_bills', 'final_bills.id', '=', 'payments.final_bill_id')->whereIn('payments.gp_id', $gpIds)->when($fyId, fn ($q) => $q->where('payments.financial_year_id', $fyId))->select('activities.id', 'activities.activity_code', 'activities.name', 'final_bills.bill_number', 'final_bills.amount as bill_amount', 'payments.amount', 'payments.payment_date', 'payments.reference_number')->orderByDesc('payments.payment_date')->get();
        return response()->json(['transactions' => $transactions->take(300), 'by_fund' => $byFund, 'by_activity' => $byActivity, 'summary' => ['receipts' => $sum('Receipt'), 'allocations' => $sum('Allocation'), 'expenditure' => $sum('Expenditure'), 'balance' => $sum('Receipt') + $sum('Allocation') - $sum('Expenditure')]]);
    }
}
