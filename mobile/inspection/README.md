# GP-SMMS Inspection (Android – Flutter)

Android app for **assigned inspection officers** (`inspection_user`) to accept inspection requests, verify the worksite with GPS, record observations, and submit inspection reports online or offline.

> **Verification status:** the app **compiles into a release APK** (Flutter 3.50.4, Dart 3.14.4, Android SDK 36, JDK 21): `build/app/outputs/flutter-apk/app-release.apk` (about 53 MB, debug key). It has **not been run on a device or emulator yet**. Test on a device before production use.

## What the app does

- Signs in with an Inspection User account only. Other roles get a clear message to use GeoTrack or the web portal.
- Dashboard from `GET /api/mobile/dashboard`: new assignments, accepted/in-progress, accepted total, submitted/approved, returned reports, and offline reports on the device.
- Lists assigned inspections (`GET /api/mobile/inspections`) with status filter chips.
- Request detail (`GET /api/mobile/inspections/{id}`): activity, GP/block, Work Order, worksite coordinates, geo-tagged progress photographs, assigned officers.
- **Accept** (`POST /api/mobile/inspections/{id}/accept`) — Step 1.
- **Start with GPS** (`POST /api/mobile/inspections/{id}/start`) — records current GPS position (must be within 1 km of the worksite; accuracy ≤ 500 m), date, observations and remarks.
- **Submit report** (`POST /api/mobile/inspections/{id}/submit`, multipart) — inspection date, latitude, longitude, GPS accuracy, result, recommendation, observations (minimum 5 characters), remarks, and up to 3 camera evidence photographs.
- Allowed results: Satisfactory, Unsatisfactory, Work partially completed, Work completed, Discrepancy found, Further verification required. Allowed recommendations: Submit, Recommend approval, Recommend rejection, Return for clarification.
- **Offline queue:** when the server is unreachable, the report (fields + local image paths) is saved on the device and retried from the detail screen or dashboard (“Sync pending reports”). Validation errors (HTTP 422) are shown and not queued. A report returned by the reviewer can be edited and resubmitted.
- After submission, the request status becomes **Completed** and is reviewed by the competent authority on the web portal. Approval moves the activity to Inspection Completed; rejection returns it to Work Completed.

## Prerequisites

- Flutter SDK 3.22+ (Dart 3.3+), Android Studio or Android SDK command-line tools (platform 36, build-tools 36), JDK 17 or 21 (JDK 21 recommended; current Android Gradle Plugin lint needs it).
- Android device or emulator with camera and location. For the emulator, set the location near the worksite in Extended Controls → Location.

## Build

The Android project folder (`android/`) is included. Permissions, app name and `usesCleartextTraffic="true"` (local HTTP testing only) are already set in `android/app/src/main/AndroidManifest.xml`. Release builds skip lint (`lint { checkReleaseBuilds = false }`) to reduce memory use.

```bash
cd mobile/inspection
flutter pub get
flutter build apk --release --dart-define=API_BASE_URL=http://10.0.2.2:8000/api
# APK: build/app/outputs/flutter-apk/app-release.apk
```

Run `flutter create --org wb.gov.prd --project-name gp_smms_inspection --platforms android .` only if the `android/` folder is missing.

### Android permissions

The manifest already has the needed permissions:

```xml
<uses-permission android:name="android.permission.INTERNET"/>
<uses-permission android:name="android.permission.CAMERA"/>
<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION"/>
<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION"/>
```

Add `android:usesCleartextTraffic="true"` on the `<application>` tag **for local HTTP testing only**. Remove it in production and use HTTPS. Set `minSdkVersion` to at least 21 and `compileSdk` to 34 or later in `android/app/build.gradle` (or `.kts`).

### API address

```bash
# Android emulator against local backend
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:8000/api

# Real device on the LAN (replace with the computer's LAN IP)
flutter run --dart-define=API_BASE_URL=http://192.168.1.50:8000/api

# Production
flutter run --dart-define=API_BASE_URL=https://gp-smms.example.gov.in/api
```

