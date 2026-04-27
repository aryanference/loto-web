const express = require('express');
const router = express.Router();
const store = require('../services/mockStore');
const mqttService = require('../services/mqttService');

// ════════════════════════════════════════════
//  AUTH
// ════════════════════════════════════════════
router.post('/auth/login', (req, res) => {
  const { rfidUid, role } = req.body;
  if (!rfidUid) return res.status(400).json({ error: 'Missing RFID UID' });

  const user = store.users.find(u => u.rfidUid === rfidUid);
  if (!user) return res.status(404).json({ error: 'Worker not found for this RFID' });

  // Optionally validate role
  if (role && user.role !== role) {
    return res.status(403).json({ error: `User ${user.name} does not have ${role} role` });
  }

  res.json({
    token: `mock-token-${user.id}`,
    user: { ...user }
  });
});

router.get('/auth/worker/:rfid', (req, res) => {
  const user = store.users.find(u => u.rfidUid === req.params.rfid);
  if (!user) return res.status(404).json({ error: 'Worker not found' });
  res.json(user);
});

// ════════════════════════════════════════════
//  MACHINES
// ════════════════════════════════════════════
router.get('/machines', (req, res) => {
  // Enrich with active lock lists
  const machines = store.machines.map(m => ({
    ...m,
    activeLocks: store.activeLocks.filter(l => l.machineId === m.id && l.isActive),
    sensors: store.sensorSnapshots[m.id] || null
  }));
  res.json(machines);
});

router.get('/machines/:id', (req, res) => {
  const machine = store.machines.find(m => m.id === req.params.id);
  if (!machine) return res.status(404).json({ error: 'Machine not found' });

  res.json({
    ...machine,
    activeLocks: store.activeLocks.filter(l => l.machineId === machine.id && l.isActive),
    sensors: store.sensorSnapshots[machine.id] || null
  });
});

router.post('/machines/:id/lock', (req, res) => {
  const machine = store.machines.find(m => m.id === req.params.id);
  if (!machine) return res.status(404).json({ error: 'Machine not found' });

  const workerId = req.body.workerId || 'worker-001';
  const worker = store.users.find(u => u.id === workerId);
  const workerName = worker ? worker.name : 'Unknown';

  // Check if worker already has an active lock on this machine
  const existingLock = store.activeLocks.find(
    l => l.machineId === machine.id && l.workerId === workerId && l.isActive
  );
  if (existingLock) {
    return res.status(400).json({ error: 'You already have an active lock on this machine' });
  }

  // Create lock
  const lock = {
    id: store.uid(),
    machineId: machine.id,
    workerId,
    workerName,
    appliedAt: new Date().toISOString(),
    isActive: true
  };
  store.activeLocks.push(lock);

  // Update machine
  machine.status = 'locked';
  machine.activeLockCount = store.activeLocks.filter(l => l.machineId === machine.id && l.isActive).length;
  machine.lastUpdated = new Date().toISOString();

  // Activity log
  const log = {
    id: store.uid(),
    workerId,
    workerName,
    machineId: machine.id,
    machineName: machine.name,
    action: 'lock',
    timestamp: new Date().toISOString(),
    note: null
  };
  store.activityLogs.unshift(log);

  // MQTT publish
  mqttService.publish(`loto/machine/${machine.id}/lock`, { workerId, action: 'lock', timestamp: log.timestamp });

  // SSE broadcast
  mqttService._broadcast({ type: 'lock', lock, machine: { id: machine.id, status: machine.status, activeLockCount: machine.activeLockCount } });

  res.json({ message: 'Machine locked successfully', lock, machine });
});

router.post('/machines/:id/unlock', (req, res) => {
  const machine = store.machines.find(m => m.id === req.params.id);
  if (!machine) return res.status(404).json({ error: 'Machine not found' });

  const workerId = req.body.workerId || 'worker-001';
  const worker = store.users.find(u => u.id === workerId);
  const workerName = worker ? worker.name : 'Unknown';

  // Find and deactivate lock
  const lock = store.activeLocks.find(
    l => l.machineId === machine.id && l.workerId === workerId && l.isActive
  );
  if (!lock) {
    return res.status(400).json({ error: 'No active lock found for this worker on this machine' });
  }
  lock.isActive = false;

  // Update machine
  machine.activeLockCount = store.activeLocks.filter(l => l.machineId === machine.id && l.isActive).length;
  machine.status = machine.activeLockCount > 0 ? 'locked' : 'unlocked';
  machine.lastUpdated = new Date().toISOString();

  // Activity log
  const log = {
    id: store.uid(),
    workerId,
    workerName,
    machineId: machine.id,
    machineName: machine.name,
    action: 'unlock',
    timestamp: new Date().toISOString(),
    note: null
  };
  store.activityLogs.unshift(log);

  mqttService.publish(`loto/machine/${machine.id}/unlock`, { workerId, action: 'unlock', timestamp: log.timestamp });
  mqttService._broadcast({ type: 'unlock', machine: { id: machine.id, status: machine.status, activeLockCount: machine.activeLockCount } });

  res.json({ message: 'Machine unlocked successfully', machine });
});

