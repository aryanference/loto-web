import 'package:flutter/material.dart';
import '../../widgets/status_indicator.dart';
import '../../widgets/sensor_card.dart';

class WorkerDashboard extends StatefulWidget {
  const WorkerDashboard({Key? key}) : super(key: key);

  @override
  _WorkerDashboardState createState() => _WorkerDashboardState();
}

class _WorkerDashboardState extends State<WorkerDashboard> {
  String _machineStatus = 'locked'; // Mock state: locked, unlocked, alert
  bool _myLockActive = true;

  void _toggleLock() {
    showModalBottomSheet(
      context: context,
      backgroundColor: const Color(0xFF16213E),
      builder: (ctx) {
        return Padding(
          padding: const EdgeInsets.all(24.0),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                _myLockActive ? 'Confirm Unlock' : 'Confirm Lock',
                style: const TextStyle(fontSize: 22, fontWeight: FontWeight.bold, color: Colors.white),
              ),
              const SizedBox(height: 20),
              Text(
                'Machine: Press Machine A\nTime: ${DateTime.now().toIso8601String().split('T')[1].substring(0,5)}\nWorker: John Doe',
                textAlign: TextAlign.center,
                style: const TextStyle(color: Colors.grey, fontSize: 16),
              ),
              const SizedBox(height: 30),
              ElevatedButton(
                onPressed: () {
                  setState(() {
                    _myLockActive = !_myLockActive;
                    _machineStatus = _myLockActive ? 'locked' : 'unlocked';
                  });
                  Navigator.pop(ctx);
                },
                child: Text(_myLockActive ? 'UNLOCK OFF' : 'APPLY LOCK'),
              )
            ],
          ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Worker Dashboard'),
        actions: [
          IconButton(onPressed: () {}, icon: const Icon(Icons.notifications)),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () async {},
        child: SingleChildScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.all(16.0),
          child: Column(
            children: [
              // Main Indicator
              SizedBox(
                height: MediaQuery.of(context).size.height * 0.4,
                child: Center(
                  child: StatusIndicator(status: _machineStatus),
                ),
              ),
              const SizedBox(height: 24),

              // Action Card
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16.0),
                  child: Column(
                    children: [
                      Text(
                        _myLockActive ? "You have locked this machine" : "You have not locked this machine",
                        style: const TextStyle(fontSize: 16),
                      ),
                      const SizedBox(height: 16),
                      ElevatedButton(
                        onPressed: _machineStatus == 'alert' ? null : _toggleLock,
                        style: ElevatedButton.styleFrom(
                          backgroundColor: _myLockActive ? Colors.green : Colors.red,
                        ),
                        child: Text(_myLockActive ? 'UNLOCK MACHINE' : 'LOCK MACHINE'),
                      )
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 24),

              // Sensors Grid
              GridView.count(
                crossAxisCount: 2,
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                childAspectRatio: 1.5,
                crossAxisSpacing: 16,
                mainAxisSpacing: 16,
                children: const [
                  SensorCard(title: 'Temperature', value: '38°C', type: 'temp', isAlert: false),
                  SensorCard(title: 'Humidity', value: '45%', type: 'humidity', isAlert: false),
                  SensorCard(title: 'Gas Level', value: '150 ppm', type: 'gas', isAlert: false),
                  SensorCard(title: 'Flame', value: 'None', type: 'flame', isAlert: false),
                ],
              ),
              const SizedBox(height: 24),

              // Activity Log
              const Align(
                alignment: Alignment.centerLeft,
                child: Text('My Activity Log', style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
              ),
              const SizedBox(height: 8),
              ListView.builder(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                itemCount: 3,
                itemBuilder: (context, index) {
                  return ListTile(
                    leading: Icon(index == 0 ? Icons.lock : Icons.lock_open, color: Colors.grey),
                    title: Text(index == 0 ? 'Locked Machine' : 'Unlocked Machine'),
                    subtitle: Text('Today, 10:${30 - index} AM'),
                  );
                },
              )
            ],
          ),
        ),
      ),
    );
  }
}
