<?php

namespace App\Http\Controllers\Api;

use App\Services\Jurisdiction;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class DocumentController extends Controller
{
    public function download(Request $request, int $id)
    {
        $actor = $request->user();
        $doc = DB::table('documents')->find($id);
        if (!$doc) return response()->json(['message' => 'Document not found.'], 404);
        if (!$this->canAccess($actor, $doc)) return response()->json(['message' => 'You do not have access to this document.'], 403);
        $path = Storage::disk('local')->path($doc->file_path);
        if (!is_file($path)) return response()->json(['message' => 'The stored file is missing. Contact the helpdesk.'], 404);
        return response()->download($path, $doc->original_name ?: basename($path), ['Content-Type' => $doc->mime_type ?: 'application/octet-stream', 'Cache-Control' => 'private, no-store']);
    }

    private function canAccess($actor, object $doc): bool
    {
        if (in_array($actor->role?->name, ['super_admin', 'state_admin'], true)) return true;
        if ((int) $doc->uploaded_by === (int) $actor->id) return true;
        $gpId = null;
        if ($row = DB::table('activity_documents')->where('document_id', $doc->id)->first()) $gpId = DB::table('activities')->where('id', $row->activity_id)->value('gp_id');
        elseif ($row = DB::table('budgets')->where('sanction_document_id', $doc->id)->first()) $gpId = $row->gp_id;
        elseif ($row = DB::table('work_orders')->where('document_id', $doc->id)->first()) $gpId = $row->gp_id;
        elseif ($row = DB::table('technical_approvals')->where('nit_document_id', $doc->id)->orWhere('estimate_document_id', $doc->id)->first()) $gpId = DB::table('activities')->where('id', $row->activity_id)->value('gp_id');
        elseif ($row = DB::table('supplementary_plans')->where('template_document_id', $doc->id)->orWhere('resolution_document_id', $doc->id)->orWhere('recommendation_document_id', $doc->id)->orWhere('signed_recommendation_document_id', $doc->id)->orWhere('final_approval_document_id', $doc->id)->first()) $gpId = $row->gp_id;
        elseif ($row = DB::table('inspection_documents')->where('document_id', $doc->id)->first()) { $inspection = DB::table('inspections')->find($row->inspection_id); $req = $inspection ? DB::table('inspection_requests')->find($inspection->inspection_request_id) : null; $gpId = $req->gp_id ?? null; if ($inspection && (int) $inspection->inspected_by === (int) $actor->id) return true; }
        elseif ($row = DB::table('final_bills')->where('document_id', $doc->id)->first()) $gpId = $row->gp_id;
        elseif ($row = DB::table('activity_approvals')->where('approval_document_id', $doc->id)->first()) $gpId = DB::table('activities')->where('id', $row->activity_id)->value('gp_id');
        elseif ($row = DB::table('supplementary_approvals')->where('document_id', $doc->id)->first()) $gpId = DB::table('supplementary_plans')->where('id', $row->plan_id)->value('gp_id');
        elseif ($doc->category === 'inspection-evidence') {
            $row = DB::table('inspection_documents')->where('document_id', $doc->id)->first();
            if ($row) { $inspection = DB::table('inspections')->find($row->inspection_id); $req = $inspection ? DB::table('inspection_requests')->find($inspection->inspection_request_id) : null; $gpId = $req->gp_id ?? null; }
        }
        return $gpId && Jurisdiction::canAccessGp($actor, (int) $gpId);
    }
}
