<?php

return [
    'frontend_url' => env('FRONTEND_URL', 'http://localhost:3000'),
    'state_name' => 'West Bengal',
    'department' => 'Panchayats and Rural Development Department',
    'government' => 'Government of West Bengal',
    'app_name' => 'GP-SMMS',
    'app_full_name' => 'Gram Panchayat Scheme Management System',
    'version' => '1.0.0',
    'helpdesk' => '033-2335-3334',
    'helpdesk_email' => 'micprd2022@gmail.com',
    'default_inspection' => [
        'below_threshold' => 'GP Level (self-inspection)',
        'middle_from' => 200000,
        'middle_to' => 350000,
        'middle_authority' => 'Sub-Division',
        'high_from' => 350000,
        'high_authority' => 'Joint Block and Sub-Division',
    ],
    'geo_fence_meters' => 500,
    'progress_stages' => ['Before', 'Ongoing', 'Completed'],
];
