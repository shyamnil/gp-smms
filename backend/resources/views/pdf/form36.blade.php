<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"><title>Form 36 – Budget Statement</title>
<style>
  body { font-family: "DejaVu Sans", sans-serif; font-size: 9px; color: #1f2937; }
  .topline { height: 5px; background: #14532d; border-bottom: 3px solid #c2410c; }
  .header { width: 100%; border-collapse: collapse; margin-top: 10px; }
  .header td { vertical-align: middle; }
  .emblem { width: 58px; }
  .govt { text-align: center; }
  .govt .state { font-size: 17px; font-weight: bold; color: #14532d; }
  .govt .dept { font-size: 10.5px; font-weight: bold; margin-top: 2px; }
  .rule { border-top: 2px solid #14532d; margin: 8px 0 8px; }
  .gpbar { background: #f0fdf4; border: 1px solid #bbf7d0; padding: 7px; text-align: center; margin-bottom: 10px; }
  .gpbar strong { font-size: 12px; color: #14532d; }
  h1 { text-align: center; font-size: 14px; margin: 4px 0 2px; }
  .sub { text-align: center; font-size: 8.5px; color: #475569; margin-bottom: 12px; }
  table.data { width: 100%; border-collapse: collapse; }
  table.data th { background: #14532d; color: #fff; padding: 6px; font-size: 8px; text-align: left; border: 1px solid #14532d; }
  table.data td { border: 1px solid #cbd5e1; padding: 6px; font-size: 8.5px; }
  table.data tfoot td { background: #ecfdf5; font-weight: bold; border-top: 2px solid #14532d; }
  .r { text-align: right; }
  .notes { margin-top: 12px; border: 1px solid #e2e8f0; background: #f8fafc; padding: 8px; font-size: 8px; line-height: 1.6; color: #475569; }
  .foot { margin-top: 26px; width: 100%; border-collapse: collapse; }
  .foot td { width: 50%; text-align: center; font-size: 8.5px; }
  .line { border-top: 1px solid #334155; width: 170px; margin: 28px auto 3px; }
  .test { display: inline-block; margin-top: 10px; font-size: 7px; color: #b45309; border: 1px solid #f59e0b; background: #fffbeb; padding: 2px 5px; }
</style>
</head>
<body>
<div class="topline"></div>
<table class="header"><tr>
  <td style="width:15%"><img class="emblem" src="{{ public_path('images/wb-emblem.png') }}" alt="Emblem"></td>
  <td class="govt"><div class="state">GOVERNMENT OF WEST BENGAL</div><div class="dept">Panchayats and Rural Development Department</div><div style="font-size:8px;color:#64748b;">GP-SMMS · Form 36</div></td>
  <td style="width:15%"></td>
</tr></table>
<div class="rule"></div>
<div class="gpbar"><strong>{{ $gp->name }} Gram Panchayat</strong><br><span style="font-size:8px;color:#475569;">GP Code {{ $gp->code }} · {{ $gp->block_name }} Block · {{ $gp->subdivision_name }} Sub-Division · {{ $gp->district_name }} District</span></div>
<h1>FORM 36 – GRAM PANCHAYAT BUDGET STATEMENT</h1>
<div class="sub">Financial Year: {{ $fy->name }} &nbsp;·&nbsp; Budget receipts only (expenditure is maintained in the Financial Information module) &nbsp;·&nbsp; Generated on {{ $generatedAt->format('d-m-Y H:i') }} IST</div>
<table class="data">
  <thead><tr><th style="width:5%">Sl.</th><th style="width:18%">Fund</th><th style="width:20%">Sanction No.</th><th style="width:10%">Sanction Date</th><th style="width:14%" class="r">Budget Amount (₹)</th><th>Remarks</th></tr></thead>
  <tbody>
  @forelse($budgets as $i => $b)
    <tr>
      <td>{{ $i + 1 }}</td><td>{{ $b->fund_name }}</td><td>{{ $b->sanction_number }}</td>
      <td>{{ date('d-m-Y', strtotime($b->sanction_date)) }}</td><td class="r">{{ number_format((float) $b->amount, 2) }}</td><td>{{ $b->remarks ?: '—' }}</td>
    </tr>
  @empty
    <tr><td colspan="6" style="text-align:center;padding:18px;color:#64748b;">No budget entries for this financial year.</td></tr>
  @endforelse
  </tbody>
  <tfoot><tr><td colspan="4">TOTAL BUDGET</td><td class="r">₹ {{ number_format($total, 2) }}</td><td></td></tr></tfoot>
</table>
<div class="notes"><strong>Notes:</strong> 1. This statement contains budget information only. 2. Figures are in Indian Rupees. 3. Every entry must be supported by the sanction order held in the GP office. 4. This is a system-generated Form 36 and is valid with the Pradhan's signature and official seal.</div>
<table class="foot"><tr>
  <td><div class="line"></div>Prepared by (GP Secretary / Accountant)</td>
  <td><div class="line"></div>Pradhan, {{ $gp->name }} Gram Panchayat</td>
</tr></table>
<div style="text-align:center"><span class="test">TEST DATA – NOT A GOVERNMENT RECORD</span></div>
<script type="text/php">
if (isset($pdf)) { $font = $fontMetrics->getFont("DejaVu Sans", "normal"); $pdf->page_text(268, $pdf->get_height() - 28, "Page {PAGE_NUM} of {PAGE_COUNT}", $font, 7.5, [100,116,139]); }
</script>
</body>
</html>
