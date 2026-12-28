<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"><title>Work Order {{ $workOrder->work_order_number }}</title>
<style>
  body { font-family: "DejaVu Sans", sans-serif; font-size: 9.5px; color: #1f2937; line-height: 1.55; }
  .topline { height: 5px; background: #14532d; border-bottom: 3px solid #c2410c; }
  .header { width: 100%; border-collapse: collapse; margin-top: 10px; }
  .emblem { width: 58px; }
  .govt { text-align: center; }
  .govt .state { font-size: 17px; font-weight: bold; color: #14532d; }
  .govt .dept { font-size: 10.5px; font-weight: bold; margin-top: 2px; }
  .rule { border-top: 2px solid #14532d; margin: 8px 0; }
  .office { text-align: center; margin: 10px 0 14px; }
  .office strong { font-size: 12px; color: #14532d; }
  h1 { text-align: center; font-size: 13.5px; text-decoration: underline; margin: 8px 0 14px; }
  .meta { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
  .meta td { padding: 3px 0; font-size: 9px; vertical-align: top; }
  .meta td:first-child { width: 34%; color: #475569; }
  table.items { width: 100%; border-collapse: collapse; margin: 10px 0; }
  table.items th { background: #14532d; color: #fff; padding: 6px; font-size: 8.5px; text-align: left; border: 1px solid #14532d; }
  table.items td { border: 1px solid #cbd5e1; padding: 6px; font-size: 8.8px; vertical-align: top; }
  .box { border: 1px solid #cbd5e1; background: #f8fafc; padding: 9px; margin: 10px 0; font-size: 9px; }
  .foot { margin-top: 30px; width: 100%; border-collapse: collapse; }
  .foot td { width: 50%; text-align: center; font-size: 9px; }
  .line { border-top: 1px solid #334155; width: 180px; margin: 34px auto 3px; }
  .verify { width: 100%; border-collapse: collapse; margin-top: 16px; }
  .verify td { font-size: 8px; color: #475569; vertical-align: bottom; }
  .verify img { width: 68px; height: 68px; }
  .test { display: inline-block; font-size: 7px; color: #b45309; border: 1px solid #f59e0b; background: #fffbeb; padding: 2px 5px; }
</style>
</head>
<body>
<div class="topline"></div>
<table class="header"><tr>
  <td style="width:15%"><img class="emblem" src="{{ public_path('images/wb-emblem.png') }}" alt="Emblem"></td>
  <td class="govt"><div class="state">GOVERNMENT OF WEST BENGAL</div><div class="dept">Panchayats and Rural Development Department</div><div style="font-size:8px;color:#64748b;">GP-SMMS · Scheme Implementation</div></td>
  <td style="width:15%"></td>
</tr></table>
<div class="rule"></div>
<div class="office"><strong>{{ $gp->name }} Gram Panchayat</strong><br><span style="font-size:8.5px;color:#475569;">{{ $gp->block_name }} Block · {{ $gp->subdivision_name }} Sub-Division · {{ $gp->district_name }} District</span></div>
<h1>WORK ORDER</h1>
<table class="meta">
  <tr><td>Work Order Number</td><td><strong>{{ $workOrder->work_order_number }}</strong></td><td style="width:22%">Date</td><td><strong>{{ date('d-m-Y', strtotime($workOrder->work_order_date)) }}</strong></td></tr>
  <tr><td>Financial Year</td><td>{{ $fy->name ?? '—' }}</td><td>Activity Code</td><td><strong>{{ $activity->activity_code }}</strong></td></tr>
  <tr><td>Name of Work</td><td colspan="3"><strong>{{ $activity->name }}</strong></td></tr>
  <tr><td>Sansad / Fund</td><td>{{ $activity->sansad_number ? 'Sansad ' . $activity->sansad_number . ' – ' . $activity->sansad_name : '—' }} / {{ $activity->fund_name }}</td><td>Estimated Amount</td><td>₹ {{ number_format((float) $activity->estimated_amount, 2) }}</td></tr>
  <tr><td>Location</td><td colspan="3">{{ $activity->location ?: '—' }}</td></tr>
</table>
<table class="items">
  <thead><tr><th style="width:6%">Sl.</th><th>Description of Work</th><th style="width:22%" class="r">Sanctioned Amount (₹)</th></tr></thead>
  <tbody><tr><td>1</td><td>{{ $activity->name }}<br><span style="font-size:8px;color:#475569;">{{ $activity->description }}</span></td><td style="text-align:right">{{ number_format((float) $workOrder->amount, 2) }}</td></tr></tbody>
  <tfoot><tr><td colspan="2" style="font-weight:bold;background:#ecfdf5;">Total</td><td style="text-align:right;font-weight:bold;background:#ecfdf5;">₹ {{ number_format((float) $workOrder->amount, 2) }}</td></tr></tfoot>
</table>
<div class="box"><strong>Scope:</strong> The executing agency must complete the work as per the technical estimate and NIT, maintain measurement records, and upload three-stage geo-tagged photographs (before beginning, ongoing, completed) through GP-SMMS GeoTrack. The work is subject to inspection under the configured financial thresholds and payment is made only after satisfactory inspection and final bill verification.<br><br>
<strong>Technical details:</strong> {{ $activity->technical_details ?: 'As per approved technical estimate on record.' }}</div>
<table class="foot"><tr>
  <td><div class="line"></div>Prepared by (GP Secretary / Staff)</td>
  <td><div class="line"></div>Approved by Competent Authority</td>
</tr></table>
<table class="verify"><tr>
  <td style="width:75%">Verification ID: <strong>{{ $verificationId }}</strong><br>Verify at: {{ $verifyUrl }}<br><span class="test">TEST DATA – NOT A GOVERNMENT RECORD</span></td>
  <td style="text-align:right"><img src="{{ $qr }}" alt="QR"><br>Scan to verify</td>
</tr></table>
<script type="text/php">
if (isset($pdf)) { $font = $fontMetrics->getFont("DejaVu Sans", "normal"); $pdf->page_text(268, $pdf->get_height() - 28, "Page {PAGE_NUM} of {PAGE_COUNT}", $font, 7.5, [100,116,139]); }
</script>
</body>
</html>
