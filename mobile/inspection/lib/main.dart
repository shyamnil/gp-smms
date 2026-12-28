// GP-SMMS Inspection
// Android app for assigned inspection officers (role: inspection_user).
// Workflow: sign in -> see assigned requests -> accept -> navigate to worksite ->
// start inspection with GPS -> record observations, result and recommendation ->
// optionally attach up to 3 camera photographs -> submit (online or queued offline).
//
// Build-time API endpoint:
//   flutter run --dart-define=API_BASE_URL=http://10.0.2.2:8000/api

import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import 'package:http/http.dart' as http;
import 'package:image_picker/image_picker.dart';
import 'package:intl/intl.dart';
import 'package:shared_preferences/shared_preferences.dart';

const String kApiBase = String.fromEnvironment('API_BASE_URL', defaultValue: 'http://10.0.2.2:8000/api');
String get kHostRoot => kApiBase.endsWith('/api') ? kApiBase.substring(0, kApiBase.length - 4) : kApiBase;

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

  static Map<String, String> get _headers => {'Accept': 'application/json'};

  static Future<Map<String, dynamic>> login(String login, String password) async {
    final res = await http
        .post(Uri.parse('$kApiBase/auth/login'), headers: {..._headers, 'Content-Type': 'application/json'}, body: jsonEncode({'login': login.trim(), 'password': password, 'device_name': 'GP-SMMS-Inspection'}))
        .timeout(const Duration(seconds: 30));
    return _decode(res);
  }

  static Future<Map<String, dynamic>> get(String path) async {
    final t = await token();
    final res = await http.get(Uri.parse('$kApiBase$path'), headers: {..._headers, 'Authorization': 'Bearer $t'}).timeout(const Duration(seconds: 30));
    return _decode(res);
  }

  static Future<Map<String, dynamic>> postJson(String path, Map<String, dynamic> body) async {
    final t = await token();
    final res = await http.post(Uri.parse('$kApiBase$path'), headers: {..._headers, 'Content-Type': 'application/json', 'Authorization': 'Bearer $t'}, body: jsonEncode(body)).timeout(const Duration(seconds: 30));
    return _decode(res);
  }

  static Future<Map<String, dynamic>> postEmpty(String path) async {
    final t = await token();
    final res = await http.post(Uri.parse('$kApiBase$path'), headers: {..._headers, 'Authorization': 'Bearer $t'}).timeout(const Duration(seconds: 30));
    return _decode(res);
  }

  static Future<Map<String, dynamic>> submitReport({required int id, required Map<String, String> fields, required List<String> imagePaths}) async {
    final t = await token();
    final req = http.MultipartRequest('POST', Uri.parse('$kApiBase/mobile/inspections/$id/submit'));
    req.headers['Accept'] = 'application/json';
    req.headers['Authorization'] = 'Bearer $t';
    req.fields.addAll(fields);
    for (final p in imagePaths) {
      if (File(p).existsSync()) req.files.add(await http.MultipartFile.fromPath('images[]', p));
    }
    final streamed = await req.send().timeout(const Duration(seconds: 120));
    final res = await http.Response.fromStream(streamed);
    return _decode(res);
  }

  static Future<void> logout() async {
    try { await postEmpty('/auth/logout'); } catch (_) {}
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove('token');
    await prefs.remove('user');
  }
}

/* ------------------------- Offline pending submission ------------------------- */
class PendingReport {
  final int inspectionId;
  final String requestNumber;
  final String activityName;
  final String inspectionDate;
  final double latitude;
  final double longitude;
  final double gpsAccuracy;
  final String result;
  final String recommendation;
  final String observations;
  final String remarks;
  final List<String> imagePaths;
  final String savedAt;
  PendingReport({required this.inspectionId, required this.requestNumber, required this.activityName, required this.inspectionDate, required this.latitude, required this.longitude, required this.gpsAccuracy, required this.result, required this.recommendation, required this.observations, required this.remarks, required this.imagePaths, required this.savedAt});

  Map<String, dynamic> toMap() => {'inspection_id': inspectionId, 'request_number': requestNumber, 'activity_name': activityName, 'inspection_date': inspectionDate, 'latitude': latitude, 'longitude': longitude, 'gps_accuracy': gpsAccuracy, 'result': result, 'recommendation': recommendation, 'observations': observations, 'remarks': remarks, 'image_paths': imagePaths, 'saved_at': savedAt};
  factory PendingReport.fromMap(Map<String, dynamic> m) => PendingReport(inspectionId: (m['inspection_id'] as num).toInt(), requestNumber: m['request_number']?.toString() ?? '', activityName: m['activity_name']?.toString() ?? '', inspectionDate: m['inspection_date'].toString(), latitude: (m['latitude'] as num).toDouble(), longitude: (m['longitude'] as num).toDouble(), gpsAccuracy: (m['gps_accuracy'] as num).toDouble(), result: m['result'].toString(), recommendation: m['recommendation'].toString(), observations: m['observations'].toString(), remarks: m['remarks']?.toString() ?? '', imagePaths: (m['image_paths'] as List? ?? []).map((e) => e.toString()).toList(), savedAt: m['saved_at'].toString());
  Map<String, String> get fields => {'inspection_date': inspectionDate, 'latitude': latitude.toStringAsFixed(7), 'longitude': longitude.toStringAsFixed(7), 'gps_accuracy': gpsAccuracy.toStringAsFixed(2), 'result': result, 'recommendation': recommendation, 'observations': observations, 'remarks': remarks};
}

