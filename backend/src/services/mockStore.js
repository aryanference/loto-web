// ─────────────────────────────────────────────
//  In-Memory Mock Data Store
//  Provides fully functional local dev without Firebase
// ─────────────────────────────────────────────

const crypto = require('crypto');

function uid() {
  return crypto.randomBytes(8).toString('hex');
}

const store = {
  // ── Users / Workers ──
  users: [
    {
      id: 'worker-001',
      name: 'John Doe',
      rfidUid: 'A1B2C3D4',
      role: 'worker',
      faceId: null,
      isActive: true,
      fcmToken: '',
      createdAt: new Date('2025-01-15').toISOString()
    },
    {
      id: 'worker-002',
      name: 'Jane Smith',
      rfidUid: 'E5F6G7H8',
      role: 'worker',
      faceId: null,
      isActive: true,
      fcmToken: '',
      createdAt: new Date('2025-03-10').toISOString()
    },
    {
      id: 'supervisor-001',
      name: 'Admin Kumar',
      rfidUid: 'Z9Y8X7W6',
      role: 'supervisor',
      faceId: null,
      isActive: true,
      fcmToken: '',
      createdAt: new Date('2024-11-01').toISOString()
    }
  ],

  // ── Machines ──
  machines: [
    {
      id: 'machine-A',
      name: 'CNC Press Machine A',
      location: 'Bay 1 — Floor 2',
      status: 'locked',
      activeLockCount: 1,
      cameraStreamUrl: '',
      lastUpdated: new Date().toISOString()
    },
    {
      id: 'machine-B',
      name: 'Hydraulic Cutter B',
      location: 'Bay 3 — Floor 1',
      status: 'unlocked',
      activeLockCount: 0,
      cameraStreamUrl: '',
      lastUpdated: new Date().toISOString()
    },
    {
      id: 'machine-C',
      name: 'Welding Station C',
      location: 'Bay 5 — Floor 2',
      status: 'unlocked',
      activeLockCount: 0,
      cameraStreamUrl: '',
      lastUpdated: new Date().toISOString()
    }
  ],

  // ── Active Locks ──
  activeLocks: [
    {
      id: 'lock-001',
      machineId: 'machine-A',
      workerId: 'worker-001',
      workerName: 'John Doe',
      appliedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
      isActive: true
    }
  ],

  // ── Sensor Readings (latest snapshot per machine) ──
  sensorSnapshots: {
    'machine-A': { temperature: 38, humidity: 45, gasLevel: 120, flameDetected: false, timestamp: new Date().toISOString() },
    'machine-B': { temperature: 42, humidity: 52, gasLevel: 85, flameDetected: false, timestamp: new Date().toISOString() },
    'machine-C': { temperature: 35, humidity: 60, gasLevel: 95, flameDetected: false, timestamp: new Date().toISOString() }
  },

  // ── Alerts ──
  alerts: [
    {
      id: 'alert-001',
      machineId: 'machine-B',
      machineName: 'Hydraulic Cutter B',
      alertType: 'gas',
      sensorValue: 520,
      threshold: 500,
      isResolved: true,
      resolvedBy: 'supervisor-001',
      createdAt: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
      resolvedAt: new Date(Date.now() - 2.5 * 60 * 60 * 1000).toISOString()
    },
    {
      id: 'alert-002',
      machineId: 'machine-C',
      machineName: 'Welding Station C',
      alertType: 'temperature',
      sensorValue: 72,
      threshold: 65,
      isResolved: true,
      resolvedBy: 'supervisor-001',
      createdAt: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
      resolvedAt: new Date(Date.now() - 23 * 60 * 60 * 1000).toISOString()
    }
  ],

  // ── Activity Logs ──
  activityLogs: [
    {
      id: 'log-001',
      workerId: 'worker-001',
      workerName: 'John Doe',
      machineId: 'machine-A',
      machineName: 'CNC Press Machine A',
      action: 'lock',
      timestamp: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
      note: null
    },
    {
      id: 'log-002',
      workerId: 'worker-002',
      workerName: 'Jane Smith',
      machineId: 'machine-B',
      machineName: 'Hydraulic Cutter B',
      action: 'unlock',
      timestamp: new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString(),
      note: null
    },
    {
      id: 'log-003',
      workerId: 'worker-001',
      workerName: 'John Doe',
      machineId: 'machine-B',
      machineName: 'Hydraulic Cutter B',
      action: 'lock',
      timestamp: new Date(Date.now() - 8 * 60 * 60 * 1000).toISOString(),
      note: null
    },
    {
      id: 'log-004',
      workerId: 'worker-001',
      workerName: 'John Doe',
      machineId: 'machine-B',
      machineName: 'Hydraulic Cutter B',
      action: 'unlock',
      timestamp: new Date(Date.now() - 7 * 60 * 60 * 1000).toISOString(),
      note: null
    }
  ],

  // ── Emergencies ──
  emergencies: [],

  // ── Helper Methods ──
  uid
};

module.exports = store;
