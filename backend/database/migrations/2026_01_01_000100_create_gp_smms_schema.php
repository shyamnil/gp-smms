<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('financial_years', function (Blueprint $table) {
            $table->id();
            $table->string('name', 20)->unique();
            $table->date('starts_on');
            $table->date('ends_on');
            $table->boolean('is_active')->default(false);
            $table->timestamps();
        });

        Schema::create('funds', function (Blueprint $table) {
            $table->id();
            $table->string('name', 150);
            $table->string('code', 30)->unique();
            $table->string('fund_type', 60)->default('State');
            $table->string('source', 150)->nullable();
            $table->text('description')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('documents', function (Blueprint $table) {
            $table->id();
            $table->string('title', 200);
            $table->string('file_path', 500);
            $table->string('original_name', 255)->nullable();
            $table->string('mime_type', 120)->nullable();
            $table->unsignedBigInteger('size')->default(0);
            $table->string('category', 60)->default('general');
            $table->foreignId('uploaded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('checksum', 64)->nullable();
            $table->string('scan_status', 20)->default('clean');
            $table->boolean('is_public')->default(false);
            $table->timestamps();
            $table->index(['category', 'is_public']);
        });

        Schema::create('notifications', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained()->cascadeOnDelete();
            $table->string('title', 200);
            $table->text('message');
            $table->string('type', 40)->default('info');
            $table->string('link', 255)->nullable();
            $table->boolean('is_read')->default(false);
            $table->timestamp('created_at')->useCurrent();
            $table->index(['user_id', 'is_read']);
        });

        Schema::create('system_settings', function (Blueprint $table) {
            $table->id();
            $table->string('key', 100)->unique();
            $table->text('value')->nullable();
            $table->string('group', 60)->default('general');
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('report_publications', function (Blueprint $table) {
            $table->id();
            $table->foreignId('gp_id')->constrained('gram_panchayats')->cascadeOnDelete();
            $table->foreignId('financial_year_id')->nullable()->constrained()->nullOnDelete();
            $table->string('report_type', 60);
            $table->string('title', 200);
            $table->string('verification_id', 40)->unique();
            $table->boolean('is_published')->default(true);
            $table->foreignId('published_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('published_at')->nullable();
            $table->timestamps();
            $table->index(['gp_id', 'report_type']);
        });

        Schema::create('gp_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('gp_id')->unique()->constrained('gram_panchayats')->cascadeOnDelete();
            $table->string('contact_person', 150)->nullable();
            $table->string('mobile', 15)->nullable();
            $table->string('alt_mobile', 15)->nullable();
            $table->string('email', 150)->nullable();
            $table->string('office_contact', 20)->nullable();
            $table->timestamps();
        });

        Schema::create('sansads', function (Blueprint $table) {
            $table->id();
            $table->foreignId('gp_id')->constrained('gram_panchayats')->cascadeOnDelete();
            $table->unsignedInteger('number');
            $table->string('name', 150);
            $table->unsignedInteger('population')->default(0);
            $table->timestamps();
            $table->unique(['gp_id', 'number']);
        });

        Schema::create('sansad_members', function (Blueprint $table) {
            $table->id();
            $table->foreignId('sansad_id')->constrained()->cascadeOnDelete();
            $table->string('name', 150);
            $table->string('designation', 100)->default('Sansad Member');
            $table->string('mobile', 15)->nullable();
            $table->string('gender', 20)->nullable();
            $table->string('ward_no', 20)->nullable();
            $table->timestamps();
        });

        Schema::create('staff', function (Blueprint $table) {
            $table->id();
            $table->foreignId('gp_id')->constrained('gram_panchayats')->cascadeOnDelete();
            $table->string('name', 150);
            $table->string('designation', 120);
            $table->string('mobile', 15)->nullable();
            $table->string('email', 150)->nullable();
            $table->string('employee_code', 40)->nullable();
            $table->timestamps();
        });

        Schema::create('budgets', function (Blueprint $table) {
            $table->id();
            $table->foreignId('gp_id')->constrained('gram_panchayats')->cascadeOnDelete();
            $table->foreignId('financial_year_id')->constrained()->cascadeOnDelete();
            $table->foreignId('fund_id')->constrained()->cascadeOnDelete();
            $table->decimal('amount', 14, 2);
            $table->string('sanction_number', 80);
            $table->date('sanction_date');
            $table->foreignId('sanction_document_id')->nullable()->constrained('documents')->nullOnDelete();
            $table->text('remarks')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->unique(['gp_id', 'financial_year_id', 'fund_id', 'sanction_number'], 'budgets_unique_sanction');
            $table->index(['financial_year_id', 'fund_id']);
        });

        Schema::create('activities', function (Blueprint $table) {
            $table->id();
            $table->foreignId('gp_id')->constrained('gram_panchayats')->cascadeOnDelete();
            $table->foreignId('financial_year_id')->constrained()->cascadeOnDelete();
            $table->foreignId('fund_id')->constrained()->cascadeOnDelete();
            $table->foreignId('sansad_id')->nullable()->constrained()->nullOnDelete();
            $table->string('activity_code', 40)->unique();
            $table->string('name', 255);
            $table->text('description')->nullable();
            $table->string('plan_type', 30)->default('Annual');
            $table->string('scheme_category', 100)->nullable();
            $table->decimal('estimated_amount', 14, 2);
            $table->string('location', 255)->nullable();
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->text('beneficiary_details')->nullable();
            $table->text('technical_details')->nullable();
            $table->string('status', 50)->default('Draft');
            $table->unsignedBigInteger('supplementary_plan_id')->nullable()->index();
            $table->boolean('is_abandoned')->default(false);
            $table->timestamp('abandoned_at')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->index(['gp_id', 'status']);
            $table->index(['financial_year_id', 'plan_type']);
            $table->index(['fund_id', 'status']);
            $table->index('name');
        });

        Schema::create('activity_documents', function (Blueprint $table) {
            $table->id();
            $table->foreignId('activity_id')->constrained()->cascadeOnDelete();
            $table->foreignId('document_id')->constrained()->cascadeOnDelete();
            $table->string('doc_type', 60)->default('supporting');
            $table->timestamps();
        });

        Schema::create('activity_approvals', function (Blueprint $table) {
            $table->id();
            $table->foreignId('activity_id')->constrained()->cascadeOnDelete();
            $table->foreignId('financial_year_id')->constrained()->cascadeOnDelete();
            $table->string('approval_type', 30)->default('Annual');
            $table->date('approval_date');
            $table->foreignId('approval_document_id')->nullable()->constrained('documents')->nullOnDelete();
            $table->text('remarks')->nullable();
            $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->useCurrent();
            $table->unique(['activity_id', 'approval_type'], 'activity_approvals_unique');
        });

        Schema::create('status_transitions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('activity_id')->constrained()->cascadeOnDelete();
            $table->string('previous_status', 50)->nullable();
            $table->string('new_status', 50);
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->text('remarks')->nullable();
            $table->foreignId('document_id')->nullable()->constrained()->nullOnDelete();
            $table->timestamp('created_at')->useCurrent();
            $table->index(['activity_id', 'created_at']);
        });

        Schema::create('abandoned_activities', function (Blueprint $table) {
            $table->id();
            $table->foreignId('activity_id')->unique()->constrained()->cascadeOnDelete();
            $table->foreignId('gp_id')->constrained('gram_panchayats')->cascadeOnDelete();
            $table->text('reason');
            $table->foreignId('abandoned_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('abandoned_at')->useCurrent();
            $table->boolean('is_used_in_supplementary')->default(false);
            $table->timestamps();
        });

        Schema::create('supplementary_plans', function (Blueprint $table) {
            $table->id();
            $table->string('plan_number', 40)->unique();
            $table->foreignId('gp_id')->constrained('gram_panchayats')->cascadeOnDelete();
            $table->foreignId('financial_year_id')->constrained()->cascadeOnDelete();
            $table->string('title', 200);
            $table->string('origin_level', 20)->default('GP');
            $table->string('status', 60)->default('Draft');
            $table->string('current_level', 30)->default('GP');
            $table->foreignId('template_document_id')->nullable()->constrained('documents')->nullOnDelete();
            $table->foreignId('resolution_document_id')->nullable()->constrained('documents')->nullOnDelete();
            $table->foreignId('recommendation_document_id')->nullable()->constrained('documents')->nullOnDelete();
            $table->foreignId('signed_recommendation_document_id')->nullable()->constrained('documents')->nullOnDelete();
            $table->foreignId('final_approval_document_id')->nullable()->constrained('documents')->nullOnDelete();
            $table->date('approval_date')->nullable();
            $table->text('approval_remarks')->nullable();
            $table->foreignId('submitted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('submitted_at')->nullable();
            $table->timestamps();
            $table->index(['gp_id', 'status']);
            $table->index('financial_year_id');
        });

        Schema::create('supplementary_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('plan_id')->constrained('supplementary_plans')->cascadeOnDelete();
            $table->foreignId('activity_id')->nullable()->constrained()->nullOnDelete();
            $table->string('item_type', 20);
            $table->string('name', 255)->nullable();
            $table->foreignId('fund_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('sansad_id')->nullable()->constrained()->nullOnDelete();
            $table->decimal('amount', 14, 2)->default(0);
            $table->text('remarks')->nullable();
            $table->timestamps();
        });

        Schema::create('supplementary_approvals', function (Blueprint $table) {
            $table->id();
            $table->foreignId('plan_id')->constrained('supplementary_plans')->cascadeOnDelete();
            $table->string('level', 30);
            $table->string('action', 100);
            $table->text('remarks')->nullable();
            $table->foreignId('document_id')->nullable()->constrained('documents')->nullOnDelete();
            $table->foreignId('acted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('acted_at')->useCurrent();
            $table->index(['plan_id', 'acted_at']);
        });

        Schema::create('technical_approvals', function (Blueprint $table) {
            $table->id();
            $table->foreignId('activity_id')->unique()->constrained()->cascadeOnDelete();
            $table->foreignId('nit_document_id')->nullable()->constrained('documents')->nullOnDelete();
            $table->foreignId('estimate_document_id')->nullable()->constrained('documents')->nullOnDelete();
            $table->string('status', 30)->default('Pending');
            $table->text('remarks')->nullable();
            $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('approved_at')->nullable();
            $table->timestamps();
        });

        Schema::create('work_orders', function (Blueprint $table) {
            $table->id();
            $table->foreignId('activity_id')->unique()->constrained()->cascadeOnDelete();
            $table->foreignId('gp_id')->constrained('gram_panchayats')->cascadeOnDelete();
            $table->foreignId('financial_year_id')->constrained()->cascadeOnDelete();
            $table->string('work_order_number', 80)->unique();
            $table->date('work_order_date');
            $table->decimal('amount', 14, 2);
            $table->foreignId('document_id')->nullable()->constrained('documents')->nullOnDelete();
            $table->string('status', 30)->default('Issued');
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->index(['financial_year_id', 'gp_id']);
        });

        Schema::create('administrative_approvals', function (Blueprint $table) {
            $table->id();
            $table->foreignId('activity_id')->unique()->constrained()->cascadeOnDelete();
            $table->foreignId('work_order_id')->nullable()->constrained()->nullOnDelete();
            $table->string('status', 30)->default('Pending');
            $table->text('remarks')->nullable();
            $table->foreignId('submitted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('submitted_at')->nullable();
            $table->timestamps();
        });

        Schema::create('physical_progress', function (Blueprint $table) {
            $table->id();
            $table->foreignId('activity_id')->constrained()->cascadeOnDelete();
            $table->string('stage', 20);
            $table->string('status', 30)->default('Pending Verification');
            $table->timestamp('captured_at');
            $table->decimal('verified_latitude', 10, 7)->nullable();
            $table->decimal('verified_longitude', 10, 7)->nullable();
            $table->decimal('gps_accuracy', 8, 2)->nullable();
            $table->decimal('distance_from_site_m', 10, 2)->nullable();
            $table->string('device_id', 120)->nullable();
            $table->foreignId('uploaded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->boolean('is_verified')->default(false);
            $table->foreignId('verified_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('verified_at')->nullable();
            $table->boolean('is_public')->default(false);
            $table->string('client_uuid', 80)->unique();
            $table->timestamp('created_at')->useCurrent();
            $table->index(['activity_id', 'stage']);
        });

        Schema::create('progress_images', function (Blueprint $table) {
            $table->id();
            $table->foreignId('physical_progress_id')->constrained('physical_progress')->cascadeOnDelete();
            $table->string('file_path', 500);
            $table->string('original_name', 255)->nullable();
            $table->string('mime_type', 100)->nullable();
            $table->unsignedBigInteger('size')->default(0);
            $table->string('checksum', 64)->nullable();
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->timestamp('captured_at')->nullable();
            $table->timestamp('uploaded_at')->useCurrent();
        });

        Schema::create('inspection_requests', function (Blueprint $table) {
            $table->id();
            $table->string('request_number', 40)->unique();
            $table->foreignId('activity_id')->constrained()->cascadeOnDelete();
            $table->foreignId('gp_id')->constrained('gram_panchayats')->cascadeOnDelete();
            $table->string('inspection_type', 60);
            $table->string('status', 40)->default('Pending Assignment');
            $table->string('priority', 20)->default('Normal');
            $table->date('due_date')->nullable();
            $table->foreignId('generated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->index(['gp_id', 'status']);
            $table->index('activity_id');
        });

        Schema::create('inspection_assignments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('inspection_request_id')->constrained()->cascadeOnDelete();
            $table->foreignId('officer_id')->constrained('users')->cascadeOnDelete();
            $table->string('role_in_inspection', 20)->default('Lead');
            $table->string('status', 30)->default('Assigned');
            $table->timestamp('accepted_at')->nullable();
            $table->timestamps();
            $table->unique(['inspection_request_id', 'officer_id'], 'inspection_assignment_unique');
        });

        Schema::create('inspections', function (Blueprint $table) {
            $table->id();
            $table->foreignId('inspection_request_id')->constrained()->cascadeOnDelete();
            $table->foreignId('activity_id')->constrained()->cascadeOnDelete();
            $table->foreignId('inspected_by')->nullable()->constrained('users')->nullOnDelete();
            $table->date('inspection_date')->nullable();
            $table->string('result', 80)->nullable();
            $table->string('recommendation', 40)->nullable();
            $table->text('observations')->nullable();
            $table->text('remarks')->nullable();
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->decimal('gps_accuracy', 8, 2)->nullable();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('submitted_at')->nullable();
            $table->string('status', 30)->default('Draft');
            $table->foreignId('reviewer_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('reviewed_at')->nullable();
            $table->text('review_remarks')->nullable();
            $table->timestamps();
            $table->index(['activity_id', 'status']);
        });

        Schema::create('inspection_remarks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('inspection_id')->constrained()->cascadeOnDelete();
            $table->text('remark');
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->useCurrent();
        });

        Schema::create('inspection_documents', function (Blueprint $table) {
            $table->id();
            $table->foreignId('inspection_id')->constrained()->cascadeOnDelete();
            $table->foreignId('document_id')->constrained()->cascadeOnDelete();
            $table->string('caption', 200)->nullable();
            $table->timestamps();
        });

        Schema::create('fund_receipts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('gp_id')->constrained('gram_panchayats')->cascadeOnDelete();
            $table->foreignId('financial_year_id')->constrained()->cascadeOnDelete();
            $table->foreignId('fund_id')->constrained()->cascadeOnDelete();
            $table->decimal('amount', 14, 2);
            $table->date('received_date');
            $table->string('reference_number', 80);
            $table->string('source', 150)->nullable();
            $table->text('remarks')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->index(['gp_id', 'financial_year_id', 'fund_id'], 'fund_receipts_scope_idx');
        });

        Schema::create('fund_allocations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('gp_id')->constrained('gram_panchayats')->cascadeOnDelete();
            $table->foreignId('financial_year_id')->constrained()->cascadeOnDelete();
            $table->foreignId('fund_id')->constrained()->cascadeOnDelete();
            $table->decimal('amount', 14, 2);
            $table->date('allocation_date');
            $table->string('reference_number', 80);
            $table->text('remarks')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('final_bills', function (Blueprint $table) {
            $table->id();
            $table->foreignId('activity_id')->unique()->constrained()->cascadeOnDelete();
            $table->foreignId('gp_id')->constrained('gram_panchayats')->cascadeOnDelete();
            $table->foreignId('financial_year_id')->constrained()->cascadeOnDelete();
            $table->string('bill_number', 60);
            $table->decimal('amount', 14, 2);
            $table->foreignId('document_id')->nullable()->constrained('documents')->nullOnDelete();
            $table->string('status', 30)->default('Submitted');
            $table->foreignId('submitted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('submitted_at')->useCurrent();
            $table->foreignId('verified_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('verified_at')->nullable();
            $table->text('remarks')->nullable();
            $table->timestamps();
        });

        Schema::create('payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('activity_id')->constrained()->cascadeOnDelete();
            $table->foreignId('final_bill_id')->constrained()->cascadeOnDelete();
            $table->foreignId('gp_id')->constrained('gram_panchayats')->cascadeOnDelete();
            $table->foreignId('financial_year_id')->constrained()->cascadeOnDelete();
            $table->decimal('amount', 14, 2);
            $table->date('payment_date');
            $table->string('reference_number', 80)->unique();
            $table->string('status', 30)->default('Processed');
            $table->foreignId('processed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('remarks')->nullable();
            $table->timestamps();
        });

        Schema::create('financial_transactions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('gp_id')->constrained('gram_panchayats')->cascadeOnDelete();
            $table->foreignId('financial_year_id')->constrained()->cascadeOnDelete();
            $table->foreignId('fund_id')->constrained()->cascadeOnDelete();
            $table->foreignId('activity_id')->nullable()->constrained()->nullOnDelete();
            $table->string('type', 30);
            $table->decimal('amount', 14, 2);
            $table->date('transaction_date');
            $table->string('reference_number', 100)->nullable();
            $table->text('remarks')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->useCurrent();
            $table->index(['gp_id', 'financial_year_id', 'fund_id', 'type'], 'financial_tx_scope_idx');
            $table->index('activity_id');
        });
    }

    public function down(): void
    {
        $tables = ['financial_transactions','payments','final_bills','fund_allocations','fund_receipts','inspection_documents','inspection_remarks','inspections','inspection_assignments','inspection_requests','progress_images','physical_progress','administrative_approvals','work_orders','technical_approvals','supplementary_approvals','supplementary_items','supplementary_plans','abandoned_activities','status_transitions','activity_approvals','activity_documents','activities','budgets','staff','sansad_members','sansads','gp_profiles','report_publications','system_settings','notifications','documents','funds','financial_years'];
        foreach ($tables as $t) {
            Schema::dropIfExists($t);
        }
    }
};
