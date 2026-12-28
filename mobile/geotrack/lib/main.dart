// GP-SMMS GeoTrack
// Android app for Gram Panchayat field staff to capture camera-only, geo-tagged
// Before / Ongoing / Completed photographs and sync them to the GP-SMMS backend.
//
// Build-time API endpoint:
//   flutter run --dart-define=API_BASE_URL=http://10.0.2.2:8000/api
// (10.0.2.2 is the host machine from the Android emulator. For a real device use
//  the server's LAN IP or the production HTTPS URL.)

import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import 'package:http/http.dart' as http;
import 'package:image_picker/image_picker.dart';
import 'package:intl/intl.dart';
import 'package:shared_preferences/shared_preferences.dart';

const String kApiBase = String.fromEnvironment('API_BASE_URL', defaultValue: 'http://10.0.2.2:8000/api');
const List<String> kStages = ['Before', 'Ongoing', 'Completed'];

class ApiException implements Exception {
  final int status;
  final String message;
  ApiException(this.status, this.message);
  @override
  String toString() => message;
}

class Api {
  static Future<String?> token() async => (await SharedPreferences.getInstance()).getString('token');

  static Future<Map<String, dynamic>> _decode(http.Response r) async {
    Map<String, dynamic> data = {};
    try {
      final decoded = jsonDecode(utf8.decode(r.bodyBytes));
      if (decoded is Map<String, dynamic>) data = decoded;
    } catch (_) {}
    if (r.statusCode < 200 || r.statusCode >= 300) {
      String msg = data['message']?.toString() ?? 'Request failed (${r.statusCode}).';
      if (data['errors'] is Map) {
        final errs = (data['errors'] as Map).values.expand((e) => e is List ? e.map((x) => x.toString()) : [e.toString()]);
        if (errs.isNotEmpty) msg = '$msg\n${errs.join('\n')}';
      }
      throw ApiException(r.statusCode, msg);
    }
    return data;
  }

  static Future<Map<String, dynamic>> login(String login, String password) async {
    final res = await http
        .post(Uri.parse('$kApiBase/auth/login'),
            headers: {'Accept': 'application/json', 'Content-Type': 'application/json'},
            body: jsonEncode({'login': login.trim(), 'password': password, 'device_name': 'GP-SMMS-GeoTrack'}))
        .timeout(const Duration(seconds: 30));
    return _decode(res);
  }

  static Future<Map<String, dynamic>> get(String path) async {
    final t = await token();
    final res = await http.get(Uri.parse('$kApiBase$path'), headers: {'Accept': 'application/json', 'Authorization': 'Bearer $t'}).timeout(const Duration(seconds: 30));
    return _decode(res);
  }

  static Future<Map<String, dynamic>> postJson(String path, Map<String, dynamic> body) async {
    final t = await token();
    final res = await http
        .post(Uri.parse('$kApiBase$path'), headers: {'Accept': 'application/json', 'Content-Type': 'application/json', 'Authorization': 'Bearer $t'}, body: jsonEncode(body))
        .timeout(const Duration(seconds: 30));
    return _decode(res);
  }

  /// Uploads a progress photograph. Returns decoded response with either 201 or 200 (duplicate retry).
  static Future<Map<String, dynamic>> uploadProgress({
    required String activityCode,
    required String stage,
    required String clientUuid,
    required double latitude,
    required double longitude,
    required double gpsAccuracy,
    required DateTime capturedAt,
    required String deviceId,
    required String imagePath,
  }) async {
    final t = await token();
    final req = http.MultipartRequest('POST', Uri.parse('$kApiBase/geo/progress'));
    req.headers['Accept'] = 'application/json';
    req.headers['Authorization'] = 'Bearer $t';
    req.fields['activity_code'] = activityCode;
    req.fields['stage'] = stage;
    req.fields['client_uuid'] = clientUuid;
    req.fields['latitude'] = latitude.toStringAsFixed(7);
    req.fields['longitude'] = longitude.toStringAsFixed(7);
    req.fields['gps_accuracy'] = gpsAccuracy.toStringAsFixed(2);
    req.fields['captured_at'] = capturedAt.toUtc().toIso8601String();
    req.fields['device_id'] = deviceId;
    req.files.add(await http.MultipartFile.fromPath('image', imagePath));
    final streamed = await req.send().timeout(const Duration(seconds: 90));
    final res = await http.Response.fromStream(streamed);
    final data = await _decode(res);
    data['_http_status'] = res.statusCode;
    return data;
  }

  static Future<void> logout() async {
    try { await postJson('/auth/logout', {}); } catch (_) {}
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove('token');
    await prefs.remove('user');
  }
}

String newUuid() {
  final rnd = Random.secure();
  final now = DateTime.now().microsecondsSinceEpoch;
  final rand = List.generate(8, (_) => rnd.nextInt(256).toRadixString(16).padLeft(2, '0')).join();
  return 'gt-$now-$rand';
}

Future<String> deviceId() async {
  final prefs = await SharedPreferences.getInstance();
  var id = prefs.getString('device_id');
  if (id == null || id.isEmpty) {
    id = 'GEOTRACK-${DateTime.now().millisecondsSinceEpoch.toRadixString(36).toUpperCase()}';
    await prefs.setString('device_id', id);
  }
  return id;
}

