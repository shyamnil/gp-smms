# Deployment Guide — GP-SMMS

Covers: Linux production deployment (Nginx + PHP-FPM + MySQL), Windows setup (development and XAMPP-style), mobile APK builds, and backup/upgrade. Commands assume Debian/Ubuntu for production.

> All seed data is dummy test data. For production, create real jurisdictions/users through the Super Admin UI (or an approved import) instead of seeding demo users.

## 1. Production prerequisites

- Ubuntu 22.04/24.04 (or similar), 2 vCPU / 4 GB RAM minimum.
- PHP 8.2+ (8.3/8.4 fine) with extensions: `mbstring bcmath xml curl zip gd intl pdo_mysql fileinfo openssl`.
- MySQL 8.x, Nginx, Composer 2, Node.js 20 LTS (build host only), Git/rsync.
- TLS certificate (Let's Encrypt or departmental certificate) for the chosen domain, e.g. `gp-smms.example.gov.in`.
- DNS pointing the domain to the server.

## 2. Database

```bash
sudo mysql -u root
```
```sql
CREATE DATABASE gp_smms CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'gp_smms'@'localhost' IDENTIFIED BY 'use-a-long-random-password';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, DROP, REFERENCES, CREATE TEMPORARY TABLES, LOCK TABLES ON gp_smms.* TO 'gp_smms'@'localhost';
FLUSH PRIVILEGES;
```
Create a separate backup user with `SELECT, LOCK TABLES, SHOW VIEW, EVENT, TRIGGER` privileges.

## 3. Backend (Laravel)

```bash
sudo mkdir -p /var/www/gp-smms && sudo chown -R deploy:www-data /var/www/gp-smms
# copy backend/ to /var/www/gp-smms/backend
cd /var/www/gp-smms/backend
composer install --no-dev --optimize-autoloader
cp .env.example .env
nano .env      # set APP_ENV=production, APP_DEBUG=false, APP_URL=https://gp-smms.example.gov.in,
               # FRONTEND_URL=https://gp-smms.example.gov.in, DB_* credentials, LOG_LEVEL=warning
php artisan key:generate
php artisan migrate --force
php artisan storage:link
php artisan config:cache
php artisan route:cache
php artisan view:cache
sudo chown -R www-data:www-data storage bootstrap/cache
sudo chmod -R 775 storage bootstrap/cache
```

The API is served from `backend/public`. In production point Nginx `root` to `backend/public` (or proxy `/api` to PHP-FPM) so that `/uploads`, `/images` and `/demo` resolve directly. Uploaded files live in `storage/app/public`; if `public/uploads` is a symlink created by `storage:link`, keep it; otherwise create the alias shown below.

### Nginx virtual host

```nginx
server {
    listen 80;
    server_name gp-smms.example.gov.in;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name gp-smms.example.gov.in;

    ssl_certificate     /etc/letsencrypt/live/gp-smms.example.gov.in/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/gp-smms.example.gov.in/privkey.pem;

    root /var/www/gp-smms/frontend/dist;
    index index.html;
    client_max_body_size 20m;

    # SPA: static assets with fallback to index.html
    location / {
        try_files $uri $uri/ /index.html;
    }
    location /assets/ {
        expires 30d;
        add_header Cache-Control "public, immutable";
    }

    # Laravel API
    location /api/ {
        root /var/www/gp-smms/backend/public;
        try_files $uri /index.php?$query_string;
    }
    location = /index.php {
        root /var/www/gp-smms/backend/public;
        include snippets/fastcgi-php.conf;
        fastcgi_pass unix:/run/php/php8.3-fpm.sock;
        fastcgi_param SCRIPT_FILENAME /var/www/gp-smms/backend/public/index.php;
    }

    # Public assets from Laravel (uploads, demo photos, leadership images)
    location /uploads/ { alias /var/www/gp-smms/backend/storage/app/public/; }
    location /demo/    { alias /var/www/gp-smms/backend/public/demo/; }
    location /images/  { alias /var/www/gp-smms/backend/public/images/; }

    add_header X-Content-Type-Options nosniff;
    add_header X-Frame-Options SAMEORIGIN;
    add_header Referrer-Policy strict-origin-when-cross-origin;
}
```

Notes:
- `/uploads/` must match how the app stores and returns document/image paths. Verify one upload and one progress photo render in the browser after deployment; if your storage link is `backend/public/uploads`, adjust the alias to that real directory.
- For `/api/` with `try_files`, sanitise `PATH_INFO` as usual for Laravel (`fastcgi_split_path_info ^(.+\.php)(/.+)$;` is included in `snippets/fastcgi-php.conf` on Ubuntu). Test `GET https://<domain>/api/public/home` first.

After edits: `sudo nginx -t && sudo systemctl reload nginx`.

PHP settings (`/etc/php/8.3/fpm/php.ini`): `upload_max_filesize = 20M`, `post_max_size = 25M`, `memory_limit = 256M`, `max_execution_time = 120` (large ZIP/PDF generation). Restart PHP-FPM.

Cron for Laravel scheduler (optional, notifications/cleanup):
```
* * * * * cd /var/www/gp-smms/backend && php artisan schedule:run >> /dev/null 2>&1
```

## 4. Frontend build

```bash
cd gp-smms/frontend
cp .env.example .env     # optional; Vite proxy is for dev only
npm ci
npm run build            # outputs frontend/dist
```
Deploy the `dist/` folder to the Nginx `root` above. The app calls `/api` on the same origin, so no API URL needs to be embedded.

For a sub-path deployment (e.g., `/gp-smms/`) set Vite `base` accordingly and adjust the router basename; the default assumes the domain root.

## 5. Windows setup (development or office server)

### 5.1 Windows development (recommended)
1. Install PHP 8.2+ (Windows x64 ZIP or Laragon/XAMPP), MySQL 8 (installer or XAMPP), Composer, Node.js 20 LTS, Git.
2. Enable PHP extensions in `php.ini`: `extension=mbstring`, `pdo_mysql`, `openssl`, `curl`, `fileinfo`, `zip`, `gd`, `xml`, `intl`.
3. Start MySQL. Create the database and user as in section 2 using MySQL Workbench, phpMyAdmin or the `mysql` client.
4. In `backend`: `copy .env.example .env`, edit `DB_HOST=127.0.0.1`, `DB_PORT=3306`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`, `FRONTEND_URL=http://localhost:3000`.
5. Run:
   ```powershell
   cd backend
   composer install
   php artisan key:generate
   php artisan migrate --seed --force
   php artisan storage:link
   php artisan serve --host=0.0.0.0 --port=8000
   ```
6. In a second terminal:
   ```powershell
   cd frontend
   npm ci
   npm run dev
   ```
7. Open `http://localhost:3000`. Laravel's `php artisan serve` must listen on `127.0.0.1:8000` for the Vite proxy.

### 5.2 Windows with XAMPP/Apache (LAN server)
- Copy the project to `C:\xampp\htdocs\gp-smms`.
- Enable `mod_rewrite`, `mod_proxy`, `mod_proxy_http`, `mod_headers`, `mod_ssl` in `httpd.conf`.
- Build the frontend (`npm run build`) and point a virtual host DocumentRoot to `frontend\dist`; add:
  ```apache
  <VirtualHost *:80>
      ServerName gp-smms.local
      DocumentRoot "C:/xampp/htdocs/gp-smms/frontend/dist"
      <Directory "C:/xampp/htdocs/gp-smms/frontend/dist">
          AllowOverride All
          Require all granted
          FallbackResource /index.html
      </Directory>
      ProxyPass /api http://127.0.0.1:8000/api
      ProxyPassReverse /api http://127.0.0.1:8000/api
      ProxyPass /uploads http://127.0.0.1:8000/uploads
      ProxyPass /demo http://127.0.0.1:8000/demo
      ProxyPass /images http://127.0.0.1:8000/images
      Alias /uploads "C:/xampp/htdocs/gp-smms/backend/public/uploads"
      <Directory "C:/xampp/htdocs/gp-smms/backend/public/uploads">
          Require all granted
      </Directory>
  </VirtualHost>
  ```
  Run Laravel on port 8000 as a service (NSSM or Task Scheduler) or configure an Apache alias with `php-cgi`. For real production prefer Linux + Nginx as above.
- Windows Firewall: allow TCP 80/443; keep MySQL bound to `127.0.0.1` only.
- For mobile apps on the LAN, set the PC's static LAN IP in `API_BASE_URL` (e.g., `http://192.168.1.50:8000/api`) and allow port 8000 in the firewall for testing. Full real-device steps, API base URLs and login details are in `docs/MOBILE_TESTING.md`.

## 6. Android APK builds

Flutter SDK 3.22+, Android SDK (platform 36, build-tools 36), JDK 21 are required. Both apps were **built into release APKs in the development sandbox** (Flutter 3.50.4, Android SDK 36, JDK 21, debug signing key). They were **not run on a device yet** — test before release. The `android/` folder is included in each app, with permissions already set.

```bash
# GeoTrack
cd mobile/geotrack
flutter pub get
flutter build apk --release --dart-define=API_BASE_URL=https://gp-smms.example.gov.in/api
# APK: build/app/outputs/flutter-apk/app-release.apk

# Inspection
cd ../inspection
flutter pub get
flutter build apk --release --dart-define=API_BASE_URL=https://gp-smms.example.gov.in/api
```

If the `android/` folder is missing, run `flutter create --org wb.gov.prd --project-name <name> --platforms android .` in the app folder first, then restore `lib/main.dart` from version control if it was overwritten.

Manifest permissions and signing:
- Internet, camera and location permissions are already in `android/app/src/main/AndroidManifest.xml` of both apps.
- Use HTTPS in production. Do not ship `usesCleartextTraffic="true"`; if testing locally over HTTP, enable it only in a debug manifest/network-security-config.
- Create a keystore:
  ```bash
  keytool -genkey -v -keystore gp-smms-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias gp-smms
  ```
  Add `android/key.properties` (`storePassword`, `keyPassword`, `keyAlias`, `storeFile`) and the signing config in `android/app/build.gradle(.kts)`. Keep the keystore and passwords in a secure vault, not in Git.
- Test on a physical Android device: follow `docs/MOBILE_TESTING.md` (API base URL, login accounts, sample worksites, camera and GPS permission prompts, start within 1 km, offline submit and sync, returned-report resubmission).
- For distribution, `flutter build appbundle --release ...` or host the signed APK on an internal HTTPS page. Users must allow "Install unknown apps" for the browser/file manager when sideloading.

## 7. Post-deployment checklist

1. `APP_ENV=production`, `APP_DEBUG=false`, fresh `APP_KEY`, strong DB password, `FRONTEND_URL` = public HTTPS origin.
2. Login as Super Admin; replace/disable demo users, create real state/district/SD/block/GP/inspection accounts (disable or delete `*.wb.gov.in` sample users).
3. Update settings/thresholds, leadership content, helpdesk and legal text; replace sample leadership photos only with verified official photographs and credits.
4. Upload and download a test document; generate a work order PDF, an Excel export and a ZIP; open the PDF and confirm layout and test-data notice.
5. Confirm public portal selectors and all 11 PDF reports, and check `/verify/<id>`.
6. Test both mobile apps against the public HTTPS API on a real device.
7. Enable MySQL daily backups, storage backups, log rotation and monitoring (HTTPS, disk, PHP-FPM errors).
8. Optional hardening: move `QUEUE_CONNECTION` to database/Redis and run a worker, centralised logging, WAF/fail2ban, IP allow-list for admin, content security policy.

## 8. Backup and restore

```bash
# Database
sudo mysqldump --single-transaction --routines --triggers -u gp_smms -p gp_smms | gzip > /backup/gp_smms_$(date +%F_%H%M).sql.gz
# Uploads
sudo tar czf /backup/gp_smms_storage_$(date +%F).tgz -C /var/www/gp-smms/backend/storage/app/public .
# .env (encrypted/restricted)
sudo cp /var/www/gp-smms/backend/.env /backup/gp_smms_env_$(date +%F).bak
```
Restore database: `gunzip < file.sql.gz | mysql -u gp_smms -p gp_smms`. Restore uploads by extracting the archive into `backend/storage/app/public` with `www-data` ownership.

## 9. Upgrade procedure

1. Back up database, uploads and `.env`.
2. Deploy new backend code; `composer install --no-dev --optimize-autoloader`; `php artisan migrate --force`; clear and rebuild caches (`optimize:clear && config:cache && route:cache && view:cache`).
3. Build and deploy new frontend `dist`.
4. Restart PHP-FPM; verify `/api/public/home`, login, a report download and an inspection flow.

## 10. Troubleshooting

| Symptom | Check |
|---|---|
| 500 on API | `backend/storage/logs/laravel.log`; permissions on `storage` and `bootstrap/cache`; `APP_KEY` set |
| 404 on all API routes except `/api/public/home` | Nginx `try_files`/PHP-FPM path config; `php artisan route:list` |
| 413 upload error | `client_max_body_size`, `upload_max_filesize`, `post_max_size` |
| PDF/ZIP generation timeout | raise `max_execution_time`, `memory_limit` |
| SPA routes 404 after refresh | Nginx `try_files $uri $uri/ /index.html` or Apache `FallbackResource` |
| Mobile login fails (cleartext) | use HTTPS in release; debug-only cleartext config; check device network and `API_BASE_URL` |
| Mobile GPS error | location services on, permission granted, accuracy ≤ 500 m, within 1 km of worksite |
| Downloads blocked | allow browser downloads/popups for the site; check token not expired (sign in again) |
| CORS error | `FRONTEND_URL` in backend `.env` must equal the SPA origin |