### Release APK

```bash
flutter build apk --release --dart-define=API_BASE_URL=https://gp-smms.example.gov.in/api
# Output: build/app/outputs/flutter-apk/app-release.apk
```

For a signed release, configure a keystore (`key.properties` + signing config in `android/app/build.gradle`). See `docs/DEPLOYMENT.md`. Use `flutter build appbundle --release ...` for Play Store.

## Sample test accounts

Password for all sample accounts: `Wb@123456`

| Officer | Email | Jurisdiction |
|---|---|---|
| Sri Saikat Bhowmik | `inspector.sd.tamluk@wb.gov.in` | Tamluk Sub-Division |
| Sri Bappa Bag | `inspector.block.tamluk@wb.gov.in` | Tamluk Block |
| Smt. Rupa Ghosh | `inspector.sd.arambagh@wb.gov.in` | Arambagh Sub-Division |
| Sri Tapan Dolui | `inspector.block.arambagh@wb.gov.in` | Arambagh Block |

To test the full joint-inspection flow: log in to the web portal as `block.arambagh@wb.gov.in`, open **Inspections → Ready for inspection**, generate a request for a Work Completed activity, then assign both an Arambagh Block officer and an Arambagh Sub-Division officer. Both can accept and submit from this app; then `sd.arambagh@wb.gov.in` can approve the report on the web.

## Test on a real Android device

Full step-by-step guide (network setup, APK install, request assignment, offline test, review on the web): **[docs/MOBILE_TESTING.md](../../docs/MOBILE_TESTING.md)**.

Short version:

1. Start the backend on all interfaces: `php artisan serve --host=0.0.0.0 --port=8000` (bundled runtime: `../scripts/php.sh artisan serve --host=0.0.0.0 --port=8000`). Keep the phone and PC on the same Wi-Fi.
2. Find the PC's LAN IP (Windows: `ipconfig` → IPv4 Address; Linux: `hostname -I`). In the phone browser, open `http://<PC-LAN-IP>:8000/api/public/home`. JSON must appear. If not, allow TCP 8000 in the firewall.
3. Enable USB debugging on the phone, connect it, and check `flutter devices`.
4. Add the permissions and `android:usesCleartextTraffic="true"` (local HTTP testing only) as shown above, then run:
   ```bash
   flutter run -d <device-id> --dart-define=API_BASE_URL=http://<PC-LAN-IP>:8000/api
   ```
   The base URL must end with `/api`. `10.0.2.2` works only in the emulator. Over USB only: run `adb reverse tcp:8000 tcp:8000` and use `http://127.0.0.1:8000/api`.
5. On the web (PC), sign in as `block.arambagh@wb.gov.in` / `Wb@123456` → **Inspections → Inspection requests** → **Open** request `IR-HUG-ARA-1-01-26-001` (Gourhati GP, Arambagh Block; worksite 22.8795 N, 87.7834 E) → tick **Sri Tapan Dolui** and **Smt. Rupa Ghosh** → **Assign selected (2)**. On a fresh seed this request is Pending Assignment. Requests 001–003 in Tamluk are already Approved.
6. In the app, sign in as `inspector.block.arambagh@wb.gov.in` / `Wb@123456` (only `inspection_user` accounts are accepted). Open the request → **Accept** → **Start inspection with GPS**.
   - Start needs you within 1 km of the worksite (accuracy 500 m or better in the app). Away from the site the server replies "You are X m away from the worksite". For a desk test only, use a mock-location app set to 22.8795, 87.7834.
7. Fill the result, recommendation, observations (at least 5 characters) and up to 3 camera photos, then **Submit report**.
8. On the web as `sd.arambagh@wb.gov.in` / `Wb@123456` → **Inspections → Open** the request → **Approve inspection → Approve**.
9. Offline test: turn on Airplane mode before **Submit report**; the report is saved on the phone. Turn it off, then **Dashboard → Sync pending reports**.

All data in the development environment is **dummy test data**, not Government of West Bengal records.
