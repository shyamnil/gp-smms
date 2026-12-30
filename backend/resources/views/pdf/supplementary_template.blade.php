<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"><title>Particulars of Supplementary Plan</title>
<style>
  @page { margin: 22px 26px; }
  body { font-family: "DejaVu Sans", sans-serif; font-size: 8.5px; color: #000; }
  table { width: 100%; border-collapse: collapse; }
  .title { text-align: center; font-size: 10.5px; font-weight: bold; padding: 4px 3px; border: 1px solid #000; }
  .title.big { font-size: 11.5px; }
  .info td { border: 1px solid #000; padding: 4px 5px; font-size: 9.5px; font-weight: bold; }
  .sec { background: #e5e7eb; font-size: 10px; font-weight: bold; text-align: center; padding: 4px 3px; border: 1px solid #000; }
  .data th { border: 1px solid #000; padding: 4px 3px; font-size: 8.5px; font-weight: bold; text-align: center; vertical-align: middle; }
  .data td { border: 1px solid #000; padding: 4px 4px; font-size: 8.5px; vertical-align: top; height: 16px; }
  .r { text-align: right; }
  .c { text-align: center; }
  .total td { font-weight: bold; font-size: 9.5px; border: 1px solid #000; padding: 4px 5px; }
  .blank td { height: 17px; }
  .foot { margin-top: 18px; font-size: 7.5px; color: #374151; line-height: 1.5; }
  .sign { margin-top: 26px; width: 100%; }
  .sign td { width: 33%; text-align: center; font-size: 8px; vertical-align: bottom; }
  .line { border-top: 1px solid #000; width: 150px; margin: 26px auto 3px; }
  .test { display: inline-block; margin-top: 8px; font-size: 6.5px; color: #92400e; border: 1px solid #d97706; padding: 1px 4px; }
</style>
</head>
<body>
<table>
  <tr><td class="title big">ANNEXURE B</td></tr>
  <tr><td class="title">Particulars of Supplementary Plan</td></tr>
  <tr><td class="title">Fund: {{ $fundLabel ?: '—' }}</td></tr>
</table>
<table class="info">
  <tr>
    <td style="width:50%">GP Name: {{ strtoupper($gp->name) }}</td>
    <td style="width:50%">Block Name: {{ strtoupper($gp->block_name) }}</td>
  </tr>
</table>
<table>
  <tr><td class="sec">A) Estimated Plan details as per Main Plan</td></tr>
</table>
<table class="data">
  <thead>
    <tr>
      <th style="width:6%">Sl.<br>No</th>
      <th style="width:14%">Activity ID</th>
      <th style="width:42%">Name of the Scheme/Activity</th>
      <th style="width:13%">Sector</th>
      <th style="width:13%">Source of Fund</th>
      <th style="width:12%">Sanctioned Amount (Rs. In Lakh)</th>
    </tr>
  </thead>
  <tbody>
  @php $a = 0; @endphp
  @foreach($abandoned as $row)
    @php $a++; @endphp
    <tr>
      <td class="c">{{ $a }}</td>
      <td>{{ $row->activity_code }}</td>
      <td>{{ $row->name }}</td>
      <td>{{ $row->scheme_category ?: '—' }}</td>
      <td>{{ $row->fund_name ?: '—' }}</td>
      <td class="r">{{ number_format((float) $row->amount / 100000, 2) }}</td>
    </tr>
  @endforeach
  @for($i = $a; $i < max($a, 4); $i++)
    <tr class="blank"><td class="c">{{ $i + 1 }}</td><td></td><td></td><td></td><td></td><td></td></tr>
  @endfor
  </tbody>
</table>
<table>
  <tr class="total"><td style="width:88%">Total Amount</td><td class="r" style="width:12%">{{ number_format((float) $abandonedTotal / 100000, 2) }}</td></tr>
</table>
<table style="margin-top:8px">
  <tr><td class="sec">B) Proposed Supplementary Plan Details</td></tr>
</table>
<table class="data">
  <thead>
    <tr>
      <th style="width:6%">Sl.<br>No</th>
      <th style="width:12%">Activity ID</th>
      <th style="width:34%">Activity Details</th>
      <th style="width:11%">Sector</th>
      <th style="width:11%">Source of Fund</th>
      <th style="width:11%">Total amount of Fund (Rs. In Lakh)</th>
      <th style="width:15%">Reasons for Supplementary Plan</th>
    </tr>
  </thead>
  <tbody>
  @php $b = 0; @endphp
  @foreach($newItems as $row)
    @php $b++; @endphp
    <tr>
      <td class="c">{{ $b }}</td>
      <td class="c">N/A</td>
      <td>{{ $row->name }}</td>
      <td>{{ $row->scheme_category ?: '—' }}</td>
      <td>{{ $row->fund_name ?: '—' }}</td>
      <td class="r">{{ number_format((float) $row->amount / 100000, 2) }}</td>
      <td>{{ $row->remarks ?: '—' }}</td>
    </tr>
  @endforeach
  @for($i = $b; $i < max($b, 3); $i++)
    <tr class="blank"><td class="c">{{ $i + 1 }}</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
  @endfor
  </tbody>
</table>

<table class="foot">
  <tr><td style="border:0;padding:0">
    Plan No.: {{ $plan->plan_number }} &nbsp;·&nbsp; Financial Year: {{ $fy->name }} &nbsp;·&nbsp; Origin: {{ $plan->origin_level }} &nbsp;·&nbsp; Status: {{ $plan->status }}<br>
    GP Code {{ $gp->code }} &nbsp;·&nbsp; {{ $gp->subdivision_name }} Sub-Division &nbsp;·&nbsp; {{ $gp->district_name }} District &nbsp;·&nbsp; Generated on {{ $generatedAt->format('d-m-Y H:i') }} IST<br>
    Section A lists abandoned activities from the approved main plan. Section B lists new activities proposed under this supplementary plan. Amounts are in Rs. Lakh.
  </td></tr>
</table>
<table class="sign"><tr>
  <td><div class="line"></div>Secretary / GP Staff</td>
  <td><div class="line"></div>Pradhan, {{ $gp->name }} GP</td>
  <td><div class="line"></div>BDO / Block Recommendation</td>
</tr></table>
<div style="text-align:center"><span class="test">SYSTEM TEMPLATE · TEST DATA</span></div>
<script type="text/php">
if (isset($pdf)) { $font = $fontMetrics->getFont("DejaVu Sans", "normal"); $pdf->page_text(268, $pdf->get_height() - 24, "Page {PAGE_NUM} of {PAGE_COUNT}", $font, 7.5, [75,85,99]); }
</script>
</body>
</html>
