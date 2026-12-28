<?php

namespace App\Http\Controllers\Api;

use App\Services\Jurisdiction;
use App\Services\PdfService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ReportController extends Controller
{
    public function index(Request $request)
    {
        $q = DB::table('report_publications')->join('gram_panchayats', 'gram_panchayats.id', '=', 'report_publications.gp_id')->join('financial_years', 'financial_years.id', '=', 'report_publications.financial_year_id')->join('blocks', 'blocks.id', '=', 'gram_panchayats.block_id')
            ->select('report_publications.*', 'gram_panchayats.name as gp_name', 'gram_panchayats.code as gp_code', 'financial_years.name as fy_name', 'blocks.name as block_name', 'blocks.id as block_id');
        Jurisdiction::scopeGp($q, $request->user(), 'report_publications.gp_id');
        if ($request->filled('financial_year_id')) $q->where('report_publications.financial_year_id', $request->financial_year_id);
        if ($request->filled('gp_id')) $q->where('report_publications.gp_id', $request->gp_id);
        if ($request->filled('report_type')) $q->where('report_publications.report_type', $request->report_type);
        $rows = $q->orderByDesc('report_publications.id')->limit(300)->get();
        $types = collect(PdfService::REPORT_TITLES)->map(fn ($title, $key) => ['key' => $key, 'title' => $title])->values();
        return response()->json(['publications' => $rows, 'report_types' => $types]);
    }

    public function download(Request $request, int $gpId, string $type)
    {
        if (!array_key_exists($type, PdfService::REPORT_TITLES)) return response()->json(['message' => 'Unknown report type.'], 404);
        if (!Jurisdiction::canAccessGp($request->user(), $gpId)) return response()->json(['message' => 'This Gram Panchayat is outside your jurisdiction.'], 403);
        $gp = DB::table('gram_panchayats')->join('blocks', 'blocks.id', '=', 'gram_panchayats.block_id')->join('subdivisions', 'subdivisions.id', '=', 'gram_panchayats.subdivision_id')->join('districts', 'districts.id', '=', 'gram_panchayats.district_id')
            ->where('gram_panchayats.id', $gpId)->select('gram_panchayats.*', 'blocks.name as block_name', 'subdivisions.name as subdivision_name', 'districts.name as district_name')->first();
        if (!$gp) return response()->json(['message' => 'Gram Panchayat not found.'], 404);
        $fy = $request->filled('financial_year_id') ? DB::table('financial_years')->find((int) $request->financial_year_id) : null;
        return PdfService::reportResponse($type, $gp, $fy, $request->user(), $request->boolean('download', true));
    }
}
