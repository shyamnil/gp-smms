#!/bin/sh
set -eu

DB_HOST="${DB_HOST:?Set DB_HOST to the TiDB Cloud hostname}"
DB_PORT="${DB_PORT:-4000}"
DB_USERNAME="${DB_USERNAME:?Set DB_USERNAME to the TiDB Cloud username}"
DB_PASSWORD="${DB_PASSWORD:?Set DB_PASSWORD in Render environment}"
DB_DATABASE="${DB_DATABASE:-gp_smms}"
MYSQL_ATTR_SSL_CA="${MYSQL_ATTR_SSL_CA:-/etc/ssl/certs/ca-certificates.crt}"

echo "Waiting for TiDB/MySQL-compatible database at ${DB_HOST}:${DB_PORT}..."
until php -r '
$host = getenv("DB_HOST");
$port = getenv("DB_PORT") ?: "4000";
$db = getenv("DB_DATABASE") ?: "gp_smms";
$user = getenv("DB_USERNAME");
$pass = getenv("DB_PASSWORD");
$ca = getenv("MYSQL_ATTR_SSL_CA") ?: "/etc/ssl/certs/ca-certificates.crt";
try {
    $pdo = new PDO("mysql:host={$host};port={$port};dbname={$db};charset=utf8mb4", $user, $pass, [
        PDO::MYSQL_ATTR_SSL_CA => $ca,
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    ]);
    exit(0);
} catch (Throwable $e) {
    fwrite(STDERR, $e->getMessage() . PHP_EOL);
    exit(1);
}
'; do
  sleep 5
done

echo "Running Laravel database migrations..."
php artisan migrate --force

php artisan storage:link || true
php artisan config:cache

exec "$@"
