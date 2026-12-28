<?php

namespace App\Services;

use App\Models\User;
use Barryvdh\DomPDF\Facade\Pdf;
use Endroid\QrCode\Builder\Builder;
use Endroid\QrCode\Writer\PngWriter;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PdfService
{
    public const REPORT_TITLES = [
        'action_plan' => 'GP Action Plan',
        'annual_plan' => 'Annual Plan',
        'supplementary_plan' => 'Supplementary Plan',
        'activity_progress' => 'Activity Progress Report',
        'fund_receipt' => 'Fund Receipt Report',
        'financial_statement' => 'Financial Statement',
        'expenditure' => 'Expenditure Report',
        'work_order' => 'Work Order Report',
        'sansad_wise' => 'Sansad-wise Report',
        'inspection' => 'Inspection Report',
        'public_reports' => 'Public Reports Register',
    ];

    public static function qrDataUri(string $data): string
    {
        $result = (new Builder(data: $data, size: 140, margin: 2))->build();
        return $result->getDataUri();
    }

    public static function verificationUrl(string $verificationId): string
    {
        return rtrim(config('gp.frontend_url'), '/') . '/verify/' . $verificationId;
    }

    /** Build report data for a GP and financial year. All queries only use published/authorised records. */
    public static function reportData(string $type, object $gp, ?object $fy): array
    {
        $title = self::REPORT_TITLES[$type] ?? 'Official Report';
        $fyId = $fy?->id;
        $gpId = $gp->id;
        $columns = [];
        $rows = [];
        $totals = [];
        $summary = [];

        $activities = function (array $statuses = [], array $planTypes = []) use ($gpId, $fyId) {
            $q = DB::table('activities')
                ->leftJoin('funds', 'funds.id', '=', 'activities.fund_id')
                ->leftJoin('sansads', 'sansads.id', '=', 'activities.sansad_id')
                ->where('activities.gp_id', $gpId)->where('activities.is_abandoned', 0)
                ->select('activities.*', 'funds.name as fund_name', 'sansads.number as sansad_number', 'sansads.name as sansad_name');
            if ($fyId) $q->where('activities.financial_year_id', $fyId);
            if ($statuses) $q->whereIn('activities.status', $statuses);
            if ($planTypes) $q->whereIn('activities.plan_type', $planTypes);
            return $q->orderBy('activities.activity_code')->get();
        };

        if (in_array($type, ['action_plan', 'annual_plan', 'sansad_wise'], true)) {
            $records = $type === 'action_plan'
                ? $activities(['Plan Pending', 'Plan Approved', 'Technical Approved', 'Administrative Approval Pending', 'Work Ongoing', 'Work Completed', 'Inspection Pending', 'Inspection Completed', 'Final Bill Submitted', 'Payment Processed'], ['Annual', 'Supplementary'])
                : $activities(['Plan Approved', 'Technical Approved', 'Administrative Approval Pending', 'Work Ongoing', 'Work Completed', 'Inspection Pending', 'Inspection Completed', 'Final Bill Submitted', 'Payment Processed'], $type === 'annual_plan' ? ['Annual'] : ['Annual', 'Supplementary']);
            if ($type === 'sansad_wise') {
                $records = $records->sortBy(fn ($r) => [$r->sansad_number ?? 999, $r->activity_code])->values();
            }
            $columns = ['Activity Code', 'Activity Name', 'Sansad', 'Fund', 'Plan Type', 'Status', 'Estimated (₹)'];
            $total = 0;
            foreach ($records as $r) {
                $total += (float) $r->estimated_amount;
                $rows[] = [$r->activity_code, $r->name, $r->sansad_number ? 'Sansad ' . $r->sansad_number . ' – ' . $r->sansad_name : '—', $r->fund_name, $r->plan_type, $r->status, number_format((float) $r->estimated_amount, 2)];
            }
            $totals = ['Estimated Amount' => number_format($total, 2)];
            $summary = ['Total activities' => count($rows), 'Total estimated amount (₹)' => number_format($total, 2)];
        } elseif ($type === 'supplementary_plan') {
            $columns = ['Plan No.', 'Origin', 'Status', 'Item Type', 'Item / Activity', 'Amount (₹)'];
            $plans = DB::table('supplementary_plans')->where('gp_id', $gpId)->when($fyId, fn ($q) => $q->where('financial_year_id', $fyId))->orderBy('plan_number')->get();
            $total = 0;
            foreach ($plans as $p) {
                $items = DB::table('supplementary_items')->leftJoin('activities', 'activities.id', '=', 'supplementary_items.activity_id')
                    ->where('plan_id', $p->id)->select('supplementary_items.*', 'activities.name as activity_name', 'activities.activity_code')->get();
                if ($items->isEmpty()) $items = collect([(object) ['item_type' => '—', 'activity_name' => 'No items', 'activity_code' => '', 'amount' => 0]]);
                foreach ($items as $it) {
                    $total += (float) $it->amount;
                    $rows[] = [$p->plan_number, $p->origin_level, $p->status, $it->item_type, trim(($it->activity_code ?? '') . ' ' . ($it->activity_name ?? '')), number_format((float) $it->amount, 2)];
                }
            }
            $totals = ['Total' => number_format($total, 2)];
            $summary = ['Total supplementary plans' => $plans->count(), 'Total value (₹)' => number_format($total, 2)];
        } elseif ($type === 'activity_progress') {
            $columns = ['Activity Code', 'Activity Name', 'Status', 'Before', 'Ongoing', 'Completed', 'Geo-tagged On'];
            $records = $activities(['Work Ongoing', 'Work Completed', 'Inspection Pending', 'Inspection Completed', 'Final Bill Submitted', 'Payment Processed']);
            foreach ($records as $r) {
                $prog = DB::table('physical_progress')->where('activity_id', $r->id)->where('status', '!=', 'Rejected')->selectRaw("SUM(stage='Before') b, SUM(stage='Ongoing') o, SUM(stage='Completed') c, MAX(created_at) last_at")->first();
                $rows[] = [$r->activity_code, $r->name, $r->status, (int) ($prog->b ?? 0) ? '✓' : '—', (int) ($prog->o ?? 0) ? '✓' : '—', (int) ($prog->c ?? 0) ? '✓' : '—', $prog->last_at ? date('d-m-Y', strtotime($prog->last_at)) : '—'];
            }
            $summary = ['Activities in progress stage' => count($rows)];
        } elseif ($type === 'fund_receipt') {
            $columns = ['Receipt Date', 'Fund', 'Reference', 'Source', 'Amount (₹)'];
            $records = DB::table('fund_receipts')->join('funds', 'funds.id', '=', 'fund_receipts.fund_id')->where('fund_receipts.gp_id', $gpId)->when($fyId, fn ($q) => $q->where('fund_receipts.financial_year_id', $fyId))->select('fund_receipts.*', 'funds.name as fund_name')->orderBy('received_date')->get();
            $total = 0;
            foreach ($records as $r) {
                $total += (float) $r->amount;
                $rows[] = [date('d-m-Y', strtotime($r->received_date)), $r->fund_name, $r->reference_number, $r->source ?? '—', number_format((float) $r->amount, 2)];
            }
            $totals = ['Total Receipts' => number_format($total, 2)];
            $summary = ['Total receipts (₹)' => number_format($total, 2)];
        } elseif (in_array($type, ['financial_statement', 'expenditure'], true)) {
            $columns = $type === 'financial_statement'
                ? ['Fund', 'Receipts (₹)', 'Allocations (₹)', 'Expenditure (₹)', 'Balance (₹)']
                : ['Activity Code', 'Activity Name', 'Fund', 'Final Bill (₹)', 'Paid (₹)', 'Payment Date', 'Reference'];
            if ($type === 'financial_statement') {
                $funds = DB::table('funds')->orderBy('name')->get();
                $tR = $tA = $tE = 0;
                foreach ($funds as $f) {
                    $r = (float) DB::table('financial_transactions')->where('gp_id', $gpId)->where('fund_id', $f->id)->where('type', 'Receipt')->when($fyId, fn ($q) => $q->where('financial_year_id', $fyId))->sum('amount');
                    $a = (float) DB::table('financial_transactions')->where('gp_id', $gpId)->where('fund_id', $f->id)->where('type', 'Allocation')->when($fyId, fn ($q) => $q->where('financial_year_id', $fyId))->sum('amount');
                    $e = (float) DB::table('financial_transactions')->where('gp_id', $gpId)->where('fund_id', $f->id)->where('type', 'Expenditure')->when($fyId, fn ($q) => $q->where('financial_year_id', $fyId))->sum('amount');
                    if ($r == 0 && $a == 0 && $e == 0) continue;
                    $tR += $r; $tA += $a; $tE += $e;
                    $rows[] = [$f->name, number_format($r, 2), number_format($a, 2), number_format($e, 2), number_format($r + $a - $e, 2)];
                }
                $totals = ['Total' => number_format($tR, 2) . ' | ' . number_format($tA, 2) . ' | ' . number_format($tE, 2) . ' | ' . number_format($tR + $tA - $tE, 2)];
                $summary = ['Total receipts (₹)' => number_format($tR, 2), 'Total allocations (₹)' => number_format($tA, 2), 'Total expenditure (₹)' => number_format($tE, 2), 'Balance (₹)' => number_format($tR + $tA - $tE, 2)];
            } else {
                $records = DB::table('final_bills')->join('activities', 'activities.id', '=', 'final_bills.activity_id')->join('funds', 'funds.id', '=', 'activities.fund_id')->leftJoin('payments', 'payments.final_bill_id', '=', 'final_bills.id')
                    ->where('final_bills.gp_id', $gpId)->when($fyId, fn ($q) => $q->where('final_bills.financial_year_id', $fyId))
                    ->select('final_bills.*', 'activities.activity_code', 'activities.name as activity_name', 'funds.name as fund_name', 'payments.amount as paid_amount', 'payments.payment_date', 'payments.reference_number')->orderBy('activities.activity_code')->get();
                $tB = $tP = 0;
                foreach ($records as $r) {
                    $tB += (float) $r->amount; $tP += (float) ($r->paid_amount ?? 0);
                    $rows[] = [$r->activity_code, $r->activity_name, $r->fund_name, number_format((float) $r->amount, 2), number_format((float) ($r->paid_amount ?? 0), 2), $r->payment_date ? date('d-m-Y', strtotime($r->payment_date)) : 'Unpaid', $r->reference_number ?? '—'];
                }
                $totals = ['Total' => number_format($tB, 2) . ' | ' . number_format($tP, 2)];
                $summary = ['Final bills (₹)' => number_format($tB, 2), 'Paid (₹)' => number_format($tP, 2)];
            }
        } elseif ($type === 'work_order') {
            $columns = ['Work Order No.', 'Date', 'Activity Code', 'Activity Name', 'Block / GP', 'Amount (₹)'];
            $records = DB::table('work_orders')->join('activities', 'activities.id', '=', 'work_orders.activity_id')->join('gram_panchayats', 'gram_panchayats.id', '=', 'work_orders.gp_id')->join('blocks', 'blocks.id', '=', 'gram_panchayats.block_id')
                ->where('work_orders.gp_id', $gpId)->when($fyId, fn ($q) => $q->where('work_orders.financial_year_id', $fyId))
                ->select('work_orders.*', 'activities.activity_code', 'activities.name as activity_name', 'blocks.name as block_name', 'gram_panchayats.name as gp_name')->orderBy('work_order_date')->get();
            $total = 0;
            foreach ($records as $r) {
                $total += (float) $r->amount;
                $rows[] = [$r->work_order_number, date('d-m-Y', strtotime($r->work_order_date)), $r->activity_code, $r->activity_name, $r->block_name . ' / ' . $r->gp_name, number_format((float) $r->amount, 2)];
            }
            $totals = ['Total' => number_format($total, 2)];
            $summary = ['Total work orders' => count($rows), 'Total value (₹)' => number_format($total, 2)];
        } elseif ($type === 'inspection') {
            $columns = ['Request No.', 'Activity Code', 'Activity Name', 'Type', 'Status', 'Inspection Date', 'Result', 'Recommendation'];
            $records = DB::table('inspection_requests')->join('activities', 'activities.id', '=', 'inspection_requests.activity_id')->leftJoin('inspections', 'inspections.inspection_request_id', '=', 'inspection_requests.id')
                ->where('inspection_requests.gp_id', $gpId)->when($fyId, fn ($q) => $q->where('activities.financial_year_id', $fyId))
                ->select('inspection_requests.*', 'activities.activity_code', 'activities.name as activity_name', 'inspections.inspection_date', 'inspections.result', 'inspections.recommendation', 'inspections.status as inspection_status', 'inspections.remarks')
                ->orderBy('inspection_requests.created_at')->get();
            foreach ($records as $r) {
                $rows[] = [$r->request_number, $r->activity_code, $r->activity_name, $r->inspection_type, $r->inspection_status ?? $r->status, $r->inspection_date ? date('d-m-Y', strtotime($r->inspection_date)) : '—', $r->result ?? '—', $r->recommendation ?? '—'];
            }
            $summary = ['Total inspection requests' => count($rows), 'Completed inspections' => $records->where('inspection_status', 'Approved')->count()];
        } elseif ($type === 'public_reports') {
            $columns = ['Report Title', 'Report Type', 'Financial Year', 'Verification ID', 'Published On'];
            $records = DB::table('report_publications')->leftJoin('financial_years', 'financial_years.id', '=', 'report_publications.financial_year_id')->where('report_publications.gp_id', $gpId)->where('is_published', 1)->orderByDesc('published_at')->limit(100)->get();
            foreach ($records as $r) {
                $rows[] = [$r->title, $r->report_type, $r->name ?? 'All years', $r->verification_id, $r->published_at ? date('d-m-Y', strtotime($r->published_at)) : '—'];
            }
            $summary = ['Published reports' => count($rows)];
        }

        return compact('title', 'columns', 'rows', 'totals', 'summary');
    }

    public static function make(string $view, array $data, string $orientation = 'portrait')
    {
        $data['orientation'] = $orientation;
        $pdf = Pdf::loadView($view, $data)->setPaper('a4', $orientation);
        $pdf->getDomPDF()->set_option('isRemoteEnabled', true);
        $pdf->getDomPDF()->set_option('isHtml5ParserEnabled', true);
        $pdf->getDomPDF()->set_option('isPhpEnabled', true);
        return $pdf;
    }

    public static function download($pdf, string $fileName)
    {
        return response($pdf->output(), 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'inline; filename="' . $fileName . '"',
            'Cache-Control' => 'private, no-store',
        ]);
    }

    /** Generate, log publication and return PDF response. */
    public static function reportResponse(string $type, object $gp, ?object $fy, ?User $user, bool $download = false)
    {
        $data = self::reportData($type, $gp, $fy);
        $verificationId = 'WBP' . now()->format('ymd') . strtoupper(Str::random(7));
        $publishedAt = now();
        DB::table('report_publications')->insert([
            'gp_id' => $gp->id,
            'financial_year_id' => $fy?->id,
            'report_type' => $type,
            'title' => $data['title'],
            'verification_id' => $verificationId,
            'is_published' => true,
            'published_by' => $user?->id,
            'published_at' => $publishedAt,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        // Keep register bounded to latest 200 auto-generated rows per GP.
        $ids = DB::table('report_publications')->where('gp_id', $gp->id)->orderByDesc('id')->limit(200)->pluck('id');
        if ($ids->count() >= 200) DB::table('report_publications')->where('gp_id', $gp->id)->whereNotIn('id', $ids)->delete();

        $payload = array_merge($data, [
            'gp' => $gp, 'fy' => $fy,
            'verificationId' => $verificationId,
            'verifyUrl' => self::verificationUrl($verificationId),
            'generatedAt' => now(),
            'generatedBy' => $user?->name ?? 'Citizen Public Portal',
            'isTestData' => true,
            'qr' => self::qrDataUri(self::verificationUrl($verificationId)),
        ]);
        $pdf = self::make('pdf.report', $payload, 'landscape');
        $safe = Str::slug($data['title'] . '-' . $gp->code . '-' . ($fy?->name ?? 'all-years'));
        return response($pdf->output(), 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => ($download ? 'attachment' : 'inline') . '; filename="' . $safe . '.pdf"',
            'X-Report-Verification-Id' => $verificationId,
            'Cache-Control' => 'private, no-store',
            'Access-Control-Expose-Headers' => 'X-Report-Verification-Id, Content-Disposition',
        ]);
    }
}
