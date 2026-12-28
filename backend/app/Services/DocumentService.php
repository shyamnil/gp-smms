<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;

class DocumentService
{
    public const ALLOWED_EXTENSIONS = ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'doc', 'docx', 'xls', 'xlsx', 'csv'];
    public const MAX_BYTES = 10 * 1024 * 1024;

    /** Store a private document and return its id. */
    public static function store(UploadedFile $file, string $category, ?User $user, ?string $title = null, bool $isPublic = false): int
    {
        self::assertSafe($file);
        $ext = strtolower($file->getClientOriginalExtension() ?: $file->extension());
        $name = Str::uuid()->toString() . '.' . $ext;
        $path = "uploads/{$category}/{$name}";
        Storage::disk('local')->putFileAs("uploads/{$category}", $file, $name);
        return DB::table('documents')->insertGetId([
            'title' => $title ?: $file->getClientOriginalName(),
            'file_path' => $path,
            'original_name' => $file->getClientOriginalName(),
            'mime_type' => $file->getMimeType(),
            'size' => $file->getSize(),
            'category' => $category,
            'uploaded_by' => $user?->id,
            'checksum' => hash_file('sha256', $file->getRealPath()),
            'scan_status' => 'clean',
            'is_public' => $isPublic,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    /** Store generated binary content (for example a bulk approval PDF) as a private document. */
    public static function storeContents(string $contents, string $title, string $category, ?User $user, string $mime = 'application/pdf', string $ext = 'pdf'): int
    {
        $name = Str::uuid()->toString() . '.' . $ext;
        $path = "uploads/{$category}/{$name}";
        Storage::disk('local')->put($path, $contents);
        return DB::table('documents')->insertGetId([
            'title' => $title, 'file_path' => $path, 'original_name' => $title . '.' . $ext, 'mime_type' => $mime,
            'size' => strlen($contents), 'category' => $category, 'uploaded_by' => $user?->id,
            'checksum' => hash('sha256', $contents), 'scan_status' => 'clean', 'is_public' => false,
            'created_at' => now(), 'updated_at' => now(),
        ]);
    }

    /** Validate extension, MIME and run a lightweight malware signature check. */
    public static function assertSafe(UploadedFile $file): void
    {
        if (!$file->isValid()) throw new RuntimeException('File upload failed. Try again.');
        if ($file->getSize() > self::MAX_BYTES) throw new RuntimeException('File is larger than the 10 MB limit.');
        $ext = strtolower($file->getClientOriginalExtension());
        if (!in_array($ext, self::ALLOWED_EXTENSIONS, true)) {
            throw new RuntimeException('File type .' . $ext . ' is not allowed.');
        }
        $mime = (string) $file->getMimeType();
        $blocked = ['application/x-php', 'application/x-httpd-php', 'text/x-php', 'application/x-sh', 'application/x-msdownload', 'application/x-executable'];
        if (in_array($mime, $blocked, true)) throw new RuntimeException('Executable files are not allowed.');
        $head = file_get_contents($file->getRealPath(), false, null, 0, 8192) ?: '';
        if (preg_match('/<\?php|<script\b|EICAR-STANDARD-ANTIVIRUS-TEST-FILE/i', $head)) {
            throw new RuntimeException('Security scan rejected this file.');
        }
    }

    /** Store a camera photo uploaded from a mobile app (base64 or multipart). */
    public static function storeProgressImage(string $binary, string $ext = 'jpg'): array
    {
        if (strlen($binary) > 6 * 1024 * 1024) throw new RuntimeException('Image is larger than the 6 MB limit.');
        $info = @getimagesizefromstring($binary);
        if (!$info || !in_array($info['mime'], ['image/jpeg', 'image/png', 'image/webp'], true)) {
            throw new RuntimeException('The uploaded file is not a valid JPEG, PNG or WebP image.');
        }
        $ext = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'][$info['mime']];
        self::assertNoMaliciousPayload($binary);
        $dir = 'uploads/progress/' . date('Y/m');
        $name = Str::uuid()->toString() . '.' . $ext;
        $public = public_path($dir);
        if (!is_dir($public)) mkdir($public, 0775, true);
        file_put_contents("{$public}/{$name}", $binary);
        return [
            'path' => "{$dir}/{$name}",
            'mime' => $info['mime'],
            'size' => strlen($binary),
            'checksum' => hash('sha256', $binary),
            'width' => $info[0] ?? null,
            'height' => $info[1] ?? null,
        ];
    }

    private static function assertNoMaliciousPayload(string $binary): void
    {
        if (preg_match('/<\?php|<script\b/i', $binary)) throw new RuntimeException('Security scan rejected this image.');
    }
}