String money(dynamic v) {
  final n = double.tryParse(v?.toString() ?? '0') ?? 0;
  final s = n.toStringAsFixed(0);
  // Indian digit grouping
  if (s.length <= 3) return '₹$s';
  final last3 = s.substring(s.length - 3);
  var rest = s.substring(0, s.length - 3);
  final buf = StringBuffer();
  while (rest.length > 2) {
    buf.write(',${rest.substring(rest.length - 2)}');
    rest = rest.substring(0, rest.length - 2);
  }
  return '₹$rest$buf,$last3';
}

class QueuedUpload {
  final String id;
  final String activityCode;
  final String activityName;
  final String stage;
  final String clientUuid;
  final double latitude;
  final double longitude;
  final double gpsAccuracy;
  final String capturedAt;
  final String deviceId;
  final String imagePath;
  final String? lastError;
  QueuedUpload({required this.id, required this.activityCode, required this.activityName, required this.stage, required this.clientUuid, required this.latitude, required this.longitude, required this.gpsAccuracy, required this.capturedAt, required this.deviceId, required this.imagePath, this.lastError});

  Map<String, dynamic> toMap() => {'id': id, 'activity_code': activityCode, 'activity_name': activityName, 'stage': stage, 'client_uuid': clientUuid, 'latitude': latitude, 'longitude': longitude, 'gps_accuracy': gpsAccuracy, 'captured_at': capturedAt, 'device_id': deviceId, 'image_path': imagePath, 'last_error': lastError};
  factory QueuedUpload.fromMap(Map<String, dynamic> m) => QueuedUpload(id: m['id'].toString(), activityCode: m['activity_code'], activityName: m['activity_name'] ?? '', stage: m['stage'], clientUuid: m['client_uuid'], latitude: (m['latitude'] as num).toDouble(), longitude: (m['longitude'] as num).toDouble(), gpsAccuracy: (m['gps_accuracy'] as num).toDouble(), capturedAt: m['captured_at'], deviceId: m['device_id'], imagePath: m['image_path'], lastError: m['last_error']);

  QueuedUpload copyWith({String? lastError}) => QueuedUpload(id: id, activityCode: activityCode, activityName: activityName, stage: stage, clientUuid: clientUuid, latitude: latitude, longitude: longitude, gpsAccuracy: gpsAccuracy, capturedAt: capturedAt, deviceId: deviceId, imagePath: imagePath, lastError: lastError);
}

class QueueStore {
  static const _key = 'geo_pending_queue';
  static Future<List<QueuedUpload>> load() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getStringList(_key) ?? [];
    return raw.map((e) => QueuedUpload.fromMap(jsonDecode(e) as Map<String, dynamic>)).toList();
  }
  static Future<void> save(List<QueuedUpload> items) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setStringList(_key, items.map((e) => jsonEncode(e.toMap())).toList());
  }
  static Future<void> add(QueuedUpload item) async { final items = await load(); items.add(item); await save(items); }
  static Future<void> remove(String id) async { final items = await load(); items.removeWhere((e) => e.id == id); await save(items); }
  static Future<void> replace(QueuedUpload item) async { final items = await load(); final i = items.indexWhere((e) => e.id == item.id); if (i >= 0) { items[i] = item; await save(items); } }
}

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const GeoTrackApp());
}

class GeoTrackApp extends StatefulWidget {
  const GeoTrackApp({super.key});
  @override
  State<GeoTrackApp> createState() => _GeoTrackAppState();
}

class _GeoTrackAppState extends State<GeoTrackApp> {
  bool _loading = true;
  Map<String, dynamic>? _user;

  @override
  void initState() {
    super.initState();
    _restore();
  }

  Future<void> _restore() async {
    final prefs = await SharedPreferences.getInstance();
    final token = prefs.getString('token');
    Map<String, dynamic>? user;
    if (token != null && token.isNotEmpty) {
      try {
        final raw = prefs.getString('user');
        if (raw != null) user = jsonDecode(raw) as Map<String, dynamic>;
        // Refresh user details and validate token.
        final me = await Api.get('/auth/me');
        user = me['user'] as Map<String, dynamic>;
        await prefs.setString('user', jsonEncode(user));
      } catch (_) {
        final status = user?['role'];
        if (status != 'gp_admin' && status != 'super_admin') {
          await prefs.remove('token');
          await prefs.remove('user');
          user = null;
        }
      }
    }
    if (user != null && user['role'] != 'gp_admin' && user['role'] != 'super_admin') {
      await prefs.remove('token');
      await prefs.remove('user');
      user = null;
    }
    if (mounted) setState(() { _user = user; _loading = false; });
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      debugShowCheckedModeBanner: false,
      title: 'GP-SMMS GeoTrack',
      theme: ThemeData(
        useMaterial3: true,
        colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF14532D), primary: const Color(0xFF14532D), secondary: const Color(0xFFC2410C)),
        scaffoldBackgroundColor: const Color(0xFFF8FAFC),
        appBarTheme: const AppBarTheme(backgroundColor: Color(0xFF14532D), foregroundColor: Colors.white, elevation: 0),
        inputDecorationTheme: InputDecorationTheme(filled: true, fillColor: Colors.white, border: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: const BorderSide(color: Color(0xFFCBD5E1))), enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: const BorderSide(color: Color(0xFFCBD5E1)))),
        cardTheme: CardThemeData(elevation: 0, color: Colors.white, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14), side: const BorderSide(color: Color(0xFFE2E8F0)))),
      ),
      home: _loading
          ? const Scaffold(body: Center(child: CircularProgressIndicator()))
          : _user == null
              ? LoginScreen(onLoggedIn: (u) => setState(() => _user = u))
              : HomeShell(user: _user!, onLoggedOut: () => setState(() => _user = null)),
    );
  }
}

