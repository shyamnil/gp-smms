# Testing the Android apps on a real device

Step-by-step guide to run **GP-SMMS GeoTrack** and **GP-SMMS Inspection** on a real Android phone against the local GP-SMMS backend.

> Both apps **compile into release APKs** in the sandbox (Flutter 3.50.4, Android SDK 36, JDK 21). They have **not been run on a real device or an emulator yet**. The steps, accounts, sample records and coordinates below were checked against the source code, database seed and API. Always do a first test run on a device before real use.

All data in this project is **dummy test data**, not Government of West Bengal records.

---

## 1. Quick facts

| Item | Value |
|---|---|
| API base URL on a real phone (same Wi-Fi) | `http://<PC-LAN-IP>:8000/api` (example: `http://192.168.1.50:8000/api`) |
| API base URL over USB (`adb reverse`) | `http://127.0.0.1:8000/api` |
| API base URL in the Android emulator | `http://10.0.2.2:8000/api` (default in the code) |
| Production API base URL | `https://gp-smms.example.gov.in/api` |
| Sample password for every account | `Wb@123456` |
| GeoTrack login | `gp.srirampur@wb.gov.in` (GP Admin) |
| Inspection login | `inspector.block.arambagh@wb.gov.in` or `inspector.sd.arambagh@wb.gov.in` |
| Web portal (on the PC) | `http://127.0.0.1:3000` |

Rules for the API base URL:

- The URL must end with `/api` and have no slash after it.
- `127.0.0.1` and `10.0.2.2` point to the phone itself or the emulator. They do **not** work on a real phone over Wi-Fi. Use the PC's LAN IP, or `adb reverse`.
- The URL is fixed when you build or run the app (`--dart-define=API_BASE_URL=...`). To change it later, run or build again.

---

## 2. Prepare the backend and the network

1. Start MySQL and seed the sample data. From the project folder:

   ```bash
   # bundled local runtime (Linux)
   scripts/mysql.sh start
   cd backend && ../scripts/php.sh artisan migrate:fresh --seed --force && cd ..
   ```

   On a normal PHP + MySQL install use `php artisan migrate:fresh --seed --force` instead (see `docs/DEPLOYMENT.md`). This drops all tables and reloads the sample data.

2. Start the backend on all network interfaces, not only on `127.0.0.1`:

   ```bash
   cd backend
   php artisan serve --host=0.0.0.0 --port=8000
   ```

   With the bundled runtime use `../scripts/php.sh artisan serve --host=0.0.0.0 --port=8000`.

3. Start the web app too (needed to assign inspections, publish photos and approve reports): `cd frontend && npm run dev`.

4. Find the PC's LAN IP:

   - Windows: run `ipconfig`, read **IPv4 Address** under the Wi-Fi adapter.
   - Linux: run `hostname -I`.
   - macOS: run `ipconfig getifaddr en0`.

5. Put the phone and the PC on the **same Wi-Fi network**. In the phone browser open:

   ```
   http://<PC-LAN-IP>:8000/api/public/home
   ```

   You should see JSON with `"leaders"` and `"stats"`. If it does not load:

   - Allow port **8000** in the PC firewall (Windows Defender Firewall → Inbound Rules → New Rule → Port → TCP 8000 → Allow).
   - Some Wi-Fi networks block device-to-device traffic ("client isolation"). In that case use the USB option in step 3.
   - Keep MySQL on `127.0.0.1:3307`. Only the backend port 8000 must be reachable from the phone.

---

## 3. Install the app on the phone

Do this once for each app (`mobile/geotrack`, then `mobile/inspection`).

1. On the phone: **Settings → About phone → tap Build number 7 times** to enable Developer options. Then **Developer options → USB debugging → On**.
2. Connect the phone to the PC by USB and allow the computer's RSA fingerprint prompt.
3. Check that the PC sees the phone:

   ```bash
   flutter devices
   adb devices
   ```

4. Prepare the Flutter project once (the repository holds only `lib/main.dart` and `pubspec.yaml`):

   ```bash
   cd mobile/geotrack        # or mobile/inspection
   flutter create --org wb.gov.prd --project-name gp_smms_geotrack --platforms android .
   flutter pub get
   ```

   For Inspection use `--project-name gp_smms_inspection`. `flutter create` may write its own `lib/main.dart`. If it does, restore this repository's `lib/main.dart`.

