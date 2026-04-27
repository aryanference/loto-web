import 'dart:convert';
import 'package:http/http.dart' as http;

class ApiService {
  static const String baseUrl = 'http://localhost:3000/api'; // Replace with actual backend IP
  String _token = '';

  void setToken(String token) {
    _token = token;
  }

  Map<String, String> get _headers => {
    'Content-Type': 'application/json',
    if (_token.isNotEmpty) 'Authorization': 'Bearer $_token',
  };

  // Mock Authentication Route
  Future<Map<String, dynamic>> loginWithRfid(String rfidUid) async {
    final response = await http.post(
      Uri.parse('$baseUrl/auth/login'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'rfidUid': rfidUid}),
    );
    if (response.statusCode == 200) {
      final data = jsonDecode(response.body);
      _token = data['token'];
      return data;
    }
    throw Exception('Login failed');
  }

  // Machine Actions
  Future<void> lockMachine(String machineId) async {
    final res = await http.post(Uri.parse('$baseUrl/machines/$machineId/lock'), headers: _headers);
    if (res.statusCode != 200) throw Exception('Lock failed');
  }

  Future<void> unlockMachine(String machineId) async {
    final res = await http.post(Uri.parse('$baseUrl/machines/$machineId/unlock'), headers: _headers);
    if (res.statusCode != 200) throw Exception('Unlock failed');
  }

  Future<void> supervisorOverrideLock(String machineId, String reason) async {
    final res = await http.post(
      Uri.parse('$baseUrl/machines/$machineId/override'),
      headers: _headers,
      body: jsonEncode({'reason': reason})
    );
    if (res.statusCode != 200) throw Exception('Override failed');
  }
}

// Global instance for simple state mapping (or provide via Riverpod)
final apiService = ApiService();
