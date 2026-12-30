<?php

use App\Http\Controllers\Api\ActivityController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BudgetController;
use App\Http\Controllers\Api\DashboardController;
use App\Http\Controllers\Api\DocumentController;
use App\Http\Controllers\Api\FinanceController;
use App\Http\Controllers\Api\GeographyController;
use App\Http\Controllers\Api\ImplementationController;
use App\Http\Controllers\Api\InspectionController;
use App\Http\Controllers\Api\PublicController;
use App\Http\Controllers\Api\ReportController;
use App\Http\Controllers\Api\SettingsController;
use App\Http\Controllers\Api\SupplementaryController;
use App\Http\Controllers\Api\UserController;
use Illuminate\Support\Facades\Route;

Route::prefix('public')->group(function () {
    Route::get('/home', [PublicController::class, 'home']);
    Route::get('/meta', [PublicController::class, 'meta']);
    Route::get('/gp/{gpId}/summary', [PublicController::class, 'gpSummary']);
    Route::get('/gp/{gpId}/contact', [PublicController::class, 'contact']);
    Route::get('/gp/{gpId}/action-plan', [PublicController::class, 'actionPlan']);
    Route::get('/gp/{gpId}/activities', [PublicController::class, 'approvedActivities']);
    Route::get('/gp/{gpId}/progress', [PublicController::class, 'progress']);
    Route::get('/gp/{gpId}/funds', [PublicController::class, 'funds']);
    Route::get('/gp/{gpId}/sansads', [PublicController::class, 'sansads']);
    Route::get('/gp/{gpId}/financial', [PublicController::class, 'financial']);
    Route::get('/gp/{gpId}/work-orders', [PublicController::class, 'workOrders']);
    Route::get('/gp/{gpId}/inspections', [PublicController::class, 'inspections']);
    Route::get('/gp/{gpId}/supplementary', [PublicController::class, 'supplementary']);
    Route::get('/gp/{gpId}/reports', [PublicController::class, 'reports']);
    Route::get('/gp/{gpId}/reports/{type}/download', [PublicController::class, 'reportDownload']);
    Route::get('/verify/{verificationId}', [PublicController::class, 'verify']);
});

