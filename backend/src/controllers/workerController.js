const admin = require('firebase-admin');

exports.getAllWorkers = async (req, res) => {
  if (!admin.apps.length) return res.json([]);
  try {
    const snapshot = await admin.firestore().collection('users').get();
    const workers = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    res.json(workers);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.addWorker = async (req, res) => {
  if (!admin.apps.length) return res.json({ success: true });
  try {
    const { name, rfidUid, role } = req.body;
    // Note: Would use admin.auth().createUser in a real system.
    const newUserRef = await admin.firestore().collection('users').add({
      name,
      rfidUid,
      role: role || 'worker',
      faceId: null,
      isActive: true,
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    });
    
    // Trigger face enrollment via MQTT
    const mqttService = require('../services/mqttService');
    mqttService.publish(`loto/enroll/${newUserRef.id}`, { cmd: 'enroll', workerId: newUserRef.id });

    res.json({ id: newUserRef.id, message: 'Worker added. Face enrollment triggered.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.updateWorker = async (req, res) => {
  if (!admin.apps.length) return res.json({ success: true });
  try {
    await admin.firestore().collection('users').doc(req.params.id).update(req.body);
    res.json({ message: 'Worker updated successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.deleteWorker = async (req, res) => {
  if (!admin.apps.length) return res.json({ success: true });
  try {
    await admin.firestore().collection('users').doc(req.params.id).delete();
    // Delete from Auth as well ideally
    res.json({ message: 'Worker deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};
