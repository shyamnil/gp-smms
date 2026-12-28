#!/usr/bin/env bash
# GP-SMMS local MySQL 8.4 helper. Usage: scripts/mysql.sh start|stop|status|shell
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export LD_LIBRARY_PATH="$ROOT/.runtime/sysroot/usr/lib/x86_64-linux-gnu:$ROOT/.runtime/mysql/lib/private"
MYSQL="$ROOT/.runtime/mysql/bin/mysql"
ADMIN="$ROOT/.runtime/mysql/bin/mysqladmin"
SOCK="$ROOT/.runtime/mysql.sock"
case "${1:-status}" in
  start)
    if "$ADMIN" --socket="$SOCK" -uroot ping >/dev/null 2>&1; then echo "MySQL already running"; exit 0; fi
    rm -f "$SOCK" "$SOCK.lock" "$ROOT/.runtime/mysql.pid"
    nohup "$ROOT/.runtime/mysql/bin/mysqld" --no-defaults --basedir="$ROOT/.runtime/mysql" --datadir="$ROOT/.runtime/mysql-data" --socket="$SOCK" --port=3307 --bind-address=127.0.0.1 --pid-file="$ROOT/.runtime/mysql.pid" --log-error="$ROOT/.runtime/logs/mysql.log" --mysqlx=OFF --user="$(id -un)" > "$ROOT/.runtime/logs/mysql-stdout.log" 2>&1 &
    for i in $(seq 1 20); do "$ADMIN" --socket="$SOCK" -uroot ping >/dev/null 2>&1 && { echo "MySQL started on 127.0.0.1:3307"; exit 0; }; sleep 1; done
    echo "MySQL failed to start"; tail -20 "$ROOT/.runtime/logs/mysql.log"; exit 1 ;;
  stop)
    "$ADMIN" --socket="$SOCK" -uroot shutdown 2>/dev/null || true; echo "MySQL stopped" ;;
  status)
    "$ADMIN" --socket="$SOCK" -uroot ping 2>/dev/null || { echo "MySQL is not running"; exit 1; } ;;
  shell)
    export LD_LIBRARY_PATH="$ROOT/.runtime/sysroot/usr/lib/x86_64-linux-gnu"; exec "$MYSQL" --socket="$SOCK" -uroot gp_smms ;;
  *) echo "Usage: $0 start|stop|status|shell"; exit 1 ;;
esac
