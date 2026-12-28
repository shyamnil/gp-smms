<?php

namespace App\Imports;

use Maatwebsite\Excel\Concerns\ToArray;

class ArrayImport implements ToArray
{
    public function array(array $array): void
    {
        // Data is read with Excel::toArray($this, $file) in the controller.
    }
}
