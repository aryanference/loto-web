import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

class ESP32Service {
  static const String _baseUrlKey = 'esp32_base_url';
  static const String _apiKeyKey = 'esp32_api_key';

  Future<String?> getBaseUrl() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_baseUrlKey);
  }

  Future<String?> getApiKey() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_apiKeyKey);
  }

  Future<void> setBaseUrl(String url) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_baseUrlKey, url);
  }

  Future<void> setApiKey(String key) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_apiKeyKey, key);
  }

  Future<Map<String, dynamic>> getStatus() async {
    final baseUrl = await getBaseUrl();
    final apiKey = await getApiKey();
    if (baseUrl == null || apiKey == null) {
      throw Exception('ESP32 not configured');
    }
    final response = await http.get(
      Uri.parse('$baseUrl/api/status'),
      headers: {
        'X-API-Key': apiKey,
      },
    );
    if (response.statusCode == 200) {
      return json.decode(response.body);
    } else {
      throw Exception('Failed to load status: ${response.statusCode}');
    }
  }

  Future<List<dynamic>> getLogs() async {
    final baseUrl = await getBaseUrl();
    final apiKey = await getApiKey();
    if (baseUrl == null || apiKey == null) {
      throw Exception('ESP32 not configured');
    }
    final response = await http.get(
      Uri.parse('$baseUrl/api/logs'),
      headers: {
        'X-API-Key': apiKey,
      },
    );
    if (response.statusCode == 200) {
      return json.decode(response.body);
    } else {
      throw Exception('Failed to load logs: ${response.statusCode}');
    }
  }

  Future<List<dynamic>> getMembers() async {
    final baseUrl = await getBaseUrl();
    final apiKey = await getApiKey();
    if (baseUrl == null || apiKey == null) {
      throw Exception('ESP32 not configured');
    }
    final response = await http.get(
      Uri.parse('$baseUrl/api/members'),
      headers: {
        'X-API-Key': apiKey,
      },
    );
    if (response.statusCode == 200) {
      return json.decode(response.body);
    } else {
      throw Exception('Failed to load members: ${response.statusCode}');
    }
  }

  Future<bool> enrollMember() async {
    final baseUrl = await getBaseUrl();
    final apiKey = await getApiKey();
    if (baseUrl == null || apiKey == null) {
      throw Exception('ESP32 not configured');
    }
    final response = await http.post(
      Uri.parse('$baseUrl/api/members/enroll'),
      headers: {
        'X-API-Key': apiKey,
      },
    );
    return response.statusCode == 200;
  }

  Future<bool> deleteMember(int memberId) async {
    final baseUrl = await getBaseUrl();
    final apiKey = await getApiKey();
    if (baseUrl == null || apiKey == null) {
      throw Exception('ESP32 not configured');
    }
    final response = await http.delete(
      Uri.parse('$baseUrl/api/members/$memberId'),
      headers: {
        'X-API-Key': apiKey,
      },
    );
    return response.statusCode == 200;
  }

  Future<bool> unlockDoor() async {
    final baseUrl = await getBaseUrl();
    final apiKey = await getApiKey();
    if (baseUrl == null || apiKey == null) {
      throw Exception('ESP32 not configured');
    }
    final response = await http.post(
      Uri.parse('$baseUrl/api/door/unlock'),
      headers: {
        'X-API-Key': apiKey,
      },
    );
    return response.statusCode == 200;
  }

  // For SSE, we would use a separate package or implement a simple EventSource.
  // For simplicity, we'll skip SSE in this example and use polling.
  // In a real app, we would implement SSE for real-time updates.
}