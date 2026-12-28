# GP-SMMS GeoTrack (Android – Flutter)

Offline-first Android app for Gram Panchayat field staff to capture **camera-only, geo-tagged** progress photographs in three stages: **Before → Ongoing → Completed**.

> **Verification status:** the app **compiles into a release APK** (Flutter 3.50.4, Dart 3.14.4, Android SDK 36, JDK 21): `build/app/outputs/flutter-apk/app-release.apk` (about 52 MB, debug key). It has **not been run on a device or emulator yet**. Test on a device before production use.

## What the app does

- Officer signs in with a GP field account (`gp_admin` or `super_admin`). Inspection officers must use **GP-SMMS Inspection**.
- Shows a dashboard from `GET /api/geo/dashboard`: assigned work sites, stage-wise pending counts and fully completed works.
- Lists all works with an issued Work Order (`GET /api/geo/activities`) and shows stage progress.
- Opens a work site (`GET /api/geo/activities/{id}/history`) and captures the next stage only.
- Uses the **device GPS** (Geolocator) and **rear camera only** (ImagePicker `ImageSource.camera`). Gallery selection is not offered.
- Uploads to `POST /api/geo/progress` as multipart form data with `activity_code`, `stage`, `client_uuid`, `latitude`, `longitude`, `gps_accuracy`, `captured_at`, `device_id`, `image`.
- Backend validates the geo-fence distance (default 500 m), GPS accuracy (≤ 100 m), capture time (not older than 7 days, not in the future), stage order, duplicate `client_uuid` (safe retry), and that the image is a real JPEG/PNG/WebP. Accepted photos are stored as **Verified**; a human officer later publishes or rejects them on the web portal.
- **Offline queue:** when the server is unreachable, the photo and its metadata are stored locally (`SharedPreferences` queue, image file in app cache). The **Sync** tab retries with the **same client UUID**, so a retry never creates a duplicate. A server rejection (422) removes the item and shows the reason. Rejected photos must be captured again.
- App checks GPS accuracy before opening the camera and refuses to capture above 100 m.

## Prerequisites

- Flutter SDK 3.22 or later (Dart 3.3+), Android Studio or Android SDK command-line tools (platform 36, build-tools 36), JDK 17 or 21 (JDK 21 recommended; current Android Gradle Plugin lint needs it).
- Android device or emulator with camera and location. For the emulator, set the emulator location near the worksite (Extended Controls → Location) and capture with the emulator camera.

## Build

The Android project folder (`android/`) is included. Permissions, app name and `usesCleartextTraffic="true"` (local HTTP testing only) are already set in `android/app/src/main/AndroidManifest.xml`. Release builds skip lint (`lint { checkReleaseBuilds = false }`) to reduce memory use.

```bash
cd mobile/geotrack
flutter pub get
flutter build apk --release --dart-define=API_BASE_URL=http://10.0.2.2:8000/api
# APK: build/app/outputs/flutter-apk/app-release.apk
```

Run `flutter create --org wb.gov.prd --project-name gp_smms_geotrack --platforms android .` only if the `android/` folder is missing.

### Android permissions

The manifest already has the needed permissions:

- Before `<application>`:
  ```xml
  <uses-permission android:name="android.permission.INTERNET"/>
  <uses-permission android:name="android.permission.CAMERA"/>
  <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION"/>
  <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION"/>
  ```
- On the `<application ...>` tag, `android:usesCleartextTraffic="true"` is set for local HTTP testing. **Remove this for production** (use HTTPS).

> ImagePicker on Android 13+ uses the system camera via an intent and does not need storage permission for camera capture. Camera and location permissions are requested at runtime by the plugins.

### API address

The backend API base URL is a build-time setting (`--dart-define`). Default is `http://10.0.2.2:8000/api`, which reaches the host computer from the Android emulator.

```bash
# Android emulator against local backend
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:8000/api

# Real device on the same Wi-Fi/LAN (replace with the computer's LAN IP)
flutter run --dart-define=API_BASE_URL=http://192.168.1.50:8000/api

# Production (HTTPS)
flutter run --dart-define=API_BASE_URL=https://gp-smms.example.gov.in/api
```

### Release APK

```bash
flutter build apk --release --dart-define=API_BASE_URL=https://gp-smms.example.gov.in/api
# Output: build/app/outputs/flutter-apk/app-release.apk
```

For a signed release, create a keystore and configure `key.properties` and signing in `android/app/build.gradle` (see `docs/DEPLOYMENT.md`). Build an App Bundle for Play Store with `flutter build appbundle --release ...`.

## Sample test account

- `gp.srirampur@wb.gov.in` / `Wb@123456` (GP Admin, Srirampur GP). Other GP accounts follow the same password pattern; see the root README.

## Test on a real Android device

Full step-by-step guide (network setup, APK install, sample works, offline test, review on the web): **[docs/MOBILE_TESTING.md](../../docs/MOBILE_TESTING.md)**.

Short version:

1. Start the backend on all interfaces: `php artisan serve --host=0.0.0.0 --port=8000` (bundled runtime: `../scripts/php.sh artisan serve --host=0.0.0.0 --port=8000`). Keep the phone and PC on the same Wi-Fi.
2. Find the PC's LAN IP (Windows: `ipconfig` → IPv4 Address; Linux: `hostname -I`). In the phone browser, open `http://<PC-LAN-IP>:8000/api/public/home`. JSON must appear. If not, allow TCP 8000 in the firewall.
3. Enable USB debugging on the phone, connect it, and check `flutter devices`.
4. Add the permissions and `android:usesCleartextTraffic="true"` (local HTTP testing only) as shown above, then run:
   ```bash
   flutter run -d <device-id> --dart-define=API_BASE_URL=http://<PC-LAN-IP>:8000/api
   ```
   The base URL must end with `/api`. `10.0.2.2` works only in the emulator. Over USB only: run `adb reverse tcp:8000 tcp:8000` and use `http://127.0.0.1:8000/api`.
5. Sign in as `gp.srirampur@wb.gov.in` / `Wb@123456` (GeoTrack accepts only GP Admin and Super Admin). Allow location and camera permissions.
6. Open **Work sites → Repair of culvert at Sansad III** (`WB-PURTAM101-202627-004`, worksite 22.3022 N, 87.9212 E) and capture the **Completed** photo.
   - The photo must be within the geo-fence of the worksite (default 500 m; State Admin can set 50–5000 m in **Settings → Geo-fence radius**) and GPS accuracy must be 100 m or better.
   - Away from Tamluk the server rejects the upload with "You are X m away from the worksite". For a desk test only, use a mock-location app set to 22.3022, 87.9212. For a real test, go to the site.
7. On the web (PC): sign in as `block.tamluk@wb.gov.in` / `Wb@123456` → **Physical Progress** → **Publish** the photo → check **Citizen Portal → Activity Progress**.
8. Offline test: turn on Airplane mode, capture the **Ongoing** photo for **Construction of community toilet near GP office** (22.3008, 87.9201), turn Airplane mode off, then **Sync → Sync all**.

All records in the development environment are **dummy test data**, not Government of West Bengal records.

## Screens

1. **Sign in** – email/user ID and password; rejects non-GP roles with a clear message.
2. **Dashboard** – six counters (assigned, fully completed, stage-wise pending, offline queue) and quick sync card.
3. **Work sites** – list of assigned works with stage chips; tap to open.
4. **Work site detail** – details, stage status, capture button for the next stage, uploaded photographs and review remarks.
5. **Sync** – offline queue list, thumbnail, per-item delete and “Sync all”.
