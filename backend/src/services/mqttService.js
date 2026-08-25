const mqtt = require('mqtt');
const store = require('./mockStore');

class MqttService {
  constructor() {
    this.client = null;
    this.brokerUrl = process.env.MQTT_BROKER_URL || 'mqtt://test.mosquitto.org';
    this.listeners = []; // SSE subscribers
  }

  connect() {
    this.client = mqtt.connect(this.brokerUrl, {
      reconnectPeriod: 5000,
      connectTimeout: 10000
    });

    this.client.on('connect', () => {
      console.log('📡 Connected to MQTT broker.');
      this.client.subscribe('loto/sensors/#');
      this.client.subscribe('loto/machine/+/status');
      this.client.subscribe('loto/alerts/#');
      this.client.subscribe('loto/auth/+/result');
    });

    this.client.on('error', (err) => {
      console.error('MQTT Error:', err.message);
    });

    this.client.on('message', (topic, message) => {
      let payload;
      try {
        payload = JSON.parse(message.toString());
      } catch (e) {
        console.warn('MQTT: Malformed JSON on topic', topic);
        return; // Don't crash on bad payloads
      }

      const topicParts = topic.split('/');
      try {
        if (topic.startsWith('loto/sensors/')) {
          this.handleSensorData(topicParts[2], payload);
        } else if (topic.includes('/status')) {
          this.handleStatusUpdate(topicParts[2], payload);
        }
      } catch (error) {
        console.error('Error handling MQTT message:', error);
      }
    });

    // Start local sensor simulator for demo purposes
    // this._startSensorSimulator();
  }

  handleSensorData(machineId, data) {
    // Update mock store
    store.sensorSnapshots[machineId] = {
      temperature: data.temperature,
      humidity: data.humidity,
      gasLevel: data.gas || data.gasLevel,
      flameDetected: data.flame || data.flameDetected || false,
      timestamp: new Date().toISOString()
    };

    // Check thresholds — create alerts
    if (data.temperature > 65) this._createAlert(machineId, 'temperature', data.temperature, 65);
    if ((data.gas || data.gasLevel) > 500) this._createAlert(machineId, 'gas', data.gas || data.gasLevel, 500);
    if (data.flame || data.flameDetected) this._createAlert(machineId, 'flame', 1, 0);

    // Notify SSE listeners
    this._broadcast({ type: 'sensor', machineId, data: store.sensorSnapshots[machineId] });
  }

  _createAlert(machineId, alertType, value, threshold) {
    const machine = store.machines.find(m => m.id === machineId);
    const alert = {
      id: store.uid(),
      machineId,
      machineName: machine ? machine.name : machineId,
      alertType,
      sensorValue: value,
      threshold,
      isResolved: false,
      resolvedBy: null,
      createdAt: new Date().toISOString(),
      resolvedAt: null
    };
    store.alerts.unshift(alert);

    // Set machine to alert status
    if (machine) {
      machine.status = 'alert';
      machine.lastUpdated = new Date().toISOString();
    }

    this._broadcast({ type: 'alert', alert });
  }

  handleStatusUpdate(machineId, data) {
    const machine = store.machines.find(m => m.id === machineId);
    if (machine) {
      machine.status = data.status;
      machine.lastUpdated = new Date().toISOString();
    }
  }

  publish(topic, message) {
    if (this.client && this.client.connected) {
      this.client.publish(topic, JSON.stringify(message));
    }
  }

  // ── SSE (Server-Sent Events) support ──
  addListener(res) {
    this.listeners.push(res);
    res.on('close', () => {
      this.listeners = this.listeners.filter(l => l !== res);
    });
  }

  _broadcast(data) {
    const payload = `data: ${JSON.stringify(data)}\n\n`;
    this.listeners.forEach(res => {
      try { res.write(payload); } catch (e) { /* client gone */ }
    });
  }

  // ── Sensor Simulator (for local demo) ──
  _startSensorSimulator() {
    setInterval(() => {
      store.machines.forEach(machine => {
        const prev = store.sensorSnapshots[machine.id] || {};
        const temp = Math.round((prev.temperature || 36) + (Math.random() - 0.48) * 3);
        const hum  = Math.round((prev.humidity || 50) + (Math.random() - 0.5) * 4);
        const gas  = Math.round((prev.gasLevel || 100) + (Math.random() - 0.45) * 20);
        const flame = Math.random() < 0.005; // rare flame event

        const snapshot = {
          temperature: Math.max(20, Math.min(90, temp)),
          humidity: Math.max(20, Math.min(95, hum)),
          gasLevel: Math.max(0, Math.min(800, gas)),
          flameDetected: flame,
          timestamp: new Date().toISOString()
        };

        store.sensorSnapshots[machine.id] = snapshot;

        // Check danger thresholds
        if (snapshot.temperature > 65) this._createAlert(machine.id, 'temperature', snapshot.temperature, 65);
        if (snapshot.gasLevel > 500)    this._createAlert(machine.id, 'gas', snapshot.gasLevel, 500);
        if (snapshot.flameDetected)     this._createAlert(machine.id, 'flame', 1, 0);

        this._broadcast({ type: 'sensor', machineId: machine.id, data: snapshot });
      });
    }, 5000); // Every 5 seconds, matching the ESP32 publish rate
  }
}

module.exports = new MqttService();
