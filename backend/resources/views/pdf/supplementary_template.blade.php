<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"><title>Supplementary Plan Template</title>
<style>
  body { font-family: "DejaVu Sans", sans-serif; font-size: 9px; color: #1f2937; }
  .topline { height: 5px; background: #14532d; border-bottom: 3px solid #c2410c; }
  .header { width: 100%; border-collapse: collapse; margin-top: 10px; }
  .emblem { width: 58px; }
  .govt { text-align: center; }
  .govt .state { font-size: 17px; font-weight: bold; color: #14532d; }
  .govt .dept { font-size: 10.5px; font-weight: bold; margin-top: 2px; }
  .rule { border-top: 2px solid #14532d; margin: 8px 0; }
  .gpbar { background: #f0fdf4; border: 1px solid #bbf7d0; padding: 7px; text-align: center; margin-bottom: 10px; }
  h1 { text-align: center; font-size: 13.5px; margin: 4px 0 2px; text-transform: uppercase; }
  .sub { text-align: center; font-size: 8.3px; color: #475569; margin-bottom: 12px; }
  h2 { font-size: 10px; color: #14532d; border-bottom: 1px solid #bbf7d0; padding-bottom: 3px; margin: 13px 0 6px; }
  table.data { width: 100%; border-collapse: collapse; }
  table.data th { background: #14532d; color: #fff; padding: 5px; font-size: 8px; text-align: left; border: 1px solid #14532d; }
  table.data td { border: 1px solid #cbd5e1; padding: 5px; font-size: 8.3px; height: 17px; }
  .r { text-align: right; }
  .notes { margin-top: 10px; font-size: 8px; color: #475569; line-height: 1.6; }
  .foot { margin-top: 24px; width: 100%; border-collapse: collapse; }
  .foot td { width: 25%; text-align: center; font-size: 7.8px; vertical-align: bottom; }
  .line { border-top: 1px solid #334155; width: 118px; margin: 30px auto 3px; }
  .test { display: inline-block; margin-top: 10px; font-size: 7px; color: #b45309; border: 1px solid #f59e0b; background: #fffbeb; padding: 2px 5px; }
</style>
</head>
<body>
<div class="topline"></div>
<table class="header"><tr>
  <td style="width:15%"><img class="emblem" src="{{ public_path('images/wb-emblem.png') }}" alt="Emblem"></td>
  <td class="govt"><div class="state">GOVERNMENT OF WEST BENGAL</div><div class="dept">Panchayats and Rural Development Department</div><div style="font-size:8px;color:#64748b;">GP-SMMS · Official Supplementary Plan Template</div></td>
  <td style="width:15%"></td>
</tr></table>
<div class="rule"></div>
<div class="gpbar"><strong>{{ $gp->name }} Gram Panchayat</strong><br><span style="font-size:8px;color:#475569;">GP Code {{ $gp->code }} · {{ $gp->block_name }} Block · {{ $gp->subdivision_name }} Sub-Division · {{ $gp->district_name }} District</span></div>
<h1>Request for Supplementary Plan – {{ $fy->name }}</h1>
<div class="sub">Plan No.: {{ $plan->plan_number }} &nbsp;·&nbsp; Origin: {{ $plan->origin_level }} &nbsp;·&nbsp; Status: {{ $plan->status }} &nbsp;·&nbsp; Generated on {{ $generatedAt->format('d-m-Y H:i') }} IST</div>

<h2>Section A – Abandoned Activities from the Approved Plan (optional)</h2>
<table class="data">
  <thead><tr><th style="width:5%">Sl.</th><th style="width:16%">Activity Code</th><th>Activity Name</th><th style="width:14%">Fund</th><th style="width:13%" class="r">Approved Estimate (₹)</th></tr></thead>
  <tbody>
  @php $a = 0; @endphp
  @foreach($abandoned as $row)
    @php $a++; @endphp
    <tr><td>{{ $a }}</td><td>{{ $row->activity_code }}</td><td>{{ $row->name }}</td><td>{{ $row->fund_name }}</td><td class="r">{{ number_format((float) $row->amount, 2) }}</td></tr>
  @endforeach
  @for($i = $a; $i < 4; $i++)
    <tr><td>{{ $i + 1 }}</td><td></td><td></td><td></td><td></td></tr>
  @endfor
  </tbody>
  <tfoot><tr><td colspan="4" style="font-weight:bold;background:#ecfdf5;">Total abandoned amount</td><td class="r" style="font-weight:bold;background:#ecfdf5;">₹ {{ number_format($abandonedTotal, 2) }}</td></tr></tfoot>
</table>

<h2>Section B – New Activities Proposed</h2>
<table class="data">
  <thead><tr><th style="width:5%">Sl.</th><th style="width:16%">Activity Code</th><th>Activity Name</th><th style="width:12%">Sansad</th><th style="width:14%">Fund</th><th style="width:13%" class="r">Estimated Amount (₹)</th></tr></thead>
  <tbody>
  @php $b = 0; @endphp
  @foreach($newItems as $row)
    @php $b++; @endphp
    <tr><td>{{ $b }}</td><td>{{ $row->activity_code }}</td><td>{{ $row->name }}</td><td>{{ $row->sansad_number ? 'Sansad ' . $row->sansad_number : '—' }}</td><td>{{ $row->fund_name }}</td><td class="r">{{ number_format((float) $row->amount, 2) }}</td></tr>
  @endforeach
  @for($i = $b; $i < 4; $i++)
    <tr><td>{{ $i + 1 }}</td><td></td><td></td><td></td><td></td><td></td></tr>
  @endfor
  </tbody>
  <tfoot><tr><td colspan="5" style="font-weight:bold;background:#ecfdf5;">Total new activity amount</td><td class="r" style="font-weight:bold;background:#ecfdf5;">₹ {{ number_format($newTotal, 2) }}</td></tr></tfoot>
</table>

<div class="notes"><strong>Total supplementary proposal: ₹ {{ number_format($newTotal, 2) }}</strong><br>
1. Section A is optional and lists only abandoned activities that were part of an approved annual plan. 2. New activities in Section B receive a unique activity code and require a separate budget provision. 3. Enclose the Gram Panchayat resolution and this signed template. 4. Approval flow: GP → Sub-Division verification → BDO/Block recommendation → District approval. Block-originated plans bypass Sub-Division verification.</div>

<table class="foot"><tr>
  <td><div class="line"></div>Secretary / GP Staff</td>
  <td><div class="line"></div>Pradhan, {{ $gp->name }} GP</td>
  <td><div class="line"></div>BDO / Block Recommendation</td>
  <td><div class="line"></div>District Approval Authority</td>
</tr></table>
<div style="text-align:center"><span class="test">SYSTEM TEMPLATE · TEST DATA</span></div>
<script type="text/php">
if (isset($pdf)) { $font = $fontMetrics->getFont("DejaVu Sans", "normal"); $pdf->page_text(268, $pdf->get_height() - 28, "Page {PAGE_NUM} of {PAGE_COUNT}", $font, 7.5, [100,116,139]); }
</script>
</body>
</html>