class PendingStore {
  static const _key = 'insp_pending_reports';
  static Future<List<PendingReport>> load() async { final p = await SharedPreferences.getInstance(); return (p.getStringList(_key) ?? []).map((e) => PendingReport.fromMap(jsonDecode(e) as Map<String, dynamic>)).toList(); }
  static Future<void> save(List<PendingReport> items) async { final p = await SharedPreferences.getInstance(); await p.setStringList(_key, items.map((e) => jsonEncode(e.toMap())).toList()); }
  static Future<void> put(PendingReport item) async { final items = await load(); items.removeWhere((e) => e.inspectionId == item.inspectionId); items.add(item); await save(items); }
  static Future<void> remove(int inspectionId) async { final items = await load(); items.removeWhere((e) => e.inspectionId == inspectionId); await save(items); }
}

String today() => DateFormat('yyyy-MM-dd').format(DateTime.now());

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const InspectionApp());
}

class InspectionApp extends StatefulWidget {
  const InspectionApp({super.key});
  @override
  State<InspectionApp> createState() => _InspectionAppState();
}

class _InspectionAppState extends State<InspectionApp> {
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
        final me = await Api.get('/auth/me');
        user = me['user'] as Map<String, dynamic>;
        await prefs.setString('user', jsonEncode(user));
      } catch (_) {
        if (user != null && user['role'] != 'inspection_user') user = null;
        if (user == null) { await prefs.remove('token'); await prefs.remove('user'); }
      }
    }
    if (user != null && user['role'] != 'inspection_user') { await prefs.remove('token'); await prefs.remove('user'); user = null; }
    if (mounted) setState(() { _user = user; _loading = false; });
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      debugShowCheckedModeBanner: false,
      title: 'GP-SMMS Inspection',
      theme: ThemeData(
        useMaterial3: true,
        colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF14532D), primary: const Color(0xFF14532D), secondary: const Color(0xFFC2410C)),
        scaffoldBackgroundColor: const Color(0xFFF8FAFC),
        appBarTheme: const AppBarTheme(backgroundColor: Color(0xFF14532D), foregroundColor: Colors.white, elevation: 0),
        inputDecorationTheme: InputDecorationTheme(filled: true, fillColor: Colors.white, border: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: const BorderSide(color: Color(0xFFCBD5E1))), enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: const BorderSide(color: Color(0xFFCBD5E1)))),
        cardTheme: CardThemeData(elevation: 0, color: Colors.white, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14), side: const BorderSide(color: Color(0xFFE2E8F0)))),
      ),
      home: _loading ? const Scaffold(body: Center(child: CircularProgressIndicator())) : _user == null ? LoginScreen(onLoggedIn: (u) => setState(() => _user = u)) : HomeShell(user: _user!, onLoggedOut: () => setState(() => _user = null)),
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
  final _login = TextEditingController(text: 'inspector.sd.tamluk@wb.gov.in');
  final _password = TextEditingController();
  bool _busy = false, _obscure = true;
  String? _error;

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() { _busy = true; _error = null; });
    try {
      final data = await Api.login(_login.text, _password.text);
      final user = data['user'] as Map<String, dynamic>;
      if (user['role']?.toString() != 'inspection_user') throw ApiException(403, 'This app is only for assigned inspection officers. GP staff must use GP-SMMS GeoTrack; administrators use the web portal.');
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString('token', data['token'].toString());
      await prefs.setString('user', jsonEncode(user));
      if (!mounted) return;
      widget.onLoggedIn(user);
    } catch (e) {
      setState(() => _error = e is ApiException ? e.message : 'Could not reach the server. Check the API address and internet connection.\n$e');
    } finally { if (mounted) setState(() => _busy = false); }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(body: SafeArea(child: SingleChildScrollView(padding: const EdgeInsets.all(20), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      const SizedBox(height: 12),
      Container(padding: const EdgeInsets.all(20), decoration: BoxDecoration(gradient: const LinearGradient(colors: [Color(0xFF0F3D23), Color(0xFF186242)]), borderRadius: BorderRadius.circular(20)), child: const Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [Icon(Icons.fact_check_rounded, color: Color(0xFFFBBF24), size: 30), SizedBox(width: 10), Expanded(child: Text('GP-SMMS Inspection', style: TextStyle(color: Colors.white, fontSize: 22, fontWeight: FontWeight.bold)))]),
        SizedBox(height: 10),
        Text('Accept assigned inspections, verify worksites with GPS and submit inspection reports.', style: TextStyle(color: Color(0xFFD1FAE5), fontSize: 13, height: 1.4)),
        SizedBox(height: 10),
        Text('Government of West Bengal · Panchayats and Rural Development Department', style: TextStyle(color: Color(0xFFA7F3D0), fontSize: 11)),
      ])),
      const SizedBox(height: 22),
      if (_error != null) Container(margin: const EdgeInsets.only(bottom: 14), padding: const EdgeInsets.all(12), decoration: BoxDecoration(color: const Color(0xFFFEF2F2), borderRadius: BorderRadius.circular(10), border: Border.all(color: const Color(0xFFFECACA))), child: Text(_error!, style: const TextStyle(color: Color(0xFF991B1B), fontSize: 13))),
      Form(key: _formKey, child: Column(children: [
        TextFormField(controller: _login, keyboardType: TextInputType.emailAddress, decoration: const InputDecoration(labelText: 'Officer ID / official email', prefixIcon: Icon(Icons.person_outline)), validator: (v) => (v == null || v.trim().isEmpty) ? 'Enter your user ID.' : null),
        const SizedBox(height: 12),
        TextFormField(controller: _password, obscureText: _obscure, decoration: InputDecoration(labelText: 'Password', prefixIcon: const Icon(Icons.lock_outline), suffixIcon: IconButton(icon: Icon(_obscure ? Icons.visibility_off : Icons.visibility), onPressed: () => setState(() => _obscure = !_obscure))), validator: (v) => (v == null || v.isEmpty) ? 'Enter your password.' : null, onFieldSubmitted: (_) => _submit()),
      ])),
      const SizedBox(height: 16),
      FilledButton(onPressed: _busy ? null : _submit, style: FilledButton.styleFrom(padding: const EdgeInsets.symmetric(vertical: 15), backgroundColor: const Color(0xFF14532D)), child: _busy ? const SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white)) : const Text('Sign in to Inspection', style: TextStyle(fontWeight: FontWeight.bold))),
      const SizedBox(height: 14),
      const Text('Sample test accounts: inspector.sd.tamluk@wb.gov.in · inspector.block.tamluk@wb.gov.in · inspector.sd.arambagh@wb.gov.in · inspector.block.arambagh@wb.gov.in (password Wb@123456)', textAlign: TextAlign.center, style: TextStyle(fontSize: 11.5, color: Color(0xFF64748B))),
      const SizedBox(height: 10),
      Container(padding: const EdgeInsets.all(12), decoration: BoxDecoration(color: const Color(0xFFFFFBEB), borderRadius: BorderRadius.circular(10), border: Border.all(color: const Color(0xFFFDE68A))), child: const Text('Development / test environment. All records are dummy data, not official Government of West Bengal records.', style: TextStyle(fontSize: 11, color: Color(0xFF92400E), height: 1.4))),
    ]))));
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
  bool _loading = true, _syncing = false;
  String? _error;
  String _filter = '';
  Map<String, dynamic> _dash = {};
  List<Map<String, dynamic>> _items = [];
  List<PendingReport> _pending = [];

  @override
  void initState() { super.initState(); _reload(); }

  Future<void> _reload() async {
    setState(() { _loading = true; _error = null; });
    try {
      final results = await Future.wait([Api.get('/mobile/dashboard'), Api.get('/mobile/inspections${_filter.isEmpty ? '' : '?status=${Uri.encodeQueryComponent(_filter)}'}')]);
      final pending = await PendingStore.load();
      if (!mounted) return;
      setState(() { _dash = results[0]; _items = (results[1]['data'] as List? ?? []).map((e) => Map<String, dynamic>.from(e as Map)).toList(); _pending = pending; _loading = false; });
    } catch (e) {
      if (!mounted) return;
      setState(() { _error = e is ApiException ? e.message : 'Could not load data. Check your connection.\n$e'; _loading = false; });
    }
  }

  Future<void> _syncPending() async {
    if (_pending.isEmpty) { _snack('No offline reports are waiting.'); return; }
    setState(() => _syncing = true);
    var ok = 0, failed = 0;
    for (final p in List<PendingReport>.from(_pending)) {
      try {
        await Api.submitReport(id: p.inspectionId, fields: p.fields, imagePaths: p.imagePaths);
        await PendingStore.remove(p.inspectionId);
        for (final img in p.imagePaths) { try { await File(img).delete(); } catch (_) {} }
        ok++;
      } on ApiException catch (e) {
        if (e.status == 422 || e.status == 403 || e.status == 404) { await PendingStore.remove(p.inspectionId); }
        failed++;
        _snack('${p.requestNumber}: ${e.message}');
      } catch (_) { failed++; }
    }
    final pending = await PendingStore.load();
    if (!mounted) return;
    setState(() { _pending = pending; _syncing = false; });
    _snack('Sync complete: $ok submitted, $failed not submitted.');
    _reload();
  }

  void _snack(String msg) { if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(msg))); }

  Future<void> _logout() async {
    final yes = await showDialog<bool>(context: context, builder: (c) => AlertDialog(title: const Text('Sign out?'), content: const Text('Offline reports waiting on this device will stay until you sign in again and sync.'), actions: [TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Cancel')), FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Sign out'))]));
    if (yes != true) return;
    await Api.logout();
    widget.onLoggedOut();
  }

  Color _statusColor(String s) {
    if (s == 'Approved') return const Color(0xFF15803D);
    if (s == 'Rejected') return const Color(0xFFB91C1C);
    if (s == 'Completed' || s == 'Returned') return const Color(0xFFB45309);
    if (s == 'Pending Assignment') return const Color(0xFF64748B);
    return const Color(0xFF0369A1);
  }

  @override
  Widget build(BuildContext context) {
    final u = widget.user;
    return Scaffold(
      appBar: AppBar(
        title: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [const Text('GP-SMMS Inspection', style: TextStyle(fontSize: 17, fontWeight: FontWeight.bold)), Text('${u['name']} · ${u['designation'] ?? u['office_name'] ?? ''}', style: const TextStyle(fontSize: 11, color: Color(0xFFD1FAE5)), overflow: TextOverflow.ellipsis)]),
        actions: [IconButton(onPressed: _reload, icon: const Icon(Icons.refresh), tooltip: 'Refresh'), IconButton(onPressed: _logout, icon: const Icon(Icons.logout), tooltip: 'Sign out')],
      ),
      body: _tab == 0 ? _buildDashboard() : _buildList(),
      bottomNavigationBar: NavigationBar(selectedIndex: _tab, onDestinationSelected: (i) async { setState(() => _tab = i); if (i == 0) { final p = await PendingStore.load(); if (mounted) setState(() => _pending = p); } }, destinations: [NavigationDestination(icon: Badge(label: Text('${_pending.length}'), isLabelVisible: _pending.isNotEmpty, child: const Icon(Icons.dashboard_outlined)), selectedIcon: const Icon(Icons.dashboard), label: 'Dashboard'), const NavigationDestination(icon: Icon(Icons.assignment_outlined), selectedIcon: Icon(Icons.assignment), label: 'Inspections')]),
    );
  }

  Widget _buildDashboard() {
    if (_loading) return const Center(child: CircularProgressIndicator());
    if (_error != null) return Center(child: Padding(padding: const EdgeInsets.all(24), child: Column(mainAxisSize: MainAxisSize.min, children: [const Icon(Icons.cloud_off, size: 48, color: Color(0xFF94A3B8)), const SizedBox(height: 12), Text(_error!, textAlign: TextAlign.center, style: const TextStyle(color: Color(0xFF475569))), const SizedBox(height: 16), FilledButton(onPressed: _reload, child: const Text('Try again'))])));
    final cards = [
      ['New assignments to accept', _dash['new'], Icons.mark_email_unread_outlined, const Color(0xFFB45309)],
      ['Accepted / in progress', _dash['pending'], Icons.engineering_outlined, const Color(0xFF0369A1)],
      ['Accepted total', _dash['accepted'], Icons.how_to_reg_outlined, const Color(0xFF14532D)],
      ['Reports submitted / approved', _dash['completed'], Icons.verified_outlined, const Color(0xFF0D9488)],
      ['Returned for correction', _dash['returned'], Icons.assignment_return_outlined, const Color(0xFFBE123C)],
      ['Offline reports on this device', _pending.length, Icons.cloud_upload_outlined, const Color(0xFF7C3AED)],
    ];
    return RefreshIndicator(onRefresh: _reload, child: ListView(padding: const EdgeInsets.all(16), children: [
      Container(padding: const EdgeInsets.all(16), decoration: BoxDecoration(gradient: const LinearGradient(colors: [Color(0xFF0F3D23), Color(0xFF186242)]), borderRadius: BorderRadius.circular(16)), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Text('Field inspection work', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 18)),
        const SizedBox(height: 4),
        Text('${_dash['officer']?['name'] ?? widget.user['name']} · ${DateFormat('dd MMM yyyy, hh:mm a').format(DateTime.now())}', style: const TextStyle(color: Color(0xFFD1FAE5), fontSize: 11)),
        const SizedBox(height: 8),
        const Text('Open an assigned request, accept it, then start the inspection within 1 km of the worksite. Your GPS position, date, observations, result and recommendation are sent to the GP-SMMS backend. Submit the report so the competent authority can review it.', style: TextStyle(color: Color(0xFFE2F5EA), fontSize: 12, height: 1.4)),
      ])),
      const SizedBox(height: 14),
      GridView.count(shrinkWrap: true, physics: const NeverScrollableScrollPhysics(), crossAxisCount: 2, mainAxisSpacing: 10, crossAxisSpacing: 10, childAspectRatio: 1.25, children: cards.map((c) => Card(child: Padding(padding: const EdgeInsets.all(12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [Icon(c[2] as IconData, color: c[3] as Color, size: 22), Text('${c[1] ?? 0}', style: const TextStyle(fontSize: 26, fontWeight: FontWeight.bold, color: Color(0xFF0F172A))), Text(c[0] as String, style: const TextStyle(fontSize: 11.5, color: Color(0xFF64748B), height: 1.25))])))).toList()),
      if (_pending.isNotEmpty) Card(color: const Color(0xFFFFFBEB), child: ListTile(leading: const Icon(Icons.wifi_off, color: Color(0xFFB45309)), title: Text('${_pending.length} offline report(s) waiting to submit'), subtitle: Text(_pending.map((e) => '${e.requestNumber} (${e.result})').join(', '), style: const TextStyle(fontSize: 11.5)), trailing: TextButton(onPressed: _syncing ? null : _syncPending, child: Text(_syncing ? 'Syncing…' : 'Sync now')))),
      const SizedBox(height: 8),
      const Text('Development / test environment. Data shown is sample data, not official Government of West Bengal records.', textAlign: TextAlign.center, style: TextStyle(fontSize: 10.5, color: Color(0xFF94A3B8))),
    ]));
  }

  Widget _buildList() {
    final filters = ['', 'Pending', 'Accepted', 'In Progress', 'Returned', 'Completed', 'Approved'];
    return Column(children: [
      SizedBox(height: 52, child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8), children: filters.map((f) => Padding(padding: const EdgeInsets.only(right: 6), child: ChoiceChip(label: Text(f.isEmpty ? 'All' : f, style: const TextStyle(fontSize: 11.5)), selected: _filter == f, onSelected: (_) { setState(() => _filter = f); _reload(); }))).toList())),
      Expanded(child: _loading ? const Center(child: CircularProgressIndicator()) : _error != null ? Center(child: Padding(padding: const EdgeInsets.all(24), child: Text(_error!, textAlign: TextAlign.center))) : _items.isEmpty ? const Center(child: Padding(padding: EdgeInsets.all(24), child: Text('No inspection requests are assigned to you in this filter.\n\nA Block, Sub-Division or District administrator assigns inspection requests.', textAlign: TextAlign.center, style: TextStyle(color: Color(0xFF64748B))))) : RefreshIndicator(onRefresh: _reload, child: ListView.separated(padding: const EdgeInsets.fromLTRB(12, 4, 12, 16), itemCount: _items.length, separatorBuilder: (_, __) => const SizedBox(height: 9), itemBuilder: (c, i) {
        final r = _items[i]; final queued = _pending.any((p) => p.inspectionId == r['id']);
        return Card(child: InkWell(borderRadius: BorderRadius.circular(14), onTap: () async { await Navigator.push(context, MaterialPageRoute(builder: (_) => InspectionDetailScreen(id: (r['id'] as num).toInt(), initial: r))); _reload(); }, child: Padding(padding: const EdgeInsets.all(13), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [Expanded(child: Text(r['request_number']?.toString() ?? '', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, fontFamily: 'monospace', color: Color(0xFF14532D)))), Container(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3), decoration: BoxDecoration(color: _statusColor(r['status'].toString()).withOpacity(0.12), borderRadius: BorderRadius.circular(20)), child: Text(r['status']?.toString() ?? '', style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.bold, color: _statusColor(r['status'].toString()))))]),
          const SizedBox(height: 5),
          Text(r['activity_name']?.toString() ?? '', style: const TextStyle(fontSize: 14, fontWeight: FontWeight.bold, height: 1.3, color: Color(0xFF0F172A))),
          const SizedBox(height: 4),
          Text('${r['activity_code']} · ${r['gp_name']} GP · ${r['block_name']} Block', style: const TextStyle(fontSize: 11.5, color: Color(0xFF64748B))),
          const SizedBox(height: 6),
          Wrap(spacing: 6, runSpacing: 4, children: [Chip(label: Text(r['inspection_type']?.toString() ?? '', style: const TextStyle(fontSize: 10)), backgroundColor: const Color(0xFFF1F5F9), visualDensity: VisualDensity.compact, padding: EdgeInsets.zero), if (r['due_date'] != null) Chip(label: Text('Due ${r['due_date']}', style: const TextStyle(fontSize: 10)), backgroundColor: const Color(0xFFFFF7ED), visualDensity: VisualDensity.compact, padding: EdgeInsets.zero), if (queued) const Chip(label: Text('Offline report waiting', style: TextStyle(fontSize: 10, fontWeight: FontWeight.bold)), backgroundColor: Color(0xFFFEF3C7), visualDensity: VisualDensity.compact, padding: EdgeInsets.zero)]),
        ]))));
      }))),
    ]);
  }
}

