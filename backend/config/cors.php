<?php

$production = env('APP_ENV') === 'production';

return [
    'paths' => ['api/*', 'sanctum/csrf-cookie'],
    'allowed_methods' => ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    'allowed_origins' => array_values(array_filter(array_unique(array_merge(
        [rtrim((string) env('FRONTEND_URL', 'http://localhost:3000'), '/')],
        $production ? [] : [
            'http://localhost:3000',
            'http://127.0.0.1:3000',
            'http://localhost:5173',
            'http://127.0.0.1:5173',
        ]
    )))),
    'allowed_origins_patterns' => $production ? [] : ['#^https://.*\.agent37\.app$#', '#^https://.*\.freebuff\.app$#'],
    'allowed_headers' => ['Accept', 'Authorization', 'Content-Type', 'Origin', 'X-Requested-With'],
    'exposed_headers' => ['Content-Disposition'],
    'max_age' => 600,
    'supports_credentials' => false,
];
