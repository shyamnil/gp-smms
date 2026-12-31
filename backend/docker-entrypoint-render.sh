#!/bin/sh
set -eu

echo "Waiting for MySQL at ${DB_HOST:-gp-smms-mysql}:${DB_PORT:-3306}..."
until php -r '
$host = getenv("DB_HOST") ?: "gp-smms-mysql";
$port = getenv("DB_PORT") ?: "3306";
try {
    new PDO("mysql:host={$host};port={$port}", getenv("DB_USERNAME") ?: "gp_smms", getenv("DB_PASSWORD") ?: "");
    exit(0);
} catch (Throwable $e) {
    exit(1);
}
'; do
  sleep 3
done

echo "Running Laravel database migrations..."
php artisan migrate --force

php artisan storage:link || true
php artisan config:cache

exec "$@"
