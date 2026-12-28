<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;
use RuntimeException;

/**
 * Central activity status engine. No controller may write activities.status
 * directly. Every move is validated against ALLOWED and logged in status_transitions.
 */
class StatusEngine
{
    public const DRAFT = 'Draft';
    public const PLAN_PENDING = 'Plan Pending';
    public const PLAN_APPROVED = 'Plan Approved';
    public const TECHNICAL_APPROVED = 'Technical Approved';
    public const ADMIN_PENDING = 'Administrative Approval Pending';
    public const WORK_ONGOING = 'Work Ongoing';
    public const WORK_COMPLETED = 'Work Completed';
    public const INSPECTION_PENDING = 'Inspection Pending';
    public const INSPECTION_COMPLETED = 'Inspection Completed';
    public const FINAL_BILL_SUBMITTED = 'Final Bill Submitted';
    public const PAYMENT_PROCESSED = 'Payment Processed';
    public const ABANDONED = 'Abandoned';

    public const ALL = [
        self::DRAFT, self::PLAN_PENDING, self::PLAN_APPROVED, self::TECHNICAL_APPROVED,
        self::ADMIN_PENDING, self::WORK_ONGOING, self::WORK_COMPLETED, self::INSPECTION_PENDING,
        self::INSPECTION_COMPLETED, self::FINAL_BILL_SUBMITTED, self::PAYMENT_PROCESSED, self::ABANDONED,
    ];

    public const ALLOWED = [
        self::DRAFT => [self::PLAN_PENDING],
        self::PLAN_PENDING => [self::PLAN_APPROVED, self::DRAFT],
        self::PLAN_APPROVED => [self::TECHNICAL_APPROVED, self::ABANDONED],
        self::TECHNICAL_APPROVED => [self::ADMIN_PENDING, self::ABANDONED],
        self::ADMIN_PENDING => [self::WORK_ONGOING, self::ABANDONED],
        self::WORK_ONGOING => [self::WORK_COMPLETED],
        self::WORK_COMPLETED => [self::INSPECTION_PENDING],
        self::INSPECTION_PENDING => [self::INSPECTION_COMPLETED, self::WORK_COMPLETED],
        self::INSPECTION_COMPLETED => [self::FINAL_BILL_SUBMITTED],
        self::FINAL_BILL_SUBMITTED => [self::PAYMENT_PROCESSED, self::INSPECTION_COMPLETED],
        self::PAYMENT_PROCESSED => [],
        self::ABANDONED => [],
    ];

    public static function can(string $from, string $to): bool
    {
        return in_array($to, self::ALLOWED[$from] ?? [], true);
    }

    /** Must be called inside a transaction by controllers. */
    public static function transition(int $activityId, string $to, ?User $user, ?string $remarks = null, ?int $documentId = null): string
    {
        if (!in_array($to, self::ALL, true)) {
            throw new InvalidArgumentException("Unknown activity status: {$to}");
        }
        $activity = DB::table('activities')->where('id', $activityId)->lockForUpdate()->first();
        if (!$activity) {
            throw new RuntimeException('Activity not found.');
        }
        $from = $activity->status;
        if ($from === $to) {
            return $from;
        }
        if (!self::can($from, $to)) {
            throw new RuntimeException("Status change not allowed: {$from} → {$to}. Complete the earlier approval stage first.");
        }
        DB::table('activities')->where('id', $activityId)->update([
            'status' => $to,
            'is_abandoned' => $to === self::ABANDONED ? 1 : $activity->is_abandoned,
            'abandoned_at' => $to === self::ABANDONED ? now() : $activity->abandoned_at,
            'updated_at' => now(),
        ]);
        DB::table('status_transitions')->insert([
            'activity_id' => $activityId,
            'previous_status' => $from,
            'new_status' => $to,
            'user_id' => $user?->id,
            'remarks' => $remarks,
            'document_id' => $documentId,
            'created_at' => now(),
        ]);
        Audit::log('status.transition', 'activities', "Activity #{$activityId}: {$from} → {$to}", 'activity', $activityId, ['status' => $from], ['status' => $to], $user);
        return $to;
    }
}