5. Add permissions to `android/app/src/main/AndroidManifest.xml`:

   ```xml
   <uses-permission android:name="android.permission.INTERNET"/>
   <uses-permission android:name="android.permission.CAMERA"/>
   <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION"/>
   <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION"/>
   ```

   For local HTTP testing only, add `android:usesCleartextTraffic="true"` to the `<application ...>` tag. Remove it for production and use HTTPS. Android 9 and later block plain HTTP without this setting.
6. Set `minSdk` to 21 or higher and `compileSdk` to 34 or higher in `android/app/build.gradle` (or `.kts`).
7. Run the app on the phone:

   ```bash
   # Option A: same Wi-Fi (use your PC's LAN IP)
   flutter run -d <device-id> --dart-define=API_BASE_URL=http://192.168.1.50:8000/api

   # Option B: USB cable only (no Wi-Fi needed). Run this before flutter run:
   adb reverse tcp:8000 tcp:8000
   flutter run -d <device-id> --dart-define=API_BASE_URL=http://127.0.0.1:8000/api
   ```

   If you prefer an APK: `flutter build apk --debug --dart-define=API_BASE_URL=http://192.168.1.50:8000/api`, then copy `build/app/outputs/flutter-apk/app-debug.apk` to the phone and install it (allow "Install unknown apps" for the file manager). With `adb reverse`, the phone must stay connected by USB.
8. When the app opens, allow **Location** ("While using the app") and **Camera** permission prompts.

---

## 4. GeoTrack: test steps

GeoTrack is for GP field staff. It accepts only **GP Admin** and **Super Admin** accounts.

### Login details

| Officer | Email | Password | Note |
|---|---|---|---|
| Kanchan Adhikary | `gp.srirampur@wb.gov.in` | `Wb@123456` | Recommended: Srirampur GP has open works |
| Other GP Admins | `gp.nandakumar@wb.gov.in`, `gp.basudevpur@wb.gov.in`, `gp.kola@wb.gov.in`, `gp.gourhati@wb.gov.in`, `gp.tirol@wb.gov.in` | `Wb@123456` | Own GP only |
| Super Admin | `superadmin@wb.gov.in` | `Wb@123456` | All GPs |

An inspection account such as `inspector.sd.tamluk@wb.gov.in` is rejected with a message to use GP-SMMS Inspection.

### Sample works (Srirampur GP, fresh seed)

| Work | Activity code | Worksite coordinates | Stages done | Next stage for you |
|---|---|---|---|---|
| Repair of culvert at Sansad III | `WB-PURTAM101-202627-004` | 22.3022 N, 87.9212 E | Before, Ongoing | **Completed** |
| Construction of community toilet near GP office | `WB-PURTAM101-202627-005` | 22.3008 N, 87.9201 E | Before | **Ongoing** |
| Development of pond-side bathing ghat | `WB-PURTAM101-202627-006` | 22.3011 N, 87.9222 E | None | **Before** |
| Installation of solar street lights near primary school | `WB-PURTAM101-202627-003` | 22.3019 N, 87.9205 E | Before, Ongoing, Completed | None (capture closed) |

### Steps

1. Open the app and sign in with `gp.srirampur@wb.gov.in` / `Wb@123456`.
2. Check the **Dashboard** counters and open the **Work sites** tab. The three works above appear. Fully completed works show no capture button.
3. Open **Repair of culvert at Sansad III**. The next capture is **Completed**.
4. Tap the capture button and read the reminder. Tap **Open camera**.
5. Take a photo with the **rear camera** (gallery images are not accepted).
6. The app reads your GPS position, opens the camera and uploads to `POST /api/geo/progress`. The backend checks:
   - distance from the worksite is within the **geo-fence** (default **500 m**),
   - GPS accuracy is **100 m or better**,
   - capture time is not in the future and not older than **7 days**,
   - the stage order is correct (Before → Ongoing → Completed),
   - the file is a real JPEG/PNG/WebP image.