class LoginScreen extends StatefulWidget {
  final ValueChanged<Map<String, dynamic>> onLoggedIn;
  const LoginScreen({super.key, required this.onLoggedIn});
  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _formKey = GlobalKey<FormState>();
  final _login = TextEditingController(text: 'gp.srirampur@wb.gov.in');
  final _password = TextEditingController();
  bool _busy = false;
  bool _obscure = true;
  String? _error;

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() { _busy = true; _error = null; });
    try {
      final data = await Api.login(_login.text, _password.text);
      final user = data['user'] as Map<String, dynamic>;
      final role = user['role']?.toString();
      if (role != 'gp_admin' && role != 'super_admin') {
        throw ApiException(403, 'This app is for Gram Panchayat field accounts only. Inspection officers must use GP-SMMS Inspection. Web administrators use the GP-SMMS web portal.');
      }
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString('token', data['token'].toString());
      await prefs.setString('user', jsonEncode(user));
      if (!mounted) return;
      widget.onLoggedIn(user);
    } catch (e) {
      setState(() => _error = e is ApiException ? e.message : 'Could not reach the server. Check the API address and internet connection.\n$e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const SizedBox(height: 12),
              Container(
                padding: const EdgeInsets.all(20),
                decoration: BoxDecoration(gradient: const LinearGradient(colors: [Color(0xFF0F3D23), Color(0xFF186242)]), borderRadius: BorderRadius.circular(20)),
                child: const Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [Icon(Icons.camera_alt_rounded, color: Color(0xFFFBBF24), size: 30), SizedBox(width: 10), Text('GP-SMMS GeoTrack', style: TextStyle(color: Colors.white, fontSize: 22, fontWeight: FontWeight.bold))]),
                  SizedBox(height: 10),
                  Text('Geo-tagged three-stage progress capture for Gram Panchayat field staff.', style: TextStyle(color: Color(0xFFD1FAE5), fontSize: 13, height: 1.4)),
                  SizedBox(height: 10),
                  Text('Government of West Bengal · Panchayats and Rural Development Department', style: TextStyle(color: Color(0xFFA7F3D0), fontSize: 11)),
                ]),
              ),
              const SizedBox(height: 22),
              if (_error != null) Container(margin: const EdgeInsets.only(bottom: 14), padding: const EdgeInsets.all(12), decoration: BoxDecoration(color: const Color(0xFFFEF2F2), borderRadius: BorderRadius.circular(10), border: Border.all(color: const Color(0xFFFECACA))), child: Text(_error!, style: const TextStyle(color: Color(0xFF991B1B), fontSize: 13))),
              Form(
                key: _formKey,
                child: Column(children: [
                  TextFormField(controller: _login, keyboardType: TextInputType.emailAddress, decoration: const InputDecoration(labelText: 'User ID / official email', prefixIcon: Icon(Icons.person_outline)), validator: (v) => (v == null || v.trim().isEmpty) ? 'Enter your user ID.' : null),
                  const SizedBox(height: 12),
                  TextFormField(controller: _password, obscureText: _obscure, decoration: InputDecoration(labelText: 'Password', prefixIcon: const Icon(Icons.lock_outline), suffixIcon: IconButton(icon: Icon(_obscure ? Icons.visibility_off : Icons.visibility), onPressed: () => setState(() => _obscure = !_obscure))), validator: (v) => (v == null || v.isEmpty) ? 'Enter your password.' : null, onFieldSubmitted: (_) => _submit()),
                ]),
              ),
              const SizedBox(height: 16),
              FilledButton(onPressed: _busy ? null : _submit, style: FilledButton.styleFrom(padding: const EdgeInsets.symmetric(vertical: 15), backgroundColor: const Color(0xFF14532D)), child: _busy ? const SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white)) : const Text('Sign in to GeoTrack', style: TextStyle(fontWeight: FontWeight.bold))),
              const SizedBox(height: 14),
              const Text('Sample test account: gp.srirampur@wb.gov.in / Wb@123456', textAlign: TextAlign.center, style: TextStyle(fontSize: 12, color: Color(0xFF64748B))),
              const SizedBox(height: 6),
              Container(padding: const EdgeInsets.all(12), decoration: BoxDecoration(color: const Color(0xFFFFFBEB), borderRadius: BorderRadius.circular(10), border: Border.all(color: const Color(0xFFFDE68A))), child: const Text('Development / test environment. All records are dummy data, not official Government of West Bengal records.', style: TextStyle(fontSize: 11, color: Color(0xFF92400E), height: 1.4))),
            ],
          ),
        ),
      ),
    );
  }
}

