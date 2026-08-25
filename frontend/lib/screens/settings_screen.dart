import 'package:flutter/material.dart';
import '../services/esp32_service.dart';

class SettingsScreen extends StatefulWidget {
  const SettingsScreen({Key? key}) : super(key: key);

  @override
  _SettingsScreenState createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  final ESP32Service _esp32Service = ESP32Service();
  final TextEditingController _ipController = TextEditingController();
  final TextEditingController _portController = TextEditingController();
  final TextEditingController _apiKeyController = TextEditingController();
  bool _isLoading = false;
  String _message = '';

  @override
  void initState() {
    super.initState();
    _loadSettings();
  }

  Future<void> _loadSettings() async {
    final baseUrl = await _esp32Service.getBaseUrl();
    final apiKey = await _esp32Service.getApiKey();
    if (baseUrl != null) {
      // Assuming the baseUrl is in the format http://ip:port
      // We'll split it to fill the IP and port fields.
      // For simplicity, we'll just put the whole URL in the IP field and leave port empty.
      _ipController.text = baseUrl;
    }
    if (apiKey != null) {
      _apiKeyController.text = apiKey;
    }
  }

  Future<void> _saveSettings() async {
    setState(() {
      _isLoading = true;
      _message = '';
    });
    final ip = _ipController.text.trim();
    final port = _portController.text.trim();
    final apiKey = _apiKeyController.text.trim();

    String baseUrl;
    if (port.isNotEmpty) {
      baseUrl = 'http://$ip:$port';
    } else {
      baseUrl = 'http://$ip';
    }

    try {
      await _esp32Service.setBaseUrl(baseUrl);
      await _esp32Service.setApiKey(apiKey);
      setState(() {
        _message = 'Settings saved successfully!';
        _isLoading = false;
      });
    } catch (e) {
      setState(() {
        _message = 'Failed to save settings: $e';
        _isLoading = false;
      });
    }
  }

  Future<void> _testConnection() async {
    setState(() {
      _isLoading = true;
      _message = '';
    });
    final ip = _ipController.text.trim();
    final port = _portController.text.trim();
    final apiKey = _apiKeyController.text.trim();

    String baseUrl;
    if (port.isNotEmpty) {
      baseUrl = 'http://$ip:$port';
    } else {
      baseUrl = 'http://$ip';
    }

    try {
      // We'll try to get the status as a test
      final response = await _esp32Service.getStatus();
      setState(() {
        _message = 'Connection successful! Response: $response';
        _isLoading = false;
      });
    } catch (e) {
      setState(() {
        _message = 'Connection failed: $e';
        _isLoading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('ESP32 Settings'),
      ),
      body: Padding(
        padding: const EdgeInsets.all(16.0),
        child: ListView(
          children: [
            ListTile(
              leading: const Icon(Icons.network_wifi),
              title: const Text('ESP32 IP Address'),
              subtitle: TextField(
                controller: _ipController,
                decoration: const InputDecoration(
                  hintText: 'e.g., 192.168.1.100',
                ),
              ),
            ),
            ListTile(
              leading: const Icon(Icons.numbers),
              title: const Text('Port (optional)'),
              subtitle: TextField(
                controller: _portController,
                decoration: const InputDecoration(
                  hintText: 'e.g., 80',
                ),
                keyboardType: TextInputType.number,
              ),
            ),
            ListTile(
              leading: const Icon(Icons.key),
              title: const Text('API Key'),
              subtitle: TextField(
                controller: _apiKeyController,
                decoration: const InputDecoration(
                  hintText: 'Enter the shared secret',
                ),
                obscureText: true,
              ),
            ),
            const SizedBox(height: 24),
            ElevatedButton.icon(
              onPressed: _isLoading ? null : _saveSettings,
              icon: const Icon(Icons.save),
              label: const Text('Save Settings'),
            ),
            const SizedBox(height: 12),
            ElevatedButton.icon(
              onPressed: _isLoading ? null : _testConnection,
              icon: const Icon(Icons.info),
              label: const Text('Test Connection'),
            ),
            const SizedBox(height: 24),
            if (_isLoading)
              const Center(child: CircularProgressIndicator())
            else if (_message.isNotEmpty)
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16.0),
                  child: Text(
                    _message,
                    style: TextStyle(
                      color: _message.contains('success')
                          ? Colors.green
                          : Colors.red,
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}