7. Success shows a message like **"Completed photograph uploaded and verified"** and the photo appears under Completed with GPS, accuracy and distance.
8. **Real phone away from the site:** the sample worksites are in Tamluk (Purba Medinipur, about 22.30 N, 87.92 E). If your phone is in another place, the server replies **"You are X m away from the worksite"**.
   - For a true field test, go to the worksite.
   - For a desk test only, use a mock-location app: enable Developer options → **Select mock location app**, set the phone position to `22.3022, 87.9212`, then capture. Turn this off for real field work; the GPS check exists to stop fake locations.
9. **Publish on the web:** on the PC, sign in as `block.tamluk@wb.gov.in` / `Wb@123456` → **Physical Progress** → find the work → open the new photograph → **Publish** (if it is not yet verified, use **Verify** first). Then open `http://127.0.0.1:3000/portal` → select Purba Medinipur → Tamluk → Srirampur → **Activity Progress**. The photo is now public.
10. **Offline test:**
    - Turn on **Airplane mode** on the phone.
    - Open **Construction of community toilet near GP office** and capture the **Ongoing** photo (use mock location `22.3008, 87.9201` for a desk test).
    - The app saves the photo and data on the phone. The **Sync** tab shows 1 pending item.
    - Turn off Airplane mode and reconnect to Wi-Fi. Open **Sync** → **Sync all**.
    - The photo uploads once. A retry uses the same client ID, so it does not create a duplicate.
11. A photo that is **more than 7 days old** can be synced only after a fresh capture. Delete the old item from the Sync tab and capture again.

---

## 5. Inspection: test steps

The Inspection app is only for **Inspection User** accounts. An inspection request must be assigned to the officer before it appears in the app.

### Login details

| Officer | Email | Password | Jurisdiction |
|---|---|---|---|
| Sri Tapan Dolui | `inspector.block.arambagh@wb.gov.in` | `Wb@123456` | Arambagh Block |
| Smt. Rupa Ghosh | `inspector.sd.arambagh@wb.gov.in` | `Wb@123456` | Arambagh Sub-Division |
| Sri Saikat Bhowmik | `inspector.sd.tamluk@wb.gov.in` | `Wb@123456` | Tamluk Sub-Division |
| Sri Bappa Bag | `inspector.block.tamluk@wb.gov.in` | `Wb@123456` | Tamluk Block |

GP Admin, Super Admin and other roles are rejected with a message to use GeoTrack or the web portal.

### Prepare a request to inspect (web, once)

On a fresh seed, requests `IR-PUR-TAM-1-01-26-001` to `003` are already **Approved** (they only show the report). Request **`IR-HUG-ARA-1-01-26-001`** is **Pending Assignment** and ready for a live test:

| Field | Value |
|---|---|
| Request | `IR-HUG-ARA-1-01-26-001` |
| Activity | Construction of concrete road from Gourhati Market to Station Road (`WB-HUGARA101-202627-001`) |
| GP / Block | Gourhati GP, Arambagh Block, Hooghly |
| Worksite coordinates | 22.8795 N, 87.7834 E |
| Type | Joint Block and Sub-Division (needs one Block officer and one Sub-Division officer) |

1. On the PC, sign in at `http://127.0.0.1:3000/login` as `block.arambagh@wb.gov.in` / `Wb@123456`.
2. Open **Inspections → Inspection requests** → **Open** on `IR-HUG-ARA-1-01-26-001`.
3. In **Assign inspection officer(s)**, tick **Sri Tapan Dolui** and **Smt. Rupa Ghosh**.
4. Click **Assign selected (2)**. The status becomes **Pending**.

To test with Tamluk instead: sign in as `block.tamluk@wb.gov.in` → **Inspections → Ready for inspection** → **Generate request** on a listed activity → **Open** → assign `inspector.sd.tamluk@wb.gov.in` (add `inspector.block.tamluk@wb.gov.in` if the type is Joint).

### Steps

1. Open the app and sign in as `inspector.block.arambagh@wb.gov.in` / `Wb@123456`.
2. Check the **Dashboard** counters. Open the **Inspections** tab. The assigned request is listed. If the list is empty, the request is not assigned to this officer yet (see above).
3. Open the request. Tap **Accept** (Step 1).
4. Tap **Start inspection with GPS** (Step 2). The app records your position, date and remarks.
   - You must be within **1 km** of the worksite coordinates.
   - The app refuses to start if GPS accuracy is worse than **±500 m**.
   - The server replies **"You are X m away from the worksite"** if you are outside 1 km. A real phone at another place cannot start. For a desk test, set a mock location to `22.8795, 87.7834` (Developer options → Select mock location app; testing only). For a real test, be at the site.
