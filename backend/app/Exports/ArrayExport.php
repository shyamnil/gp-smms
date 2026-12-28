<?php

namespace App\Exports;

use Maatwebsite\Excel\Concerns\FromArray;
use Maatwebsite\Excel\Concerns\ShouldAutoSize;
use Maatwebsite\Excel\Concerns\WithHeadings;
use Maatwebsite\Excel\Concerns\WithStyles;
use PhpOffice\PhpSpreadsheet\Worksheet\Worksheet;
use PhpOffice\PhpSpreadsheet\Style\Fill;

class ArrayExport implements FromArray, WithHeadings, ShouldAutoSize, WithStyles
{
    public function __construct(private array $headings, private array $rows, private string $title = 'Report') {}

    public function array(): array { return $this->rows; }
    public function headings(): array { return $this->headings; }

    public function styles(Worksheet $sheet): ?array
    {
        $sheet->getStyle('A1:' . $sheet->getHighestColumn() . '1')->applyFromArray([
            'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF']],
            'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => '14532D']],
        ]);
        return [];
    }
}
