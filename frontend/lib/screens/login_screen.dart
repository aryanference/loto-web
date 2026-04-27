import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'worker/worker_dashboard.dart';
import 'supervisor/supervisor_dashboard.dart';

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({Key? key}) : super(key: key);

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final TextEditingController _rfidController = TextEditingController();
  bool _isSupervisor = false;

  void _login() {
    if (_isSupervisor) {
      Navigator.pushReplacement(
        context,
        MaterialPageRoute(builder: (context) => const SupervisorDashboard()),
      );
    } else {
      Navigator.pushReplacement(
        context,
        MaterialPageRoute(builder: (context) => const WorkerDashboard()),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Authentication')),
      body: Padding(
        padding: const EdgeInsets.all(24.0),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Icon(Icons.badge, size: 80, color: Colors.blueAccent),
            const SizedBox(height: 32),
            TextField(
              controller: _rfidController,
              decoration: const InputDecoration(
                labelText: 'RFID UID',
                border: OutlineInputBorder(),
                prefixIcon: Icon(Icons.nfc),
              ),
            ),
            const SizedBox(height: 24),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const Text('Login as Supervisor'),
                Switch(
                  value: _isSupervisor,
                  activeColor: const Color(0xFFE53935),
                  onChanged: (val) {
                    setState(() {
                      _isSupervisor = val;
                    });
                  },
                ),
              ],
            ),
            const SizedBox(height: 32),
            ElevatedButton(
              onPressed: _login,
              child: const Text('AUTHENTICATE'),
            ),
          ],
        ),
      ),
    );
  }
}