Route::post('/auth/login', [AuthController::class, 'login'])->middleware('throttle:10,1');

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/auth/me', [AuthController::class, 'me']);
    Route::post('/auth/logout', [AuthController::class, 'logout']);
    Route::post('/auth/change-password', [AuthController::class, 'changePassword']);
    Route::get('/options', [GeographyController::class, 'options']);
    Route::get('/settings', [SettingsController::class, 'index']);
    Route::put('/settings', [SettingsController::class, 'update']);
    Route::get('/notifications', [SettingsController::class, 'notifications']);
    Route::post('/notifications/{id}/read', [SettingsController::class, 'markRead']);
    Route::post('/notifications/read-all', [SettingsController::class, 'markAllRead']);
    Route::get('/documents/{id}/download', [DocumentController::class, 'download']);
    Route::get('/users/logs', [UserController::class, 'logs']);
    Route::get('/users/roles', [UserController::class, 'roles']);
    Route::get('/users/bulk-template', [UserController::class, 'bulkTemplate']);

    Route::middleware('role:super_admin,state_admin,district_admin,subdivision_admin,block_admin')->group(function () {
        Route::get('/users', [UserController::class, 'index']);
        Route::post('/users', [UserController::class, 'store']);
        Route::post('/users/bulk-import', [UserController::class, 'bulkImport']);
        Route::put('/users/{id}', [UserController::class, 'update']);
        Route::post('/users/{id}/toggle', [UserController::class, 'toggle']);
        Route::post('/users/{id}/reset-password', [UserController::class, 'resetPassword']);
    });

    // GP planning, budgets, implementation, finance and reports.
    Route::middleware('role:super_admin,state_admin,district_admin,subdivision_admin,block_admin,gp_admin')->group(function () {
        Route::get('/dashboard', [DashboardController::class, 'index']);

        Route::get('/gp-profile/{gpId?}', [GeographyController::class, 'gpProfile']);
        Route::put('/gp-profile/{gpId}', [GeographyController::class, 'updateGpProfile']);
        Route::post('/sansads', [GeographyController::class, 'storeSansad']);
        Route::put('/sansads/{id}', [GeographyController::class, 'updateSansad']);
        Route::delete('/sansads/{id}', [GeographyController::class, 'destroySansad']);
        Route::post('/sansads/{id}/members', [GeographyController::class, 'storeMember']);
        Route::put('/sansad-members/{id}', [GeographyController::class, 'updateMember']);
        Route::delete('/sansad-members/{id}', [GeographyController::class, 'destroyMember']);
        Route::post('/staff', [GeographyController::class, 'storeStaff']);
        Route::put('/staff/{id}', [GeographyController::class, 'updateStaff']);
        Route::delete('/staff/{id}', [GeographyController::class, 'destroyStaff']);

        Route::get('/budgets', [BudgetController::class, 'index']);
        Route::post('/budgets', [BudgetController::class, 'store']);
        Route::put('/budgets/{id}', [BudgetController::class, 'update']);
        Route::delete('/budgets/{id}', [BudgetController::class, 'destroy']);
        Route::get('/budgets/form36/{gpId}/{fyId}', [BudgetController::class, 'form36']);

        Route::get('/activities', [ActivityController::class, 'index']);
        Route::post('/activities', [ActivityController::class, 'store']);
        Route::get('/activities/export', [ActivityController::class, 'export']);
        Route::get('/activities/approved', [ActivityController::class, 'approved']);
        Route::post('/activities/approve', [ActivityController::class, 'approve']);
        Route::get('/activities/pending', [ActivityController::class, 'pending']);
        Route::get('/activities/{id}', [ActivityController::class, 'show']);
        Route::put('/activities/{id}', [ActivityController::class, 'update']);
        Route::delete('/activities/{id}', [ActivityController::class, 'destroy']);
        Route::post('/activities/{id}/abandon', [ActivityController::class, 'abandon']);
        Route::post('/activities/{id}/submit', [ActivityController::class, 'submit']);
        Route::get('/activities/{id}/work-order-pdf', [ActivityController::class, 'workOrderPdf']);

        Route::get('/supplementary', [SupplementaryController::class, 'index']);
        Route::post('/supplementary', [SupplementaryController::class, 'store']);
        Route::get('/supplementary/available-abandoned', [SupplementaryController::class, 'availableAbandoned']);
        Route::post('/supplementary/bulk-approve', [SupplementaryController::class, 'bulkApprove']);
        Route::get('/supplementary/{id}', [SupplementaryController::class, 'show']);
        Route::put('/supplementary/{id}', [SupplementaryController::class, 'update']);
        Route::post('/supplementary/{id}/items', [SupplementaryController::class, 'addItem']);
        Route::delete('/supplementary/{id}/items/{itemId}', [SupplementaryController::class, 'removeItem']);
        Route::post('/supplementary/{id}/documents', [SupplementaryController::class, 'uploadDocument']);
        Route::get('/supplementary/{id}/template-pdf', [SupplementaryController::class, 'templatePdf']);
        Route::post('/supplementary/{id}/submit', [SupplementaryController::class, 'submit']);
        Route::post('/supplementary/{id}/subdivision-action', [SupplementaryController::class, 'subDivisionAction']);
        Route::post('/supplementary/{id}/block-action', [SupplementaryController::class, 'blockAction']);
        Route::post('/supplementary/{id}/district-action', [SupplementaryController::class, 'districtAction']);

        Route::get('/implementation/technical', [ImplementationController::class, 'technicalIndex']);
        Route::post('/implementation/technical/{activityId}', [ImplementationController::class, 'technicalAction']);
        Route::get('/implementation/administrative', [ImplementationController::class, 'administrativeIndex']);
        Route::post('/implementation/work-order/{activityId}', [ImplementationController::class, 'workOrderSave']);
        Route::get('/implementation/progress', [ImplementationController::class, 'progressIndex']);
        Route::post('/implementation/progress/{progressId}/review', [ImplementationController::class, 'progressVerify']);
        Route::get('/implementation/work-orders', [ImplementationController::class, 'workOrders']);
        Route::post('/implementation/work-orders/zip', [ImplementationController::class, 'workOrdersZip']);

        Route::get('/finance/funds', [FinanceController::class, 'funds']);
        Route::post('/finance/funds', [FinanceController::class, 'storeFund']);
        Route::put('/finance/funds/{id}', [FinanceController::class, 'updateFund']);
        Route::get('/finance/receipts', [FinanceController::class, 'receipts']);
        Route::post('/finance/receipts', [FinanceController::class, 'storeReceipt']);
        Route::delete('/finance/receipts/{id}', [FinanceController::class, 'destroyReceipt']);
        Route::get('/finance/allocations', [FinanceController::class, 'allocations']);
        Route::post('/finance/allocations', [FinanceController::class, 'storeAllocation']);
        Route::delete('/finance/allocations/{id}', [FinanceController::class, 'destroyAllocation']);
        Route::get('/finance/stage', [FinanceController::class, 'financeIndex']);
        Route::post('/finance/activities/{activityId}/final-bill', [FinanceController::class, 'submitFinalBill']);
        Route::post('/finance/activities/{activityId}/payment', [FinanceController::class, 'processPayment']);
        Route::get('/finance/history', [FinanceController::class, 'history']);

        Route::get('/reports', [ReportController::class, 'index']);
        Route::get('/reports/{gpId}/{type}/download', [ReportController::class, 'download']);
    });

    // Inspection workflow (web administration and inspection officers).
    Route::get('/inspections', [InspectionController::class, 'index']);
    Route::get('/inspections/ready', [InspectionController::class, 'ready']);
    Route::post('/inspections/generate', [InspectionController::class, 'generate']);
    Route::get('/inspections/{id}', [InspectionController::class, 'show']);
    Route::middleware('role:super_admin,state_admin,district_admin,subdivision_admin,block_admin')->group(function () {
        Route::post('/inspections/{id}/assign', [InspectionController::class, 'assign']);
        Route::post('/inspections/{id}/review', [InspectionController::class, 'review']);
    });

    // GeoTrack mobile API (GP field accounts).
    Route::prefix('geo')->middleware('role:gp_admin,super_admin')->group(function () {
        Route::get('/dashboard', [ImplementationController::class, 'geoDashboard']);
        Route::get('/activities', [ImplementationController::class, 'geoActivities']);
        Route::get('/activities/{activityId}/history', [ImplementationController::class, 'geoHistory']);
        Route::post('/progress', [ImplementationController::class, 'geoUpload']);
    });

    // Inspection mobile API (assigned inspection officers only).
    Route::prefix('mobile')->middleware('role:inspection_user')->group(function () {
        Route::get('/dashboard', [InspectionController::class, 'mobileDashboard']);
        Route::get('/inspections', [InspectionController::class, 'mobileList']);
        Route::get('/inspections/{id}', [InspectionController::class, 'mobileDetail']);
        Route::post('/inspections/{id}/accept', [InspectionController::class, 'accept']);
        Route::post('/inspections/{id}/start', [InspectionController::class, 'start']);
        Route::post('/inspections/{id}/submit', [InspectionController::class, 'submitReport']);
    });
});
