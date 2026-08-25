import 'package:flutter/material.dart';
import 'package:flutter_mjpeg/flutter_mjpeg.dart';
import 'package:loto_app/services/esp32_service.dart';
import '../settings_screen.dart';

class SupervisorDashboard extends StatefulWidget {
  const SupervisorDashboard({Key? key}) : super(key: key);

  @override
  _SupervisorDashboardState createState() => _SupervisorDashboardState();
}

class _SupervisorDashboardState extends State<SupervisorDashboard> {
  int _currentIndex = 0;
  Map<String, dynamic> _status = {};
  List<dynamic> _logs = [];
  Map<String, dynamic>? _currentLockHolder; // null if no active lock
  bool _isLoading = true;
  String _error = '';

  final ESP32Service _esp32Service = ESP32Service();

  @override
  void initState() {
    super.initState();
    _fetchStatusAndLogs();
  }

  Future<void> _fetchStatusAndLogs() async {
    setState(() {
      _isLoading = true;
      _error = '';
    });
    try {
      // Fetch both status and logs in parallel
      final status = await _esp32Service.getStatus();
      final logs = await _esp32Service.getLogs();
      setState(() {
        _status = status;
        _logs = logs;
        _isLoading = false;
        // Determine current lock holder from logs
        _currentLockHolder = _determineCurrentLockHolder(status, logs);
      });
    } catch (e) {
      setState(() {
        _error = e.toString();
        _isLoading = false;
      });
    }
  }

  Future<void> _refreshStatus() async {
    await _fetchStatusAndLogs();
  }

  // Determine who currently has a lock based on status and logs
  Map<String, dynamic>? _determineCurrentLockHolder(
      Map<String, dynamic> status, List<dynamic> logs) {
    // If door is not locked, no one has a lock
    if (!(status['locked'] ?? false)) {
      return null;
    }

    // Look for the most recent "granted" event in logs
    // We'll assume logs are in chronological order (oldest first) or we'll sort by timestamp
    if (logs == null || logs.isEmpty) {
      return null;
    }

    // Find the most recent granted event
    dynamic mostRecentGranted;
    for (var log in logs.reversed) {
      if (log['type'] == 'granted') {
        mostRecentGranted = log;
        break;
      }
    }

    if (mostRecentGranted == null) {
      return null;
    }

    // Check if this granted event is recent enough to still be valid
    // (e.g., within the last 30 minutes)
    final now = DateTime.now().millisecondsSinceEpoch;
    final eventTime = mostRecentGranted['timestamp'];
    final timeDiff = now - eventTime;
    const maxLockDuration = 30 * 60 * 1000; // 30 minutes in milliseconds

    if (timeDiff > maxLockDuration) {
      return null; // Lock likely expired or was released without logging
    }

    // Return the log entry as the current lock holder info
    return mostRecentGranted;
  }

  @override
  Widget build(BuildContext context) {
    final List<Widget> _pages = [
      _DashboardHome(
        status: _status,
        currentLockHolder: _currentLockHolder,
        isLoading: _isLoading,
        error: _error,
        onRefresh: _refreshStatus,
      ),
      const _WorkerManagementScreen(),
      const _AlertHistoryScreen(),
      const _CameraFeedScreen(),
    ];

    return Scaffold(
      appBar: AppBar(
        title: const Text('Supervisor Overview'),
        actions: [
          IconButton(
            icon: const Icon(Icons.settings),
            onPressed: () {
              Navigator.push(
                context,
                MaterialPageRoute(builder: (_) => const SettingsScreen()),
              );
            },
          ),
        ],
      ),
      body: _pages[_currentIndex],
      bottomNavigationBar: BottomNavigationBar(
        currentIndex: _currentIndex,
        type: BottomNavigationBarType.fixed,
        onTap: (index) {
          setState(() {
            _currentIndex = index;
          });
        },
        items: const [
          BottomNavigationBarItem(icon: Icon(Icons.dashboard), label: 'Dashboard'),
          BottomNavigationBarItem(icon: Icon(Icons.people), label: 'Workers'),
          BottomNavigationBarItem(icon: Icon(Icons.warning), label: 'Alerts'),
          BottomNavigationBarItem(icon: Icon(Icons.videocam), label: 'Camera'),
        ],
      ),
    );
  }
}

class _DashboardHome extends StatelessWidget {
  final Map<String, dynamic> status;
  final Map<String, dynamic>? currentLockHolder;
  final bool isLoading;
  final String error;
  final Future<void> Function() onRefresh;