class HomeShell extends StatefulWidget {
  final Map<String, dynamic> user;
  final VoidCallback onLoggedOut;
  const HomeShell({super.key, required this.user, required this.onLoggedOut});
  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _tab = 0;
  bool _loading = true;
  String? _error;
  Map<String, dynamic> _dash = {};
  List<Map<String, dynamic>> _activities = [];
  List<QueuedUpload> _queue = [];
  bool _syncing = false;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  Future<void> _reload() async {
    setState(() { _loading = true; _error = null; });
    try {
      final results = await Future.wait([Api.get('/geo/dashboard'), Api.get('/geo/activities')]);
      final dash = results[0];
      final acts = (results[1]['data'] as List? ?? []).map((e) => Map<String, dynamic>.from(e as Map)).toList();
      final queue = await QueueStore.load();
      if (!mounted) return;
      setState(() { _dash = dash; _activities = acts; _queue = queue; _loading = false; });
    } catch (e) {
      if (!mounted) return;
      setState(() { _error = e is ApiException ? e.message : 'Could not load data. Check your connection.\n$e'; _loading = false; });
    }
  }

  Future<void> _syncQueue() async {
    if (_queue.isEmpty) { ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Nothing to sync.'))); return; }
    setState(() => _syncing = true);
    var ok = 0, failed = 0;
    for (final item in List<QueuedUpload>.from(_queue)) {
      if (!File(item.imagePath).existsSync()) {
        await QueueStore.remove(item.id);
        failed++;
        continue;
      }
      try {
        final res = await Api.uploadProgress(activityCode: item.activityCode, stage: item.stage, clientUuid: item.clientUuid, latitude: item.latitude, longitude: item.longitude, gpsAccuracy: item.gpsAccuracy, capturedAt: DateTime.parse(item.capturedAt), deviceId: item.deviceId, imagePath: item.imagePath);
        await QueueStore.remove(item.id);
        if ((res['duplicate'] == true) || res['_http_status'] == 200 || res['_http_status'] == 201) ok++;
      } on ApiException catch (e) {
        if (e.status == 422 || e.status == 403 || e.status == 404) {
          // Permanently rejected by server validation — remove from queue and report.
          await QueueStore.remove(item.id);
        } else {
          await QueueStore.replace(item.copyWith(lastError: e.message));
        }
        failed++;
      } catch (e) {
        failed++;
      }
    }
    final q = await QueueStore.load();
    if (!mounted) return;
    setState(() { _queue = q; _syncing = false; });
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Sync complete: $ok uploaded, $failed not uploaded.')));
    _reload();
  }

  Future<void> _logout() async {
    if (!(await showDialog<bool>(context: context, builder: (c) => AlertDialog(title: const Text('Sign out?'), content: const Text('Pending offline photographs stay on this device until you sign in again and sync.'), actions: [TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Cancel')), FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Sign out'))])) ?? false)) return;
    await Api.logout();
    widget.onLoggedOut();
  }

  @override
  Widget build(BuildContext context) {
    final user = widget.user;
    final title = _tab == 0 ? 'Dashboard' : _tab == 1 ? 'Work sites' : 'Pending sync (${_queue.length})';
    return Scaffold(
      appBar: AppBar(
        title: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text('GP-SMMS GeoTrack', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.bold)), Text('${user['name']} · ${user['office_name'] ?? ''}', style: const TextStyle(fontSize: 11, color: Color(0xFFD1FAE5)), overflow: TextOverflow.ellipsis)]),
        actions: [IconButton(onPressed: _reload, icon: const Icon(Icons.refresh), tooltip: 'Refresh'), IconButton(onPressed: _logout, icon: const Icon(Icons.logout), tooltip: 'Sign out')],
      ),
      body: _tab == 0
          ? _buildDashboard()
          : _tab == 1
              ? _buildActivities()
              : _buildQueue(),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tab,
        onDestinationSelected: (i) async { setState(() => _tab = i); if (i == 2) { final q = await QueueStore.load(); if (mounted) setState(() => _queue = q); } },
        destinations: [const NavigationDestination(icon: Icon(Icons.dashboard_outlined), selectedIcon: Icon(Icons.dashboard), label: 'Dashboard'), const NavigationDestination(icon: Icon(Icons.location_on_outlined), selectedIcon: Icon(Icons.location_on), label: 'Work sites'), NavigationDestination(icon: Badge(label: Text('${_queue.length}'), isLabelVisible: _queue.isNotEmpty, child: const Icon(Icons.cloud_upload_outlined)), selectedIcon: const Icon(Icons.cloud_upload), label: 'Sync')],
      ),
    );
  }

  Widget _buildDashboard() {
    if (_loading) return const Center(child: CircularProgressIndicator());
    if (_error != null) return Center(child: Padding(padding: const EdgeInsets.all(24), child: Column(mainAxisSize: MainAxisSize.min, children: [const Icon(Icons.cloud_off, size: 48, color: Color(0xFF94A3B8)), const SizedBox(height: 12), Text(_error!, textAlign: TextAlign.center, style: const TextStyle(color: Color(0xFF475569))), const SizedBox(height: 16), FilledButton(onPressed: _reload, child: const Text('Try again'))])));
    final gp = _dash['gp'] as Map<String, dynamic>? ?? {};
    final cards = [
      ['Assigned work sites', _dash['total_assigned'], Icons.location_on_outlined, const Color(0xFF14532D)],
      ['Fully completed (all 3 stages)', _dash['completed'], Icons.verified_outlined, const Color(0xFF0D9488)],
      ['Before stage pending', _dash['before_pending'], Icons.camera_outlined, const Color(0xFFB45309)],
      ['Ongoing stage pending', _dash['ongoing_pending'], Icons.construction_outlined, const Color(0xFF0369A1)],
      ['Completion stage pending', _dash['completion_pending'], Icons.flag_outlined, const Color(0xFF7C3AED)],
      ['Waiting offline on this device', _queue.length, Icons.cloud_upload_outlined, const Color(0xFFBE123C)],
    ];
    return RefreshIndicator(
      onRefresh: _reload,
      child: ListView(padding: const EdgeInsets.all(16), children: [
        Container(padding: const EdgeInsets.all(16), decoration: BoxDecoration(gradient: const LinearGradient(colors: [Color(0xFF0F3D23), Color(0xFF186242)]), borderRadius: BorderRadius.circular(16)), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('${gp['name'] ?? 'Gram Panchayat'} Gram Panchayat', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 18)),
          const SizedBox(height: 4),
          Text('GP code ${gp['code'] ?? '—'} · ${DateFormat('dd MMM yyyy, hh:mm a').format(DateTime.now())}', style: const TextStyle(color: Color(0xFFD1FAE5), fontSize: 11)),
          const SizedBox(height: 8),
          const Text('Capture real, camera-only photographs at the worksite for Before, Ongoing and Completed stages. GP-SMMS checks the distance from the worksite (geo-fence), GPS accuracy, capture time, stage order and duplicate uploads.', style: TextStyle(color: Color(0xFFE2F5EA), fontSize: 12, height: 1.4)),
        ])),
        const SizedBox(height: 14),
        GridView.count(shrinkWrap: true, physics: const NeverScrollableScrollPhysics(), crossAxisCount: 2, mainAxisSpacing: 10, crossAxisSpacing: 10, childAspectRatio: 1.25, children: cards.map((c) => Card(child: Padding(padding: const EdgeInsets.all(12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [Icon(c[2] as IconData, color: c[3] as Color, size: 22), Text('${c[1] ?? 0}', style: const TextStyle(fontSize: 26, fontWeight: FontWeight.bold, color: Color(0xFF0F172A))), Text(c[0] as String, style: const TextStyle(fontSize: 11.5, color: Color(0xFF64748B), height: 1.25))])))).toList()),
        if (_queue.isNotEmpty) Card(color: const Color(0xFFFFFBEB), child: ListTile(leading: const Icon(Icons.wifi_off, color: Color(0xFFB45309)), title: Text('${_queue.length} photograph(s) waiting to sync'), subtitle: const Text('Connect to the internet and sync from the Sync tab before leaving the area.', style: TextStyle(fontSize: 12)), trailing: TextButton(onPressed: _syncQueue, child: const Text('Sync now')))),
        const SizedBox(height: 8),
        const Text('Development / test environment. Data shown is sample data, not official Government of West Bengal records.', textAlign: TextAlign.center, style: TextStyle(fontSize: 10.5, color: Color(0xFF94A3B8))),
      ]),
    );
  }

  Widget _buildActivities() {
    if (_loading) return const Center(child: CircularProgressIndicator());
    if (_error != null) return Center(child: Padding(padding: const EdgeInsets.all(24), child: Text(_error!, textAlign: TextAlign.center)));
    if (_activities.isEmpty) return const Center(child: Padding(padding: EdgeInsets.all(24), child: Text('No work sites with an issued Work Order are assigned to you yet.', textAlign: TextAlign.center)));
    return RefreshIndicator(
      onRefresh: _reload,
      child: ListView.separated(
        padding: const EdgeInsets.all(14),
        itemCount: _activities.length,
        separatorBuilder: (_, __) => const SizedBox(height: 10),
        itemBuilder: (context, i) {
          final a = _activities[i];
          final done = (a['stages_done'] as List? ?? []).map((e) => e.toString()).toList();
          final next = a['next_stage']?.toString();
          return Card(child: InkWell(
            borderRadius: BorderRadius.circular(14),
            onTap: () async { await Navigator.push(context, MaterialPageRoute(builder: (_) => ActivityDetailScreen(activity: a))); _reload(); },
            child: Padding(padding: const EdgeInsets.all(14), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [Expanded(child: Text(a['activity_code']?.toString() ?? '', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: Color(0xFF14532D), fontFamily: 'monospace'))), if (next == null) const Chip(label: Text('All stages done', style: TextStyle(fontSize: 10)), backgroundColor: Color(0xFFCCFBF1), visualDensity: VisualDensity.compact) else Chip(label: Text('Next: $next', style: const TextStyle(fontSize: 10, fontWeight: FontWeight.bold)), backgroundColor: const Color(0xFFFFEDD5), visualDensity: VisualDensity.compact)]),
              const SizedBox(height: 4),
              Text(a['name']?.toString() ?? '', style: const TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: Color(0xFF0F172A), height: 1.3)),
              const SizedBox(height: 6),
              Text('${a['location'] ?? 'Location not recorded'} · ${money(a['estimated_amount'])} · WO ${a['work_order_number'] ?? '—'}', style: const TextStyle(fontSize: 11.5, color: Color(0xFF64748B))),
              const SizedBox(height: 10),
              Row(children: kStages.map((s) { final ok = done.contains(s); return Expanded(child: Container(margin: EdgeInsets.only(right: s == 'Completed' ? 0 : 6), padding: const EdgeInsets.symmetric(vertical: 6), decoration: BoxDecoration(color: ok ? const Color(0xFFDCFCE7) : const Color(0xFFF1F5F9), borderRadius: BorderRadius.circular(8)), child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [Icon(ok ? Icons.check_circle : Icons.radio_button_unchecked, size: 13, color: ok ? const Color(0xFF15803D) : const Color(0xFF94A3B8)), const SizedBox(width: 3), Text(s, style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w600, color: ok ? const Color(0xFF166534) : const Color(0xFF64748B)))]))); }).toList()),
            ])),
          ));
        },
      ),
    );
  }

  Widget _buildQueue() {
    if (_queue.isEmpty) return const Center(child: Padding(padding: EdgeInsets.all(28), child: Column(mainAxisSize: MainAxisSize.min, children: [Icon(Icons.cloud_done_outlined, size: 56, color: Color(0xFF15803D)), SizedBox(height: 12), Text('All photographs are synced', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16)), SizedBox(height: 6), Text('Offline captures appear here. GeoTrack retries them with the same client UUID, so a retry never creates a duplicate record.', textAlign: TextAlign.center, style: TextStyle(fontSize: 12.5, color: Color(0xFF64748B)))])));
    return Column(children: [
      Padding(padding: const EdgeInsets.fromLTRB(14, 12, 14, 4), child: Row(children: [Expanded(child: Text('${_queue.length} photograph(s) waiting to upload', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13))), FilledButton.icon(onPressed: _syncing ? null : _syncQueue, icon: _syncing ? const SizedBox(width: 14, height: 14, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white)) : const Icon(Icons.sync), label: Text(_syncing ? 'Syncing…' : 'Sync all'))])),
      Expanded(child: ListView.separated(padding: const EdgeInsets.all(14), itemCount: _queue.length, separatorBuilder: (_, __) => const SizedBox(height: 8), itemBuilder: (c, i) { final q = _queue[i]; return Card(child: ListTile(leading: ClipRRect(borderRadius: BorderRadius.circular(8), child: File(q.imagePath).existsSync() ? Image.file(File(q.imagePath), width: 52, height: 52, fit: BoxFit.cover) : Container(width: 52, height: 52, color: const Color(0xFFF1F5F9), child: const Icon(Icons.broken_image))), title: Text('${q.stage} · ${q.activityCode}', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13)), subtitle: Text('${q.activityName}\nCaptured ${DateFormat('dd MMM, hh:mm a').format(DateTime.parse(q.capturedAt).toLocal())}${q.lastError != null ? '\nLast error: ${q.lastError}' : ''}', style: const TextStyle(fontSize: 11)), isThreeLine: true, trailing: IconButton(icon: const Icon(Icons.delete_outline, color: Color(0xFFB91C1C)), onPressed: () async { await QueueStore.remove(q.id); setState(() => _queue.removeAt(i)); }))); })),
    ]);
  }
}