class InspectionDetailScreen extends StatefulWidget {
  final int id;
  final Map<String, dynamic> initial;
  const InspectionDetailScreen({super.key, required this.id, required this.initial});
  @override
  State<InspectionDetailScreen> createState() => _InspectionDetailScreenState();
}

class _InspectionDetailScreenState extends State<InspectionDetailScreen> {
  bool _loading = true, _busy = false;
  String? _error;
  Map<String, dynamic>? _detail;
  PendingReport? _pending;
  final _obs = TextEditingController();
  final _remarks = TextEditingController();
  String _result = 'Satisfactory';
  String _recommendation = 'Recommend approval';
  String _inspectionDate = today();
  List<String> _localImages = [];

  @override
  void initState() { super.initState(); _load(); }

  Future<void> _load() async {
    setState(() { _loading = true; _error = null; });
    try {
      final d = await Api.get('/mobile/inspections/${widget.id}');
      final all = await PendingStore.load();
      PendingReport? p; for (final e in all) { if (e.inspectionId == widget.id) p = e; }
      if (!mounted) return;
      final ins = (d['request']?['my_inspection'] ?? (d['request']?['inspections'] as List? ?? []).cast<Map<String, dynamic>>().firstWhere((x) => x['inspected_by'] == widget.initial['officer_id'], orElse: () => <String, dynamic>{})) as Map<String, dynamic>?;
      setState(() {
        _detail = d; _pending = p; _loading = false;
        if (p != null) { _obs.text = p.observations; _remarks.text = p.remarks; _result = p.result; _recommendation = p.recommendation; _inspectionDate = p.inspectionDate; _localImages = List<String>.from(p.imagePaths); }
        else if (ins != null && ins['result'] != null) { _inspectionDate = ins['inspection_date']?.toString() ?? today(); _obs.text = (ins['observations'] ?? '').toString(); _remarks.text = (ins['remarks'] ?? '').toString(); if ((d['allowed_results'] as List? ?? []).contains(ins['result'])) _result = ins['result'].toString(); if ((d['allowed_recommendations'] as List? ?? []).contains(ins['recommendation'])) _recommendation = ins['recommendation'].toString(); }
      });
    } catch (e) {
      if (!mounted) return;
      setState(() { _error = e is ApiException ? e.message : 'Could not load inspection details.\n$e'; _loading = false; });
    }
  }