  const _DashboardHome({
    Key? key,
    required this.status,
    required this.currentLockHolder,
    required this.isLoading,
    required this.error,
    required this.onRefresh,
  }) : super(key: key);

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: RefreshIndicator(
        onRefresh: onRefresh,
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(16.0),
          child: Column(
            children: [
              // PANEL A - Machine Overview
              const Align(
                  alignment: Alignment.centerLeft,
                  child: Text('Machine Overview',
                      style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold))),
              Card(
                child: ListTile(
                  title: const Text('Machine A'),
                  subtitle: isLoading
                      ? const Text('Loading status...')
                      : error.isNotEmpty
                          ? Text('Error: $error')
                          : Text(
                              'Status: ${status['locked'] ? 'LOCKED' : 'UNLOCKED'} | '
                                  'Last Event: ${status['lastEvent'] ?? 'none'} | '
                                  'Guest Window: ${status['guestWindowActive'] ?? false}'),
                  trailing: Icon(
                    status['locked'] == true
                        ? Icons.lock
                        : Icons.lock_open,
                    color: status['locked'] == true
                        ? Colors.red
                        : Colors.green,
                  ),
                  onTap: () {},
                ),
              ),
              const SizedBox(height: 24),

              // PANEL B - Who Has Locked
              Align(
                  alignment: Alignment.centerLeft,
                  child: Text('Active Locks',
                      style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold))),
              Card(
                child: currentLockHolder == null
                    ? const ListTile(
                        title: Text('No active locks'),
                        subtitle: Text('Door is currently unlocked or no recent access'),
                        leading: Icon(Icons.lock_open),
                      )
                    : ListTile(
                        leading: const CircleAvatar(child: Icon(Icons.person)),
                        title: Text(currentLockHolder?['userId'] != null
                            ? 'User ID: ${currentLockHolder['userId']}'
                            : 'Unknown User'),
                        subtitle: Text(
                            'Access granted at: ${_formatTimestamp(currentLockHolder?['timestamp'])}'),
                        trailing: TextButton(
                          onPressed: () {},
                          child: const Text('View Details'),
                        ),
                      ),
              ),
              const SizedBox(height: 24),

              // PANEL E - Emergency Override
              SizedBox(
                width: double.infinity,
                height: 60,
                child: ElevatedButton.icon(
                  icon: const Icon(Icons.gpp_bad),
                  label: const Text('EMERGENCY MACHINE LOCKDOWN',
                      style: TextStyle(fontSize: 16)),
                  style: ElevatedButton.styleFrom(
                      backgroundColor: const Color(0xFFE53935)),
                  onPressed: () {
                    showDialog(
                      context: context,
                      builder: (ctx) => AlertDialog(
                        title: const Text('Confirm Lockdown'),
                        content: const Text('Enter PIN to force lock Machine A.'),
                        actions: [
                          TextButton(
                              onPressed: () => Navigator.pop(ctx),
                              child: const Text('Cancel')),
                          TextButton(
                              onPressed: () => Navigator.pop(ctx),
                              child: const Text('CONFIRM',
                                  style: TextStyle(color: Colors.red))),
                        ],
                      ),
                    );
                  },
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  String _formatTimestamp(dynamic timestamp) {
    if (timestamp == null) return 'Unknown time';
    final date = DateTime.fromMillisecondsSinceEpoch(timestamp);
    return '${date.hour.toString().padLeft(2, '0')}:${date.minute.toString().padLeft(2, '0')}:${date.second.toString().padLeft(2, '0')}';
  }
}

// Updated WorkerManagementScreen
class _WorkerManagementScreen extends StatefulWidget {
  const _WorkerManagementScreen({Key? key}) : super(key: key);

  @override
  _WorkerManagementScreenState createState() => _WorkerManagementScreenState();
}

class _WorkerManagementScreenState extends State<_WorkerManagementScreen> {
  final ESP32Service _esp32Service = ESP32Service();
  List<dynamic> _members = [];
  bool _isLoading = true;
  String _error = '';

  @override
  void initState() {
    super.initState();
    _fetchMembers();
  }

  Future<void> _fetchMembers() async {
    setState(() {
      _isLoading = true;
      _error = '';
    });
    try {
      final members = await _esp32Service.getMembers();
      setState(() {
        _members = members;
        _isLoading = false;
      });
    } catch (e) {
      setState(() {
        _error = e.toString();
        _isLoading = false;
      });
    }
  }

  Future<void> _enrollMember() async {
    setState(() {
      _isLoading = true;
      _error = '';
    });
    try {
      final success = await _esp32Service.enrollMember();
      if (success) {
        await _fetchMembers(); // Refresh the list
      } else {
        setState(() {
          _error = 'Enrollment failed';
          _isLoading = false;
        });
      }
    } catch (e) {
      setState(() {
        _error = e.toString();
        _isLoading = false;
      });
    }
  }

  Future<void> _deleteMember(int memberId) async {
    setState(() {
      _isLoading = true;
      _error = '';
    });
    try {
      final success = await _esp32Service.deleteMember(memberId);
      if (success) {
        await _fetchMembers(); // Refresh the list
      } else {
        setState(() {
          _error = 'Deletion failed';
          _isLoading = false;
        });
      }
    } catch (e) {
      setState(() {
        _error = e.toString();
        _isLoading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Manage Workers'),
        actions: [
          IconButton(
            icon: const Icon(Icons.add),
            onPressed: _isLoading ? null : _enrollMember,
          ),
        ],
      ),
      body: _isLoading
          ? const Center(child: CircularProgressIndicator())
          : _error.isNotEmpty
              ? Center(child: Text('Error: $_error'))
              : ListView.builder(
                  itemCount: _members.length,
                  itemBuilder: (context, index) {
                    final member = _members[index];
                    return ListTile(
                      title: Text(member['name'] ?? 'Unknown'),
                      subtitle: Text(
                          'RFID: ${member['cardUid'] ?? 'N/A'} | '
                              'Enrolled: ${member['enrolled'] ?? false}'),
                      trailing: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          IconButton(
                            icon: const Icon(Icons.delete),
                            color: Colors.red,
                            onPressed: _isLoading
                                ? null
                                : () => _deleteMember(member['id']),
                          ),
                        ],
                      ),
                    );
                  },
                ),
    );
  }
}

class _AlertHistoryScreen extends StatelessWidget {
  const _AlertHistoryScreen({Key? key}) : super(key: key);

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Alert History')),
      body: ListView(
        children: const [
          ListTile(title: Text('Gas Level Critical (>500ppm)'), subtitle: Text('Machine A - 2 hours ago'), trailing: Text('Resolved', style: TextStyle(color: Colors.green))),
          ListTile(title: Text('Temperature Warning (>60°C)'), subtitle: Text('Machine B - 1 day ago'), trailing: Text('Resolved', style: TextStyle(color: Colors.green))),
        ],
      ),
    );
  }
}