class ActivityDetailScreen extends StatefulWidget {
  final Map<String, dynamic> activity;
  const ActivityDetailScreen({super.key, required this.activity});
  @override
  State<ActivityDetailScreen> createState() => _ActivityDetailScreenState();
}

class _ActivityDetailScreenState extends State<ActivityDetailScreen> {
  bool _loading = true;
  String? _error;
  bool _busy = false;
  Map<String, dynamic> _activity = {};
  List<Map<String, dynamic>> _history = [];

  @override
  void initState() {
    super.initState();
    _activity = Map<String, dynamic>.from(widget.activity);
    _load();
  }

  Future<void> _load() async {
    setState(() { _loading = true; _error = null; });
    try {
      final res = await Api.get('/geo/activities/${_activity['id']}/history');
      final acts = await Api.get('/geo/activities');
      final list = (acts['data'] as List? ?? []).map((e) => Map<String, dynamic>.from(e as Map)).toList();
      final fresh = list.firstWhere((e) => e['id'] == _activity['id'], orElse: () => _activity);
      if (!mounted) return;
      setState(() { _activity = fresh; _history = (res['data'] as List? ?? []).map((e) => Map<String, dynamic>.from(e as Map)).toList(); _loading = false; });
    } catch (e) {
      if (!mounted) return;
      setState(() { _error = e is ApiException ? e.message : 'Could not load work site details.\n$e'; _loading = false; });
    }
  }

