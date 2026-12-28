<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Database\Eloquent\Builder as EloquentBuilder;
use Illuminate\Database\Query\Builder as QueryBuilder;

/**
 * Enforces administrative jurisdiction for every data query.
 * Super Admin and State Admin see the whole state. Every other role is limited
 * to the district / subdivision / block / GP assigned to the account.
 */
class Jurisdiction
{
    public const ALL_INDIA_ROLES = ['super_admin'];
    public const STATE_ROLES = ['super_admin', 'state_admin'];
    public const DISTRICT_ROLES = ['super_admin', 'state_admin', 'district_admin'];
    public const SUBDIVISION_ROLES = ['super_admin', 'state_admin', 'district_admin', 'subdivision_admin'];
    public const BLOCK_ROLES = ['super_admin', 'state_admin', 'district_admin', 'subdivision_admin', 'block_admin'];
    public const GP_ROLES = ['super_admin', 'state_admin', 'district_admin', 'subdivision_admin', 'block_admin', 'gp_admin'];
    public const IMPLEMENTATION_ROLES = ['super_admin', 'state_admin', 'district_admin', 'subdivision_admin', 'block_admin', 'gp_admin'];
    public const INSPECTION_MANAGER_ROLES = ['super_admin', 'state_admin', 'district_admin', 'subdivision_admin', 'block_admin'];

    /** GP id subquery for a user's jurisdiction. */
    public static function gpSubquery(User $user, string $column = 'id'): QueryBuilder
    {
        $q = \DB::table('gram_panchayats')->select('id');
        switch ($user->role?->name) {
            case 'block_admin':
                $q->where('block_id', $user->block_id);
                break;
            case 'subdivision_admin':
                $q->where('subdivision_id', $user->subdivision_id);
                break;
            case 'district_admin':
                $q->where('district_id', $user->district_id);
                break;
            case 'gp_admin':
                $q->where('id', $user->gp_id ?? 0);
                break;
            case 'inspection_user':
                if ($user->gp_id) $q->where('id', $user->gp_id);
                elseif ($user->block_id) $q->where('block_id', $user->block_id);
                elseif ($user->subdivision_id) $q->where('subdivision_id', $user->subdivision_id);
                elseif ($user->district_id) $q->where('district_id', $user->district_id);
                else $q->whereRaw('1 = 0');
                break;
            default:
                // super_admin / state_admin: whole state, no filter.
                break;
        }
        return $q;
    }

    /** Apply GP ownership filter to an Eloquent or Query builder. */
    public static function scopeGp(EloquentBuilder|QueryBuilder $query, User $user, string $column = 'gp_id'): EloquentBuilder|QueryBuilder
    {
        if (in_array($user->role?->name, ['super_admin', 'state_admin'], true)) {
            return $query;
        }
        $query->whereIn($column, self::gpSubquery($user));
        return $query;
    }

    public static function canAccessGp(User $user, ?int $gpId): bool
    {
        if (!$gpId) return false;
        if (in_array($user->role?->name, ['super_admin', 'state_admin'], true)) return true;
        return \DB::table('gram_panchayats')->where('id', $gpId)->whereIn('id', self::gpSubquery($user))->exists();
    }

    public static function gpIds(User $user): array
    {
        if (in_array($user->role?->name, ['super_admin', 'state_admin'], true)) {
            return \DB::table('gram_panchayats')->pluck('id')->all();
        }
        return self::gpSubquery($user)->pluck('id')->all();
    }

    public static function scopeUsers($query, User $actor)
    {
        $role = $actor->role?->name;
        if (in_array($role, ['super_admin', 'state_admin'], true)) return $query;
        if ($role === 'district_admin') return $query->where('users.district_id', $actor->district_id);
        if ($role === 'subdivision_admin') return $query->where('users.subdivision_id', $actor->subdivision_id);
        if ($role === 'block_admin') return $query->where('users.block_id', $actor->block_id);
        if ($role === 'gp_admin') return $query->where('users.gp_id', $actor->gp_id);
        return $query->where('users.id', $actor->id);
    }

    /** Roles an actor may create or manage. */
    public static function creatableRoles(User $actor): array
    {
        return match ($actor->role?->name) {
            'super_admin' => ['state_admin', 'district_admin', 'subdivision_admin', 'block_admin', 'gp_admin', 'inspection_user'],
            'state_admin' => ['district_admin', 'subdivision_admin', 'block_admin', 'gp_admin', 'inspection_user'],
            'district_admin', 'subdivision_admin' => ['block_admin', 'gp_admin', 'inspection_user'],
            'block_admin' => ['gp_admin'],
            default => [],
        };
    }

    /** Validate that requested office assignment lies inside actor's jurisdiction. */
    public static function canAssignGeography(User $actor, array $data): bool
    {
        $role = $actor->role?->name;
        if ($role === 'super_admin') return true;
        if ($role === 'state_admin') {
            return (int)($data['state_id'] ?? 0) === (int)($actor->state_id ?? 0);
        }
        if ((int)($data['district_id'] ?? 0) !== (int)$actor->district_id) return false;
        if ($role === 'district_admin') return true;
        if ((int)($data['subdivision_id'] ?? 0) !== (int)$actor->subdivision_id) return false;
        if ($role === 'subdivision_admin') return true;
        if ((int)($data['block_id'] ?? 0) !== (int)$actor->block_id) return false;
        if ($role === 'block_admin') return true;
        return false;
    }
}
