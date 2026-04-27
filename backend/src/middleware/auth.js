const admin = require('firebase-admin');

const verifyFirebaseToken = async (req, res, next) => {
  if (!admin.apps.length) {
    // Mock user for local development when Firebase is not configured
    req.user = { uid: 'mock-supervisor-123', email: 'supervisor@loto.local' };
    return next();
  }

  const token = req.headers.authorization?.split('Bearer ')[1];
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized, no token provided' });
  }

  try {
    const decodedToken = await admin.auth().verifyIdToken(token);
    req.user = decodedToken;
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Invalid token' });
  }
};

const roleGuard = (role) => {
  return async (req, res, next) => {
    if (!admin.apps.length) {
      // Mock role logic
      if (role === 'supervisor' && req.user?.uid === 'mock-supervisor-123') {
        return next();
      }
      if (role !== 'supervisor') return next();
      return res.status(403).json({ error: 'Forbidden, insufficient permissions' });
    }

    try {
      const userDoc = await admin.firestore().collection('users').doc(req.user.uid).get();
      if (!userDoc.exists || userDoc.data().role !== role) {
        return res.status(403).json({ error: 'Forbidden, insufficient permissions' });
      }
      next();
    } catch (e) {
      return res.status(500).json({ error: 'Internal Server Error' });
    }
  };
};

module.exports = { verifyFirebaseToken, roleGuard };