router.post('/machines/:id/override', (req, res) => {
  const machine = store.machines.find(m => m.id === req.params.id);
  if (!machine) return res.status(404).json({ error: 'Machine not found' });

  const supervisorId = req.body.supervisorId || 'supervisor-001';
  const reason = req.body.reason || 'Emergency override';

  // Force lock machine
  machine.status = 'locked';
  machine.lastUpdated = new Date().toISOString();

  const emergency = {
    id: store.uid(),
    supervisorId,
    machineId: machine.id,
    machineName: machine.name,
    reason,
    timestamp: new Date().toISOString()
  };
  store.emergencies.push(emergency);

  // Log
  store.activityLogs.unshift({
    id: store.uid(),
    workerId: supervisorId,
    workerName: 'Supervisor',
    machineId: machine.id,
    machineName: machine.name,
    action: 'override',
    timestamp: emergency.timestamp,
    note: reason
  });

  mqttService.publish(`loto/machine/${machine.id}/override`, { supervisorId, reason, timestamp: emergency.timestamp });
  mqttService._broadcast({ type: 'override', emergency, machine: { id: machine.id, status: 'locked' } });

  res.json({ message: 'Emergency lockdown executed', emergency });
});

// ════════════════════════════════════════════
//  WORKERS (supervisor operations)
// ════════════════════════════════════════════
router.get('/workers', (req, res) => {
  res.json(store.users);
});

router.post('/workers', (req, res) => {
  const { name, rfidUid, role } = req.body;
  if (!name || !rfidUid) return res.status(400).json({ error: 'Name and RFID UID are required' });

  const existing = store.users.find(u => u.rfidUid === rfidUid);
  if (existing) return res.status(409).json({ error: 'A worker with this RFID already exists' });

  const worker = {
    id: store.uid(),
    name,
    rfidUid,
    role: role || 'worker',
    faceId: null,
    isActive: true,
    fcmToken: '',
    createdAt: new Date().toISOString()
  };
  store.users.push(worker);
  res.json({ message: 'Worker added', worker });
});

router.put('/workers/:id', (req, res) => {
  const worker = store.users.find(u => u.id === req.params.id);
  if (!worker) return res.status(404).json({ error: 'Worker not found' });

  Object.assign(worker, req.body, { id: worker.id }); // preserve id
  res.json({ message: 'Worker updated', worker });
});

router.delete('/workers/:id', (req, res) => {
  const index = store.users.findIndex(u => u.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: 'Worker not found' });

  store.users.splice(index, 1);
  res.json({ message: 'Worker deleted' });
});

// ════════════════════════════════════════════
//  SENSORS
// ════════════════════════════════════════════
router.get('/sensors/:machineId/latest', (req, res) => {
  const data = store.sensorSnapshots[req.params.machineId];
  if (!data) return res.status(404).json({ error: 'No sensor data for this machine' });
  res.json(data);
});

// ════════════════════════════════════════════
//  ALERTS
// ════════════════════════════════════════════
router.get('/alerts', (req, res) => {
  res.json(store.alerts);
});

router.get('/alerts/active', (req, res) => {
  res.json(store.alerts.filter(a => !a.isResolved));
});

router.put('/alerts/:id/resolve', (req, res) => {
  const alert = store.alerts.find(a => a.id === req.params.id);
  if (!alert) return res.status(404).json({ error: 'Alert not found' });

  alert.isResolved = true;
  alert.resolvedBy = req.body.resolvedBy || 'supervisor-001';
  alert.resolvedAt = new Date().toISOString();

  // If machine was in alert, reset to locked
  const machine = store.machines.find(m => m.id === alert.machineId);
  if (machine && machine.status === 'alert') {
    const hasMore = store.alerts.some(a => a.machineId === machine.id && !a.isResolved);
    if (!hasMore) machine.status = machine.activeLockCount > 0 ? 'locked' : 'unlocked';
  }

  mqttService._broadcast({ type: 'alert_resolved', alert });
  res.json({ message: 'Alert resolved', alert });
});

// ════════════════════════════════════════════
//  ACTIVITY LOGS
// ════════════════════════════════════════════
router.get('/logs', (req, res) => {
  res.json(store.activityLogs);
});

router.get('/logs/worker/:workerId', (req, res) => {
  res.json(store.activityLogs.filter(l => l.workerId === req.params.workerId));
});

router.get('/logs/machine/:machineId', (req, res) => {
  res.json(store.activityLogs.filter(l => l.machineId === req.params.machineId));
});

// ════════════════════════════════════════════
//  SSE — Real-Time Event Stream
// ════════════════════════════════════════════
router.get('/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  // Send initial state
  res.write(`data: ${JSON.stringify({ type: 'init', machines: store.machines, sensors: store.sensorSnapshots })}\n\n`);

  mqttService.addListener(res);
});

module.exports = router;