5. Complete the report (Step 3):
   - inspection date,
   - **Result** (for example "Satisfactory" or "Work completed"),
   - **Recommendation** (for example "Recommend approval"),
   - **Observations** (at least 5 characters),
   - remarks if needed,
   - up to **3 photographs** taken with the camera.
6. Tap **Submit report**. The app sends a multipart form to `POST /api/mobile/inspections/{id}/submit`. On success the request status becomes **Completed**.
7. Both assigned officers (Block and Sub-Division) must sign in on their own phones and submit their own report for a Joint inspection.
8. **Review on the web:** sign in as `sd.arambagh@wb.gov.in` / `Wb@123456` → **Inspections** → **Open** the request → choose **Approve inspection** → **Approve**. The activity moves to **Inspection Completed**.
   - **Return report for correction** sends the report back. The officer opens the request in the app, edits and submits again.
   - **Reject** cancels the inspection and returns the activity to Work Completed.
9. **Offline test:** turn on **Airplane mode**, fill the report and tap **Submit report**. The app shows that the report is saved offline. Turn Airplane mode off, open the **Dashboard** and tap **Sync pending reports**. The report is sent once. A validation error (HTTP 422, for example short observations) is shown on screen and is **not** queued. A valid report that fails only because of network is queued.
10. **Returned report test:** ask the reviewer to choose **Return report for correction**. In the app, open the request, edit the report and submit again.

---

## 6. Reset the test data

To start again from the fresh sample data:

```bash
cd backend
php artisan migrate:fresh --seed --force
```

With the bundled runtime use `../scripts/php.sh artisan migrate:fresh --seed --force`. This drops all tables and reloads the sample data (about 18 seconds). All test actions, photos and reports are lost. Reports generated from the portal are also cleared.

---

## 7. Problems and fixes

| Symptom | Cause and fix |
|---|---|
| App says connection failed / `SocketException` / timeout | The phone cannot reach the API URL. Open `http://<PC-LAN-IP>:8000/api/public/home` in the phone browser. Check same Wi-Fi, firewall port 8000, and that the backend runs with `--host=0.0.0.0`. Or use `adb reverse` and `http://127.0.0.1:8000/api`. |
| `Cleartext HTTP traffic ... not permitted` | Add `android:usesCleartextTraffic="true"` to the `<application>` tag for local testing, rebuild, and use HTTPS in production. |
| Login fails with "use GP-SMMS Inspection / GeoTrack" message | Wrong role. GeoTrack accepts only `gp_admin` and `super_admin`. Inspection accepts only `inspection_user`. |
| Login fails with "Invalid user ID or password" | Check the spelling of the email and the password `Wb@123456`. Type the email in lower case. |
| GeoTrack: "You are X m away from the worksite" | The phone is outside the geo-fence (default 500 m). Go to the worksite, or use a mock location for desk tests. State Admin can change the geo-fence radius to 50–5000 m in **Settings → Geo-fence radius**. |
| GeoTrack: "GPS accuracy is too low" | Accuracy is worse than ±100 m. Go outdoors, wait for a clear GPS fix, then capture again. |
| Inspection: "You are X m away from the worksite" | Start is allowed only within 1 km of the worksite. Go to the site or use a mock location for a desk test. |
| Inspection: "GPS accuracy is too low" | Accuracy is worse than ±500 m (app) or ±150 m (server for start). Move to open sky and retry. |
| GeoTrack Work sites is empty or has no capture button | The account's GP has no work with an issued Work Order, the work is not "Work Ongoing", or all three stages are already complete. Use `gp.srirampur@wb.gov.in` and the culvert, toilet or bathing-ghat works. |
| Inspection list is empty | No request is assigned to this officer. Assign officers as a Block or higher officer on the web (section 5). |
| "This capture is more than 7 days old and cannot be synced" | The offline photo is too old. Delete it from the Sync tab in GeoTrack and capture a fresh one. |
| Changed PC or Wi-Fi, app now fails | The API base URL is fixed at build time. Run or build again with the new `--dart-define=API_BASE_URL=...`. |