  void _snack(String msg, {bool error = false}) { if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(backgroundColor: error ? const Color(0xFFB91C1C) : const Color(0xFF166534), content: Text(msg))); }

  Future<Position> _position() async {
    if (!await Geolocator.isLocationServiceEnabled()) throw 'Location services (GPS) are turned off. Turn on GPS and try again.';
    var permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied) permission = await Geolocator.requestPermission();
    if (permission == LocationPermission.denied || permission == LocationPermission.deniedForever) throw 'Location permission is required for inspection GPS verification.';
    return Geolocator.getCurrentPosition(desiredAccuracy: LocationAccuracy.high, timeLimit: const Duration(seconds: 25));
  }

  Future<void> _accept() async {
    setState(() => _busy = true);
    try { final d = await Api.postEmpty('/mobile/inspections/${widget.id}/accept'); _snack(d['message']?.toString() ?? 'Inspection accepted.'); await _load(); }
    catch (e) { _snack(e is ApiException ? e.message : 'Could not accept: $e', error: true); }
    finally { if (mounted) setState(() => _busy = false); }
  }

  Future<void> _start() async {
    setState(() => _busy = true);
    try {
      final pos = await _position();
      if (pos.accuracy > 500) throw 'GPS accuracy is ±${pos.accuracy.toStringAsFixed(0)} m. Move to an open area and try again.';
      final d = await Api.postJson('/mobile/inspections/${widget.id}/start', {'inspection_date': today(), 'latitude': pos.latitude, 'longitude': pos.longitude, 'gps_accuracy': pos.accuracy, 'observations': 'Inspection started at site', 'remarks': 'GPS location captured by GP-SMMS Inspection app'});
      _snack(d['message']?.toString() ?? 'Inspection started.');
      await _load();
    } catch (e) { _snack(e is ApiException ? e.message : 'Could not start inspection: $e', error: true); }
    finally { if (mounted) setState(() => _busy = false); }
  }

  Future<void> _addPhoto() async {
    if (_localImages.length >= 3) { _snack('You can attach up to 3 photographs.', error: true); return; }
    try {
      final x = await ImagePicker().pickImage(source: ImageSource.camera, preferredCameraDevice: CameraDevice.rear, maxWidth: 1600, imageQuality: 75);
      if (x != null) setState(() => _localImages.add(x.path));
    } catch (e) { _snack('Could not open camera: $e', error: true); }
  }

  Future<void> _submit() async {
    if (_obs.text.trim().length < 5) { _snack('Write observations of at least 5 characters.', error: true); return; }
    setState(() => _busy = true);
    try {
      final pos = await _position();
      if (pos.accuracy > 500) throw 'GPS accuracy is ±${pos.accuracy.toStringAsFixed(0)} m. Move to an open area and try again.';
      final date = _inspectionDate;
      final pending = PendingReport(inspectionId: widget.id, requestNumber: _detail?['request']?['request_number']?.toString() ?? '', activityName: _detail?['activity']?['name']?.toString() ?? '', inspectionDate: date, latitude: pos.latitude, longitude: pos.longitude, gpsAccuracy: pos.accuracy, result: _result, recommendation: _recommendation, observations: _obs.text.trim(), remarks: _remarks.text.trim(), imagePaths: List<String>.from(_localImages), savedAt: DateTime.now().toIso8601String());
      try {
        final d = await Api.submitReport(id: widget.id, fields: pending.fields, imagePaths: pending.imagePaths);
        await PendingStore.remove(widget.id);
        _localImages = [];
        _snack(d['message']?.toString() ?? 'Inspection report submitted.');
        await _load();
      } catch (e) {
        if (e is ApiException && e.status >= 400 && e.status < 500) {
          _snack(e.message, error: true);
        } else {
          await PendingStore.put(pending);
          if (mounted) setState(() => _pending = pending);
          _snack('No network. Report saved offline. Use “Sync pending reports” on the dashboard when the server is reachable.');
        }
      }
    } catch (e) { _snack('Could not submit: $e', error: true); }
    finally { if (mounted) setState(() => _busy = false); }
  }

  Future<void> _retryPending() async {
    final p = _pending; if (p == null) return;
    setState(() => _busy = true);
    try {
      final d = await Api.submitReport(id: p.inspectionId, fields: p.fields, imagePaths: p.imagePaths);
      await PendingStore.remove(p.inspectionId);
      _snack(d['message']?.toString() ?? 'Report submitted.');
      _localImages = []; await _load();
    } catch (e) { _snack(e is ApiException ? e.message : 'Still offline. Try again later.', error: true); }
    finally { if (mounted) setState(() => _busy = false); }
  }

  @override
  Widget build(BuildContext context) {
    final d = _detail;
    final req = d?['request'] as Map<String, dynamic>? ?? {};
    final act = d?['activity'] as Map<String, dynamic>? ?? {};
    final gp = d?['gp'] as Map<String, dynamic>? ?? {};
    final status = req['status']?.toString() ?? widget.initial['status']?.toString() ?? '';
    final my = req['my_assignment'] as Map<String, dynamic>?;
    final accepted = my != null && my['accepted_at'] != null;
    final results = (d?['allowed_results'] as List? ?? ['Satisfactory', 'Unsatisfactory', 'Work partially completed', 'Work completed', 'Discrepancy found', 'Further verification required']).map((e) => e.toString()).toList();
    final recs = (d?['allowed_recommendations'] as List? ?? ['Submit', 'Recommend approval', 'Recommend rejection', 'Return for clarification']).map((e) => e.toString()).toList();
    if (!results.contains(_result)) _result = results.first;
    if (!recs.contains(_recommendation)) _recommendation = recs.first;
    final canAccept = !accepted && status == 'Pending';
    final canStart = accepted && ['Accepted', 'In Progress'].contains(status);
    final canSubmit = accepted && ['Accepted', 'In Progress', 'Returned'].contains(status);
    final mine = req['my_inspection'] as Map<String, dynamic>?;
    final progress = (d?['progress'] as List? ?? []).map((e) => Map<String, dynamic>.from(e as Map)).toList();
    final canEditForm = canSubmit;

    return Scaffold(
      appBar: AppBar(title: Text(req['request_number']?.toString() ?? widget.initial['request_number']?.toString() ?? 'Inspection', style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold))),
      body: _loading && d == null ? const Center(child: CircularProgressIndicator()) : _error != null ? Center(child: Padding(padding: const EdgeInsets.all(24), child: Column(mainAxisSize: MainAxisSize.min, children: [Text(_error!, textAlign: TextAlign.center), const SizedBox(height: 12), FilledButton(onPressed: _load, child: const Text('Try again'))]))) : RefreshIndicator(onRefresh: _load, child: ListView(padding: const EdgeInsets.all(14), children: [
        Card(child: Padding(padding: const EdgeInsets.all(14), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [Expanded(child: Text(status, style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16, color: _statusColor(status)))), if (req['priority'] != null) Chip(label: Text('${req['priority']} priority', style: const TextStyle(fontSize: 10)), visualDensity: VisualDensity.compact) ]),
          const SizedBox(height: 6),
          Text(act['name']?.toString() ?? '', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold, height: 1.3)),
          const SizedBox(height: 5),
          Text('${act['activity_code'] ?? ''} · ${req['inspection_type'] ?? ''} inspection', style: const TextStyle(fontSize: 12, color: Color(0xFF64748B))),
          const Divider(height: 20),
          _kv('Gram Panchayat', '${gp['name'] ?? ''} GP · ${gp['block_name'] ?? ''} Block · ${gp['subdivision_name'] ?? ''} Sub-Division'),
          _kv('Estimated amount', '₹${double.tryParse(act['estimated_amount']?.toString() ?? '0')?.toStringAsFixed(0) ?? '0'}'),
          _kv('Work Order', '${d?['work_order']?['work_order_number'] ?? '—'}'),
          _kv('Worksite', '${act['location'] ?? '—'}${act['latitude'] != null ? ' · ${double.tryParse(act['latitude'].toString())?.toStringAsFixed(5)}, ${double.tryParse(act['longitude'].toString())?.toStringAsFixed(5)}' : ''}'),
          _kv('Due date', req['due_date']?.toString() ?? '—'),
          if (req['assignments'] != null) _kv('Assigned officers', (req['assignments'] as List).map((a) => '${a['officer_name']} (${a['role_in_inspection']}${a['accepted_at'] != null ? ', accepted' : ''})').join('\n')),
        ]))),
        const SizedBox(height: 10),
        if (canAccept) Card(color: const Color(0xFFFFFBEB), child: Padding(padding: const EdgeInsets.all(14), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [const Text('Step 1 · Accept the assignment', style: TextStyle(fontWeight: FontWeight.bold)), const SizedBox(height: 4), const Text('Accept this inspection so the administration knows you have taken charge. Then travel to the worksite and start the inspection.', style: TextStyle(fontSize: 12, color: Color(0xFF475569))), const SizedBox(height: 10), FilledButton.icon(onPressed: _busy ? null : _accept, icon: const Icon(Icons.check_circle_outline), label: Text(_busy ? 'Please wait…' : 'Accept inspection'))]))),
        if (canStart) Card(color: const Color(0xFFEFF6FF), child: Padding(padding: const EdgeInsets.all(14), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [const Text('Step 2 · Start inspection at the worksite', style: TextStyle(fontWeight: FontWeight.bold)), const SizedBox(height: 4), const Text('Your GPS location will be recorded. You must be within 1 km of the worksite coordinates to start. Use the maps app to reach the site first.', style: TextStyle(fontSize: 12, color: Color(0xFF475569))), const SizedBox(height: 10), FilledButton.icon(onPressed: _busy ? null : _start, icon: const Icon(Icons.my_location), label: Text(_busy ? 'Please wait…' : 'Start inspection with GPS'))]))),
        if (status == 'Completed' && !_pendingProvidesReport) const Card(color: Color(0xFFF0FDF4), child: Padding(padding: const EdgeInsets.all(14), child: Text('Your inspection report is submitted and is awaiting review by the competent authority.', style: TextStyle(fontSize: 12.5, color: Color(0xFF166534))))),
        if (status == 'Approved') const Card(color: Color(0xFFF0FDF4), child: Padding(padding: const EdgeInsets.all(14), child: Text('Inspection approved by the competent authority. No further action is needed.', style: TextStyle(fontSize: 12.5, color: Color(0xFF166534))))),
        if (status == 'Rejected') const Card(color: Color(0xFFFEF2F2), child: Padding(padding: const EdgeInsets.all(14), child: Text('This inspection was rejected. The activity returned to Work Completed for a fresh inspection request.', style: TextStyle(fontSize: 12.5, color: Color(0xFF991B1B))))),
        if (status == 'Returned') const Card(color: Color(0xFFFFFBEB), child: Padding(padding: const EdgeInsets.all(14), child: Text('The report was returned for correction. Edit the observations/result below and submit again.', style: TextStyle(fontSize: 12.5, color: Color(0xFF92400E))))),
        if (_pending != null) Card(color: const Color(0xFFFFFBEB), child: Padding(padding: const EdgeInsets.all(14), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Row(children: [const Icon(Icons.cloud_upload_outlined, color: Color(0xFFB45309)), const SizedBox(width: 8), Expanded(child: Text('Offline report waiting for ${_pending!.requestNumber}', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13)))]), const SizedBox(height: 6), Text('Saved ${DateFormat('dd MMM, hh:mm a').format(DateTime.parse(_pending!.savedAt).toLocal())}. It will be sent to the server when you tap retry.', style: const TextStyle(fontSize: 12, color: Color(0xFF64748B))), const SizedBox(height: 8), FilledButton.icon(onPressed: _busy ? null : _retryPending, icon: const Icon(Icons.sync), label: Text(_busy ? 'Sending…' : 'Retry submit now'))]))),
        if (progress.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 12, bottom: 6), child: Text('Geo-tagged progress photographs (${progress.length} records)', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 14))),
        ...progress.map((p) { final imgs = (p['images'] as List? ?? []); return Card(margin: const EdgeInsets.only(bottom: 8), child: Padding(padding: const EdgeInsets.all(12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text('${p['stage']} · ${p['status']}', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13)), const SizedBox(height: 6), if (imgs.isNotEmpty) SizedBox(height: 105, child: ListView.separated(scrollDirection: Axis.horizontal, itemCount: imgs.length, separatorBuilder: (_, __) => const SizedBox(width: 6), itemBuilder: (c, i) { final path = (imgs[i]['file_path'] ?? '').toString().replaceAll('\\', '/'); return ClipRRect(borderRadius: BorderRadius.circular(10), child: Image.network('$kHostRoot/$path', height: 105, width: 150, fit: BoxFit.cover, headers: const {'Accept': 'image/*'}, errorBuilder: (_, __, ___) => Container(width: 150, height: 105, color: const Color(0xFFF1F5F9), child: const Icon(Icons.image_outlined, color: Color(0xFF94A3B8))))); })), Text('Captured ${p['captured_at']} · ${p['verified_latitude'] != null ? 'GPS ${double.tryParse(p['verified_latitude'].toString())?.toStringAsFixed(5)}, ${double.tryParse(p['verified_longitude'].toString())?.toStringAsFixed(5)}' : 'No GPS'}', style: const TextStyle(fontSize: 11, color: Color(0xFF64748B)))]))); }),
        if (canSubmit) Padding(padding: const EdgeInsets.only(top: 14), child: Card(color: const Color(0xFFF8FAFC), child: Padding(padding: const EdgeInsets.all(14), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(status == 'Returned' ? 'Correct and resubmit inspection report' : 'Step 3 · Submit inspection report', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 15)),
          const SizedBox(height: 10),
          DropdownButtonFormField<String>(value: _result, decoration: const InputDecoration(labelText: 'Inspection result'), items: results.map((e) => DropdownMenuItem(value: e, child: Text(e, style: const TextStyle(fontSize: 13)))).toList(), onChanged: canEditForm ? (v) => setState(() => _result = v ?? _result) : null),
          const SizedBox(height: 10),
          DropdownButtonFormField<String>(value: _recommendation, decoration: const InputDecoration(labelText: 'Recommendation'), items: recs.map((e) => DropdownMenuItem(value: e, child: Text(e, style: const TextStyle(fontSize: 13)))).toList(), onChanged: canEditForm ? (v) => setState(() => _recommendation = v ?? _recommendation) : null),
          const SizedBox(height: 10),
          TextFormField(initialValue: _inspectionDate, decoration: const InputDecoration(labelText: 'Inspection date (YYYY-MM-DD)'), onChanged: (v) => _inspectionDate = v.trim()),
          const SizedBox(height: 10),
          TextField(controller: _obs, maxLines: 4, decoration: const InputDecoration(labelText: 'Observations (required, minimum 5 characters)', alignLabelWithHint: true)),
          const SizedBox(height: 10),
          TextField(controller: _remarks, maxLines: 2, decoration: const InputDecoration(labelText: 'Remarks (optional)', alignLabelWithHint: true)),
          const SizedBox(height: 10),
          Row(children: [Expanded(child: Text('Evidence photographs (${_localImages.length}/3)', style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600))), OutlinedButton.icon(onPressed: _localImages.length >= 3 ? null : _addPhoto, icon: const Icon(Icons.camera_alt_outlined, size: 18), label: const Text('Add photo'))]),
          if (_localImages.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: SizedBox(height: 74, child: ListView.separated(scrollDirection: Axis.horizontal, itemCount: _localImages.length, separatorBuilder: (_, __) => const SizedBox(width: 6), itemBuilder: (c, i) => Stack(children: [ClipRRect(borderRadius: BorderRadius.circular(8), child: Image.file(File(_localImages[i]), width: 74, height: 74, fit: BoxFit.cover, errorBuilder: (_, __, ___) => Container(width: 74, height: 74, color: const Color(0xFFF1F5F9), child: const Icon(Icons.image)))), Positioned(right: 0, top: 0, child: GestureDetector(onTap: () => setState(() => _localImages.removeAt(i)), child: Container(decoration: const BoxDecoration(color: Colors.black54, shape: BoxShape.circle), padding: const EdgeInsets.all(2), child: const Icon(Icons.close, size: 14, color: Colors.white))))])))),
          const SizedBox(height: 12),
          SizedBox(width: double.infinity, child: FilledButton.icon(onPressed: _busy ? null : _submit, style: FilledButton.styleFrom(padding: const EdgeInsets.symmetric(vertical: 14), backgroundColor: const Color(0xFF14532D)), icon: _busy ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white)) : const Icon(Icons.send), label: Text(_busy ? 'Getting GPS and submitting…' : 'Submit inspection report'))),
          const SizedBox(height: 6),
          const Text('Your current GPS position is recorded with the report. If the server cannot be reached, the report is saved offline and can be retried.', style: TextStyle(fontSize: 11, color: Color(0xFF64748B))),
        ])))),
        if (mine != null && accepted && ['Completed', 'Approved'].contains(status)) Padding(padding: const EdgeInsets.only(top: 12), child: _ReviewNote(ins: mine)),
        const SizedBox(height: 16),
        const Text('Development / test environment · sample data only', textAlign: TextAlign.center, style: TextStyle(fontSize: 10.5, color: Color(0xFF94A3B8))),
      ])),
    );
  }

  bool get _pendingProvidesReport => false;

  Color _statusColor(String s) {
    if (s == 'Approved') return const Color(0xFF15803D);
    if (s == 'Rejected') return const Color(0xFFB91C1C);
    if (s == 'Completed' || s == 'Returned') return const Color(0xFFB45309);
    if (s == 'Pending Assignment') return const Color(0xFF64748B);
    return const Color(0xFF0369A1);
  }

  Widget _kv(String k, String v) => Padding(padding: const EdgeInsets.only(bottom: 5), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [SizedBox(width: 105, child: Text(k, style: const TextStyle(fontSize: 11.5, color: Color(0xFF64748B)))), Expanded(child: Text(v, style: const TextStyle(fontSize: 12.5, color: Color(0xFF1E293B), fontWeight: FontWeight.w500)))]));
}

class _ReviewNote extends StatelessWidget {
  final Map<String, dynamic> ins;
  const _ReviewNote({required this.ins});
  @override
  Widget build(BuildContext context) {
    return Card(color: const Color(0xFFF0FDF4), child: Padding(padding: const EdgeInsets.all(14), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      const Text('Submitted report', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14)),
      const SizedBox(height: 6),
      Text('Result: ${ins['result'] ?? '—'}\nRecommendation: ${ins['recommendation'] ?? '—'}\nStatus: ${ins['status'] ?? '—'}\nInspected on: ${ins['inspection_date'] ?? '—'}\nObservations: ${ins['observations'] ?? '—'}', style: const TextStyle(fontSize: 12, height: 1.45, color: Color(0xFF334155))),
      if (ins['review_remarks'] != null && ins['review_remarks'].toString().isNotEmpty) Padding(padding: const EdgeInsets.only(top: 8), child: Text('Review remarks: ${ins['review_remarks']}', style: const TextStyle(fontSize: 12, color: Color(0xFF92400E), fontWeight: FontWeight.w600))),
    ])));
  }
}
