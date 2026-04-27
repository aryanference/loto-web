const admin = require('firebase-admin');
const mqttService = require('../services/mqttService');

exports.getAllMachines = async (req, res) => {
  if (!admin.apps.length) return res.json([]);
  try {
    const snapshot = await admin.firestore().collection('machines').get();
    const machines = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    res.json(machines);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.getMachine = async (req, res) => {
  if (!admin.apps.length) return res.json({});
  try {
    const doc = await admin.firestore().collection('machines').doc(req.params.id).get();
    if (!doc.exists) return res.status(404).json({ error: 'Not found' });
    res.json({ id: doc.id, ...doc.data() });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.lockMachine = async (req, res) => {
  if (!admin.apps.length) return res.json({ success: true });
  const db = admin.firestore();
  const machineId = req.params.id;
  const workerId = req.user.uid;

  try {
    const userDoc = await db.collection('users').doc(workerId).get();
    const workerName = userDoc.data().name;

    // Publish MQTT
    mqttService.publish(`loto/machine/${machineId}/lock`, { workerId, action: 'lock', timestamp: new Date().toISOString() });
    
    const batch = db.batch();
    const lockRef = db.collection('active_locks').doc();
    batch.set(lockRef, {
      machineId,
      workerId,
      workerName,
      appliedAt: admin.firestore.FieldValue.serverTimestamp(),
      isActive: true
    });

    const machineRef = db.collection('machines').doc(machineId);
    batch.update(machineRef, {
      status: 'locked',
      activeLockCount: admin.firestore.FieldValue.increment(1)
    });

    const activityRef = db.collection('activity_logs').doc();
    batch.set(activityRef, {
      workerId,
      workerName,
      machineId,
      action: 'lock',
      timestamp: admin.firestore.FieldValue.serverTimestamp()
    });

    await batch.commit();
    res.json({ message: 'Machine locked successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.unlockMachine = async (req, res) => {
  if (!admin.apps.length) return res.json({ success: true });
  const db = admin.firestore();
  const machineId = req.params.id;
  const workerId = req.user.uid;

  try {
    const activeLockQuery = await db.collection('active_locks')
      .where('machineId', '==', machineId)
      .where('workerId', '==', workerId)
      .where('isActive', '==', true)
      .get();

    if (activeLockQuery.empty) {
      return res.status(400).json({ error: 'No active lock found for this user and machine.' });
    }

    mqttService.publish(`loto/machine/${machineId}/unlock`, { workerId, action: 'unlock', timestamp: new Date().toISOString() });

    const batch = db.batch();
    activeLockQuery.forEach(doc => {
      batch.update(doc.ref, { isActive: false });
    });

    const machineRef = db.collection('machines').doc(machineId);
    batch.update(machineRef, {
      status: 'unlocked',
      activeLockCount: admin.firestore.FieldValue.increment(-1)
    });

    const activityRef = db.collection('activity_logs').doc();
    batch.set(activityRef, {
      workerId,
      workerName: req.user.name || 'Worker',
      machineId,
      action: 'unlock',
      timestamp: admin.firestore.FieldValue.serverTimestamp()
    });

    await batch.commit();
    res.json({ message: 'Machine unlocked successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.overrideLock = async (req, res) => {
  if (!admin.apps.length) return res.json({ success: true });
  const db = admin.firestore();
  const machineId = req.params.id;
  
  try {
    mqttService.publish(`loto/machine/${machineId}/override`, { supervisorId: req.user.uid, reason: req.body.reason, timestamp: new Date().toISOString() });
    
    await db.collection('emergencies').add({
      supervisorId: req.user.uid,
      machineId,
      reason: req.body.reason,
      timestamp: admin.firestore.FieldValue.serverTimestamp()
    });

    await db.collection('machines').doc(machineId).update({
      status: 'locked'
    });

    const payload = {
      notification: { title: "Emergency Override", body: "A supervisor has force-locked the machine!" },
      topic: `machine_${machineId}`
    };
    await admin.messaging().send(payload);

    res.json({ message: 'Emergency lockdown executed' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};
