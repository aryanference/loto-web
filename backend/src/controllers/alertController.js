const admin = require('firebase-admin');

exports.getActiveAlerts = async (req, res) => {
  if (!admin.apps.length) return res.json([]);
  try {
    const snapshot = await admin.firestore().collection('alerts')
      .where('isResolved', '==', false)
      .orderBy('createdAt', 'desc')
      .get();
      
    const alerts = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    res.json(alerts);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.resolveAlert = async (req, res) => {
  if (!admin.apps.length) return res.json({ success: true });
  try {
    await admin.firestore().collection('alerts').doc(req.params.id).update({
      isResolved: true,
      resolvedBy: req.user.uid,
      resolvedAt: admin.firestore.FieldValue.serverTimestamp()
    });
    res.json({ message: 'Alert resolved' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};