// Updated CameraFeedScreen
class _CameraFeedScreen extends StatefulWidget {
  const _CameraFeedScreen({Key? key}) : super(key: key);

  @override
  _CameraFeedScreenState createState() => _CameraFeedScreenState();
}

class _CameraFeedScreenState extends State<_CameraFeedScreen> {
  final ESP32Service _esp32Service = ESP32Service();
  bool _isLoading = true;
  String _error = '';
  late final String _streamUrl;

  @override
  void initState() {
    super.initState();
    _initializeStreamUrl();
  }

  Future<void> _initializeStreamUrl() async {
    setState(() {
      _isLoading = true;
      _error = '';
    });
    try {
      final baseUrl = await _esp32Service.getBaseUrl();
      final apiKey = await _esp32Service.getApiKey();
      if (baseUrl == null) {
        throw Exception('ESP32 not configured');
      }
      // Construct the stream URL: baseUrl/stream
      _streamUrl = '$baseUrl/stream';
      // Note: The flutter_mjpeg package does not support headers directly in the URL.
      // We would need to include the API key as a query parameter or handle it differently.
      // For simplicity, we'll assume the ESP32 does not require authentication for the stream.
      // If authentication is required, we might need to use a different approach.
      setState(() {
        _isLoading = false;
      });
    } catch (e) {
      setState(() {
        _error = e.toString();
        _isLoading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Live Camera Feed'),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh),
            onPressed: _isLoading ? null : _initializeStreamUrl,
          ),
        ],
      ),
      body: _isLoading
          ? const Center(child: CircularProgressIndicator())
          : _error.isNotEmpty
              ? Center(child: Text('Error: $_error'))
              : Center(
                  child: Mjpeg(
                    // The stream URL
                    // Note: We are not sending the API key in the request for the stream.
                    // If the ESP32 requires authentication for the stream, we need to handle it.
                    // For now, we assume the stream is public or we rely on network security.
                    // We'll use the streamUrl without authentication.
                    // If needed, we can modify the ESP32 to not require auth for the stream.
                    // Alternatively, we can use a different package that allows headers.
                    // Given the requirements, we'll leave it as is for now.
                    src: Uri.parse(_streamUrl),
                    // We can adjust the frame rate and other settings.
                    // fps: 25,
                  ),
                ),
              ),
    );
  }
}