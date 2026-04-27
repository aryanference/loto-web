import 'package:flutter/material.dart';

class SupervisorDashboard extends StatefulWidget {
  const SupervisorDashboard({Key? key}) : super(key: key);

  @override
  _SupervisorDashboardState createState() => _SupervisorDashboardState();
}

class _SupervisorDashboardState extends State<SupervisorDashboard> {
  int _currentIndex = 0;

  final List<Widget> _pages = [
    const _DashboardHome(),
    const _WorkerManagementScreen(),
    const _AlertHistoryScreen(),
    const _CameraFeedScreen(),
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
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
  const _DashboardHome({Key? key}) : super(key: key);

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Supervisor Overview')),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16.0),
        child: Column(
          children: [
            // PANEL A - Machine Overview
            const Align(alignment: Alignment.centerLeft, child: Text('Machine Overview', style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold))),
            Card(
              child: ListTile(
                title: const Text('Machine A'),
                subtitle: const Text('Status: ALERT | Active Locks: 1'),
                trailing: const Icon(Icons.warning, color: Colors.orange),
                onTap: () {},
              ),
            ),
            Card(
              child: ListTile(
                title: const Text('Machine B'),
                subtitle: const Text('Status: SAFE | Active Locks: 0'),
                trailing: const Icon(Icons.check_circle, color: Colors.green),
                onTap: () {},
              ),
            ),
            const SizedBox(height: 24),

            // PANEL B - Who Has Locked
            const Align(alignment: Alignment.centerLeft, child: Text('Active Locks (1)', style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold))),
            Card(
              child: ListTile(
                leading: const CircleAvatar(child: Icon(Icons.person)),
                title: const Text('John Doe'),
                subtitle: const Text('Locked Machine A at 10:25 AM'),
                trailing: const Text('2h 5m'),
              ),
            ),
            const SizedBox(height: 24),

            // PANEL E - Emergency Override
            SizedBox(
              width: double.infinity,
              height: 60,
              child: ElevatedButton.icon(
                icon: const Icon(Icons.gpp_bad),
                label: const Text('EMERGENCY MACHINE LOCKDOWN', style: TextStyle(fontSize: 16)),
                style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFFE53935)),
                onPressed: () {
                  showDialog(
                    context: context,
                    builder: (ctx) => AlertDialog(
                      title: const Text('Confirm Lockdown'),
                      content: const Text('Enter PIN to force lock Machine A.'),
                      actions: [
                        TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
                        TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('CONFIRM', style: TextStyle(color: Colors.red))),
                      ],
                    ),
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _WorkerManagementScreen extends StatelessWidget {
  const _WorkerManagementScreen({Key? key}) : super(key: key);

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Manage Workers'),
        actions: [IconButton(onPressed: () {}, icon: const Icon(Icons.add))],
      ),
      body: ListView(
        children: const [
          ListTile(title: Text('John Doe'), subtitle: Text('RFID: 123456 | Role: Worker'), trailing: Icon(Icons.edit)),
          ListTile(title: Text('Jane Smith'), subtitle: Text('RFID: 654321 | Role: Supervisor'), trailing: Icon(Icons.edit)),
        ],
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

class _CameraFeedScreen extends StatelessWidget {
  const _CameraFeedScreen({Key? key}) : super(key: key);

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Live Camera Feed')),
      body: Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: const [
            Icon(Icons.videocam_off, size: 64, color: Colors.grey),
            SizedBox(height: 16),
            Text('Camera Stream Offline (Waiting for ESP32)'),
          ],
        ),
      ),
    );
  }
}