  Future<void> _capture() async {
    final stage = _activity['next_stage']?.toString();
    if (stage == null) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('All three stages are already completed for this work.')));
      return;
    }
    if (!(await showDialog<bool>(context: context, builder: (c) => AlertDialog(title: Text('Capture “$stage” photograph'), content: const Text('Stand at the worksite. GeoTrack will use your current GPS position and open the camera. Use only the camera — gallery images are not allowed.\n\nDistance, GPS accuracy, capture time and stage order are checked by the backend.'), actions: [TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Cancel')), FilledButton(onPressed: () => Navigator.pop(c, true), child: Text('Open camera'))])) ?? false)) return;
    setState(() => _busy = true);
    try {
      final serviceEnabled = await Geolocator.isLocationServiceEnabled();
      if (!serviceEnabled) throw 'Location services (GPS) are turned off. Turn on GPS and try again.';
      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) permission = await Geolocator.requestPermission();
      if (permission == LocationPermission.denied || permission == LocationPermission.deniedForever) throw 'Location permission is required to geo-tag the photograph.';
      final pos = await Geolocator.getCurrentPosition(desiredAccuracy: LocationAccuracy.high, timeLimit: const Duration(seconds: 25));
      if (pos.accuracy > 100) throw 'GPS accuracy is ±${pos.accuracy.toStringAsFixed(0)} m. Move to an open area and try again (maximum allowed is 100 m).';
      final XFile? photo = await ImagePicker().pickImage(source: ImageSource.camera, preferredCameraDevice: CameraDevice.rear, maxWidth: 1600, imageQuality: 75);
      if (photo == null) { if (mounted) setState(() => _busy = false); return; }
      final capturedAt = DateTime.now();
      final uuid = newUuid();
      final devId = await deviceId();
      try {
        final res = await Api.uploadProgress(activityCode: _activity['activity_code'], stage: stage, clientUuid: uuid, latitude: pos.latitude, longitude: pos.longitude, gpsAccuracy: pos.accuracy, capturedAt: capturedAt, deviceId: devId, imagePath: photo.path);
        final dup = res['duplicate'] == true;
        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(backgroundColor: const Color(0xFF166534), content: Text(dup ? 'This photograph was already uploaded. No duplicate was created.' : 'Uploaded successfully. Server ${res['message'] ?? 'verified'}')));
        try { await File(photo.path).delete(); } catch (_) {}
      } on ApiException catch (e) {
        if (e.status == 422 || e.status == 403 || e.status == 404) {
          try { await File(photo.path).delete(); } catch (_) {}
          if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(backgroundColor: const Color(0xFFB91C1C), content: Text('Not accepted: ${e.message}')));
        } else {
          await QueueStore.add(QueuedUpload(id: uuid, activityCode: _activity['activity_code'], activityName: _activity['name'] ?? '', stage: stage, clientUuid: uuid, latitude: pos.latitude, longitude: pos.longitude, gpsAccuracy: pos.accuracy, capturedAt: capturedAt.toUtc().toIso8601String(), deviceId: devId, imagePath: photo.path));
          if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(backgroundColor: Color(0xFFB45309), content: Text('Saved offline. It will upload from the Sync tab when the server is reachable.')));
        }
      } catch (_) {
        await QueueStore.add(QueuedUpload(id: uuid, activityCode: _activity['activity_code'], activityName: _activity['name'] ?? '', stage: stage, clientUuid: uuid, latitude: pos.latitude, longitude: pos.longitude, gpsAccuracy: pos.accuracy, capturedAt: capturedAt.toUtc().toIso8601String(), deviceId: devId, imagePath: photo.path));
        if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(backgroundColor: Color(0xFFB45309), content: Text('No network. Saved offline — sync from the Sync tab later.')));
      }
      await _load();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(backgroundColor: const Color(0xFFB91C1C), content: Text('Capture failed: $e')));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final a = _activity;
    final next = a['next_stage']?.toString();
    final done = (a['stages_done'] as List? ?? []).map((e) => e.toString()).toList();
    return Scaffold(
      appBar: AppBar(title: Text(a['activity_code']?.toString() ?? 'Work site', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold))),
      body: _loading && _history.isEmpty
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: _load,
              child: ListView(padding: const EdgeInsets.all(14), children: [
                Card(child: Padding(padding: const EdgeInsets.all(14), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(a['name']?.toString() ?? '', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold, height: 1.3)),
                  const SizedBox(height: 8),
                  Text('${a['gp_name'] ?? ''} GP · ${a['block_name'] ?? ''} Block · ${a['fy_name'] ?? ''}', style: const TextStyle(fontSize: 12, color: Color(0xFF64748B))),
                  const SizedBox(height: 4),
                  Text('Work Order: ${a['work_order_number'] ?? '—'} · Estimate ${money(a['estimated_amount'])}', style: const TextStyle(fontSize: 12, color: Color(0xFF64748B))),
                  const SizedBox(height: 4),
                  Row(children: [const Icon(Icons.location_on_outlined, size: 15, color: Color(0xFFC2410C)), const SizedBox(width: 4), Expanded(child: Text('${a['location'] ?? 'Location not recorded'}${a['latitude'] != null && a['longitude'] != null ? ' · ${double.tryParse(a['latitude'].toString())?.toStringAsFixed(5)}, ${double.tryParse(a['longitude'].toString())?.toStringAsFixed(5)}' : ''}', style: const TextStyle(fontSize: 11.5, color: Color(0xFF475569))))]),
                  const SizedBox(height: 10),
                  Wrap(spacing: 6, children: kStages.map((s) { final ok = done.contains(s); return Chip(avatar: Icon(ok ? Icons.check_circle : Icons.radio_button_unchecked, size: 15, color: ok ? const Color(0xFF15803D) : const Color(0xFF94A3B8)), label: Text(s, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: ok ? const Color(0xFF166534) : const Color(0xFF64748B))), backgroundColor: ok ? const Color(0xFFDCFCE7) : const Color(0xFFF1F5F9), visualDensity: VisualDensity.compact); }).toList()),
                ]))),
                const SizedBox(height: 12),
                FilledButton.icon(onPressed: (_busy || next == null) ? null : _capture, style: FilledButton.styleFrom(padding: const EdgeInsets.symmetric(vertical: 15), backgroundColor: const Color(0xFF14532D)), icon: _busy ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white)) : Icon(next == null ? Icons.verified : Icons.camera_alt), label: Text(_busy ? 'Capturing and uploading…' : next == null ? 'All stages captured' : 'Capture “$next” photograph with GPS')),
                if (_error != null) Padding(padding: const EdgeInsets.only(top: 10), child: Text(_error!, style: const TextStyle(color: Color(0xFFB91C1C), fontSize: 12))),
                const SizedBox(height: 16),
                const Text('Uploaded progress records', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14)),
                const SizedBox(height: 8),
                if (_history.isEmpty) const Padding(padding: EdgeInsets.symmetric(vertical: 20), child: Text('No photographs uploaded yet for this work.', textAlign: TextAlign.center, style: TextStyle(color: Color(0xFF64748B), fontSize: 12.5))),
                ..._history.map((p) {
                  final imgs = (p['images'] as List? ?? []);
                  final verified = p['is_verified'] == 1 || p['is_verified'] == true;
                  return Card(margin: const EdgeInsets.only(bottom: 10), child: Padding(padding: const EdgeInsets.all(12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [Text(p['stage']?.toString() ?? '', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 14)), const SizedBox(width: 8), Container(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2), decoration: BoxDecoration(color: verified ? const Color(0xFFDCFCE7) : const Color(0xFFFEF3C7), borderRadius: BorderRadius.circular(20)), child: Text(p['status']?.toString() ?? '', style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.bold, color: verified ? const Color(0xFF166534) : const Color(0xFF92400E)))), const Spacer(), if (p['is_public'] == 1 || p['is_public'] == true) const Text('Public', style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.bold, color: Color(0xFF14532D)))]),
                    const SizedBox(height: 8),
                    if (imgs.isNotEmpty) SizedBox(height: 110, child: ListView.separated(scrollDirection: Axis.horizontal, itemCount: imgs.length, separatorBuilder: (_, __) => const SizedBox(width: 6), itemBuilder: (c, i) { final path = (imgs[i]['file_path'] ?? '').toString().replaceAll('\\', '/'); return ClipRRect(borderRadius: BorderRadius.circular(10), child: Image.network('$kApiBase/../$path', height: 110, width: 150, fit: BoxFit.cover, errorBuilder: (_, __, ___) => Container(width: 150, height: 110, color: const Color(0xFFF1F5F9), child: const Icon(Icons.image_outlined, color: Color(0xFF94A3B8))))); })),
                    const SizedBox(height: 8),
                    Text('Captured ${DateFormat('dd MMM yyyy, hh:mm a').format(DateTime.parse(p['captured_at'].toString()).toLocal())}', style: const TextStyle(fontSize: 11.5, color: Color(0xFF64748B))),
                    if (p['verified_latitude'] != null) Text('GPS ${double.tryParse(p['verified_latitude'].toString())?.toStringAsFixed(5)}, ${double.tryParse(p['verified_longitude'].toString())?.toStringAsFixed(5)} · accuracy ±${double.tryParse(p['gps_accuracy']?.toString() ?? '0')?.toStringAsFixed(0)} m${p['distance_from_site_m'] != null ? ' · ${double.tryParse(p['distance_from_site_m'].toString())?.toStringAsFixed(0)} m from worksite' : ''}', style: const TextStyle(fontSize: 11.5, color: Color(0xFF64748B))),
                    if (p['review_remarks'] != null && p['review_remarks'].toString().isNotEmpty) Padding(padding: const EdgeInsets.only(top: 4), child: Text('Review remarks: ${p['review_remarks']}', style: const TextStyle(fontSize: 11.5, color: Color(0xFF92400E)))),
                  ])));
                }),
                const SizedBox(height: 18),
                const Text('Development / test environment · sample data only', textAlign: TextAlign.center, style: TextStyle(fontSize: 10.5, color: Color(0xFF94A3B8))),
              ]),
            ),
    );
  }
}
