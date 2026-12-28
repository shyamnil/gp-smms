<?php

namespace App\Http\Controllers\Api;

use App\Services\Audit;
use App\Services\DocumentService;
use App\Services\Jurisdiction;
use App\Services\PdfService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class BudgetController extends Controller
{
    public function index(Request $request)
    {
        $q = DB::table('budgets')
            ->join('financial_years', 'financial_years.id', '=', 'budgets.financial_year_id')
            ->join('funds', 'funds.id', '=', 'budgets.fund_id')
            ->join('gram_panchayats', 'gram_panchayats.id', '=', 'budgets.gp_id')
            ->leftJoin('documents', 'documents.id', '=', 'budgets.sanction_document_id')
            ->select('budgets.*', 'financial_years.name as fy_name', 'funds.name as fund_name', 'funds.code as fund_code', 'gram_panchayats.name as gp_name', 'documents.original_name as document_name');
        Jurisdiction::scopeGp($q, $request->user(), 'budgets.gp_id');
        if ($request->filled('financial_year_id')) $q->where('budgets.financial_year_id', $request->financial_year_id);
        if ($request->filled('fund_id')) $q->where('budgets.fund_id', $request->fund_id);
        if ($request->filled('gp_id')) $q->where('budgets.gp_id', $request->gp_id);
        if ($request->filled('q')) $q->where(fn ($w) => $w->where('budgets.sanction_number', 'like', '%' . $request->q . '%')->orWhere('funds.name', 'like', '%' . $request->q . '%'));
        $rows = $q->orderByDesc('budgets.sanction_date')->orderByDesc('budgets.id')->get();
        $byFund = $rows->groupBy('fund_name')->map(fn ($g) => ['fund' => $g->first()->fund_name, 'amount' => (float) $g->sum('amount')])->values();
        return response()->json(['data' => $rows, 'total' => (float) $rows->sum('amount'), 'by_fund' => $byFund]);
    }

    public function store(Request $request)
    {
        $actor = $request->user();
        if (!$actor->isRole('gp_admin', 'super_admin')) return response()->json(['message' => 'Only GP Admin can add budget entries.'], 403);
        $gpId = $actor->isRole('gp_admin') ? $actor->gp_id : $request->input('gp_id');
        if (!Jurisdiction::canAccessGp($actor, $gpId ? (int) $gpId : null)) return response()->json(['message' => 'Select a Gram Panchayat in your jurisdiction.'], 422);
        $request->merge(['gp_id' => $gpId]);
        $data = $request->validate([
            'gp_id' => ['required', 'integer', 'exists:gram_panchayats,id'],
            'financial_year_id' => ['required', 'integer', 'exists:financial_years,id'],
            'fund_id' => ['required', 'integer', 'exists:funds,id'],
            'amount' => ['required', 'numeric', 'min:1', 'max:999999999999'],
            'sanction_number' => ['required', 'string', 'max:80'],
            'sanction_date' => ['required', 'date', 'before_or_equal:today'],
            'remarks' => ['nullable', 'string', 'max:2000'],
            'sanction_document' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:10240'],
        ]);
        $docId = null;
        if ($request->hasFile('sanction_document')) {
            $docId = DocumentService::store($request->file('sanction_document'), 'budget-sanctions', $actor, 'Budget sanction ' . $data['sanction_number']);
        }
        $exists = DB::table('budgets')->where('gp_id', $gpId)->where('financial_year_id', $data['financial_year_id'])->where('fund_id', $data['fund_id'])->where('sanction_number', $data['sanction_number'])->exists();
        if ($exists) return response()->json(['message' => 'A budget with this sanction number already exists for this fund and year.', 'errors' => ['sanction_number' => ['Duplicate sanction number.']]], 422);
        $id = DB::table('budgets')->insertGetId([
            'gp_id' => $gpId, 'financial_year_id' => $data['financial_year_id'], 'fund_id' => $data['fund_id'],
            'amount' => $data['amount'], 'sanction_number' => $data['sanction_number'], 'sanction_date' => $data['sanction_date'],
            'sanction_document_id' => $docId, 'remarks' => $data['remarks'] ?? null, 'created_by' => $actor->id, 'created_at' => now(), 'updated_at' => now(),
        ]);
        Audit::log('budget.create', 'budgets', "Added budget {$data['sanction_number']} of ₹{$data['amount']}", 'budget', $id, null, $data);
        return response()->json(['message' => 'Budget entry saved.', 'id' => $id], 201);
    }

    public function update(Request $request, int $id)
    {
        $actor = $request->user();
        $budget = DB::table('budgets')->find($id);
        if (!$budget) return response()->json(['message' => 'Budget entry not found.'], 404);
        if (!$actor->isRole('gp_admin', 'super_admin') || !Jurisdiction::canAccessGp($actor, (int) $budget->gp_id)) return response()->json(['message' => 'You cannot edit this budget entry.'], 403);
        $data = $request->validate([
            'financial_year_id' => ['required', 'integer', 'exists:financial_years,id'],
            'fund_id' => ['required', 'integer', 'exists:funds,id'],
            'amount' => ['required', 'numeric', 'min:1', 'max:999999999999'],
            'sanction_number' => ['required', 'string', 'max:80'],
            'sanction_date' => ['required', 'date', 'before_or_equal:today'],
            'remarks' => ['nullable', 'string', 'max:2000'],
            'sanction_document' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:10240'],
        ]);
        $docId = $budget->sanction_document_id;
        if ($request->hasFile('sanction_document')) $docId = DocumentService::store($request->file('sanction_document'), 'budget-sanctions', $actor, 'Budget sanction ' . $data['sanction_number']);
        $exists = DB::table('budgets')->where('gp_id', $budget->gp_id)->where('financial_year_id', $data['financial_year_id'])->where('fund_id', $data['fund_id'])->where('sanction_number', $data['sanction_number'])->where('id', '!=', $id)->exists();
        if ($exists) return response()->json(['message' => 'Duplicate sanction number for this fund and year.', 'errors' => ['sanction_number' => ['Duplicate sanction number.']]], 422);
        DB::table('budgets')->where('id', $id)->update([
            'financial_year_id' => $data['financial_year_id'], 'fund_id' => $data['fund_id'], 'amount' => $data['amount'],
            'sanction_number' => $data['sanction_number'], 'sanction_date' => $data['sanction_date'],
            'sanction_document_id' => $docId, 'remarks' => $data['remarks'] ?? null, 'updated_at' => now(),
        ]);
        Audit::log('budget.update', 'budgets', "Updated budget {$data['sanction_number']}", 'budget', $id, (array) $budget, $data);
        return response()->json(['message' => 'Budget entry updated.']);
    }

    public function destroy(Request $request, int $id)
    {
        $actor = $request->user();
        $budget = DB::table('budgets')->find($id);
        if (!$budget) return response()->json(['message' => 'Budget entry not found.'], 404);
        if (!$actor->isRole('gp_admin', 'super_admin') || !Jurisdiction::canAccessGp($actor, (int) $budget->gp_id)) return response()->json(['message' => 'You cannot delete this budget entry.'], 403);
        DB::table('budgets')->where('id', $id)->delete();
        Audit::log('budget.delete', 'budgets', "Deleted budget {$budget->sanction_number}", 'budget', $id, (array) $budget);
        return response()->json(['message' => 'Budget entry deleted.']);
    }

    public function form36(Request $request, int $gpId, int $fyId)
    {
        if (!Jurisdiction::canAccessGp($request->user(), $gpId)) return response()->json(['message' => 'This Gram Panchayat is outside your jurisdiction.'], 403);
        $gp = $this->gp($gpId);
        $fy = DB::table('financial_years')->find($fyId);
        if (!$gp || !$fy) return response()->json(['message' => 'Gram Panchayat or financial year not found.'], 404);
        $budgets = DB::table('budgets')->join('funds', 'funds.id', '=', 'budgets.fund_id')->leftJoin('documents', 'documents.id', '=', 'budgets.sanction_document_id')
            ->where('budgets.gp_id', $gpId)->where('budgets.financial_year_id', $fyId)
            ->select('budgets.*', 'funds.name as fund_name', 'documents.original_name as document_name')->orderBy('funds.name')->orderBy('budgets.sanction_date')->get();
        $pdf = PdfService::make('pdf.form36', [
            'gp' => $gp, 'fy' => $fy, 'budgets' => $budgets, 'total' => (float) $budgets->sum('amount'), 'generatedAt' => now(),
        ]);
        Audit::log('budget.form36', 'budgets', "Generated Form 36 for {$gp->name} ({$fy->name})", 'gp', $gpId);
        return PdfService::download($pdf, 'Form-36-' . $gp->code . '-' . $fy->name . '.pdf');
    }

    private function gp(int $gpId): ?object
    {
        return DB::table('gram_panchayats')->join('blocks', 'blocks.id', '=', 'gram_panchayats.block_id')
            ->join('subdivisions', 'subdivisions.id', '=', 'gram_panchayats.subdivision_id')
            ->join('districts', 'districts.id', '=', 'gram_panchayats.district_id')
            ->where('gram_panchayats.id', $gpId)
            ->select('gram_panchayats.*', 'blocks.name as block_name', 'subdivisions.name as subdivision_name', 'districts.name as district_name', 'districts.code as district_code')->first();
    }
}
