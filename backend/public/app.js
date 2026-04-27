/* ═══════════════════════════════════════════
   SMART LOTO — Application Logic
   ═══════════════════════════════════════════ */

// ── State ──
let currentUser = null;
let currentPage = 'dashboard';
let machines = [];
let sensorData = {};
let activityLogs = [];
let alerts = [];
let workers = [];
let eventSource = null;

// ═══════════════════════════════════════════
//  LOGIN
// ═══════════════════════════════════════════

function selectRole(role) {
  document.querySelectorAll('.role-btn').forEach(b => b.classList.remove('active'));
  document.querySelector(`.role-btn[data-role="${role}"]`).classList.add('active');
}

function getSelectedRole() {
  return document.querySelector('.role-btn.active')?.dataset.role || 'worker';
}

// Auto-lookup worker name on RFID input
document.getElementById('rfidInput').addEventListener('input', async function () {
  const rfid = this.value.trim().toUpperCase();
  const nameGroup = document.getElementById('workerNameGroup');
  const nameField = document.getElementById('workerNameDisplay');

  if (rfid.length >= 4) {
    try {
      const res = await fetch(`/api/auth/worker/${rfid}`);
      if (res.ok) {
        const user = await res.json();
        nameField.value = user.name;
        nameGroup.style.display = 'block';
        // Auto-select role
        selectRole(user.role);
      } else {
        nameGroup.style.display = 'none';
      }
    } catch (e) {
      nameGroup.style.display = 'none';
    }
  } else {
    nameGroup.style.display = 'none';
  }
});

async function handleLogin(e) {
  e.preventDefault();
  const btn = document.getElementById('loginBtn');
  const rfid = document.getElementById('rfidInput').value.trim().toUpperCase();
  const role = getSelectedRole();

  if (!rfid) return showToast('Enter your RFID UID', 'error');

  btn.disabled = true;
  btn.innerHTML = '<span class="material-icons-round" style="animation: spin 1s linear infinite">autorenew</span> Authenticating...';

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rfidUid: rfid, role })
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    currentUser = data.user;
    showToast(`Welcome, ${currentUser.name}!`, 'success');
    initApp();
  } catch (err) {
    showToast(err.message || 'Authentication failed', 'error');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<span class="material-icons-round">login</span> AUTHENTICATE';
  }
}

function logout() {
  currentUser = null;
  if (eventSource) { eventSource.close(); eventSource = null; }
  document.getElementById('appShell').classList.add('hidden');
  document.getElementById('loginScreen').classList.remove('hidden');
  document.getElementById('rfidInput').value = '';
  document.getElementById('workerNameGroup').style.display = 'none';
}

// ═══════════════════════════════════════════
//  APP INIT
// ═══════════════════════════════════════════

function initApp() {
  document.getElementById('loginScreen').classList.add('hidden');
  document.getElementById('appShell').classList.remove('hidden');

  // Set user info
  document.getElementById('userName').textContent = currentUser.name;
  document.getElementById('userRole').textContent = currentUser.role;

  // Build navigation
  buildNav();

  // Connect SSE for real-time updates
  connectSSE();

  // Load initial data
  loadData();
}

function buildNav() {
  const nav = document.getElementById('navLinks');
  const isSuper = currentUser.role === 'supervisor';

  const items = isSuper ? [
    { id: 'dashboard', icon: 'dashboard', label: 'Dashboard' },
    { id: 'workers', icon: 'people', label: 'Workers' },
    { id: 'alerts', icon: 'notification_important', label: 'Alerts' },
    { id: 'logs', icon: 'history', label: 'Activity Logs' }
  ] : [
    { id: 'dashboard', icon: 'dashboard', label: 'Dashboard' },
    { id: 'sensors', icon: 'sensors', label: 'Sensors' },
    { id: 'logs', icon: 'history', label: 'My Logs' }
  ];

  nav.innerHTML = items.map(item =>
    `<a class="nav-item ${item.id === 'dashboard' ? 'active' : ''}" data-page="${item.id}" onclick="navigate('${item.id}')">
      <span class="material-icons-round">${item.icon}</span> ${item.label}
    </a>`
  ).join('');
}

function navigate(page) {
  currentPage = page;
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.querySelector(`.nav-item[data-page="${page}"]`)?.classList.add('active');
  renderPage();
}

async function loadData() {
  try {
    const [machinesRes, logsRes, alertsRes, workersRes] = await Promise.all([
      fetch('/api/machines'),
      fetch('/api/logs'),
      fetch('/api/alerts'),
      fetch('/api/workers')
    ]);

    machines = await machinesRes.json();
    activityLogs = await logsRes.json();
    alerts = await alertsRes.json();
    workers = await workersRes.json();

    // Build sensor data map
    machines.forEach(m => {
      if (m.sensors) sensorData[m.id] = m.sensors;
    });

    renderPage();
  } catch (e) {
    showToast('Failed to load data', 'error');
    console.error(e);
  }
}

// ═══════════════════════════════════════════
//  SSE — Real-Time Event Stream
// ═══════════════════════════════════════════

function connectSSE() {
  if (eventSource) eventSource.close();
  eventSource = new EventSource('/api/events');

  eventSource.onmessage = (event) => {
    const data = JSON.parse(event.data);

    switch (data.type) {
      case 'init':
        // Initial state already loaded via REST
        break;

      case 'sensor':
        sensorData[data.machineId] = data.data;
        if (currentPage === 'dashboard' || currentPage === 'sensors') {
          updateSensorUI(data.machineId, data.data);
        }
        // Check for alert-level values
        if (data.data.temperature > 65 || data.data.gasLevel > 500 || data.data.flameDetected) {
          const machine = machines.find(m => m.id === data.machineId);
          if (machine) machine.status = 'alert';
          if (currentPage === 'dashboard') updateStatusOrb();
        }
        break;

      case 'alert':
        alerts.unshift(data.alert);
        showToast(`⚠️ ${data.alert.alertType.toUpperCase()} alert on ${data.alert.machineName || data.alert.machineId}!`, 'warning');
        if (currentPage === 'alerts') renderPage();
        break;

      case 'alert_resolved':
        const idx = alerts.findIndex(a => a.id === data.alert.id);
        if (idx >= 0) alerts[idx] = data.alert;
        break;

      case 'lock':
      case 'unlock':
        // Refresh machines
        loadData();
        break;

      case 'override':
        showToast('🚨 EMERGENCY OVERRIDE activated!', 'error');
        loadData();
        break;
    }
  };

  eventSource.onerror = () => {
    console.warn('SSE connection lost, reconnecting in 5s...');
    setTimeout(connectSSE, 5000);
  };
}

// ═══════════════════════════════════════════
//  PAGE RENDERER
// ═══════════════════════════════════════════

function renderPage() {
  const main = document.getElementById('mainContent');
  const isSuper = currentUser.role === 'supervisor';

  switch (currentPage) {
    case 'dashboard':
      main.innerHTML = isSuper ? renderSupervisorDashboard() : renderWorkerDashboard();
      break;
    case 'sensors':
      main.innerHTML = renderSensorsPage();
      break;
    case 'logs':
      main.innerHTML = renderLogsPage();
      break;
    case 'workers':
      main.innerHTML = renderWorkersPage();
      break;
    case 'alerts':
      main.innerHTML = renderAlertsPage();
      break;
    default:
      main.innerHTML = '<p>Page not found</p>';
  }
}

// ═══════════════════════════════════════════
//  WORKER DASHBOARD
// ═══════════════════════════════════════════

function renderWorkerDashboard() {
  const machine = machines[0] || { id: 'machine-A', name: 'Machine A', status: 'locked', activeLockCount: 0 };
  const myLock = (machine.activeLocks || []).find(l => l.workerId === currentUser.id && l.isActive);
  const sensors = sensorData[machine.id] || { temperature: 0, humidity: 0, gasLevel: 0, flameDetected: false };

  const statusClass = machine.status === 'unlocked' ? 'safe' : machine.status === 'alert' ? 'alert' : 'locked';
  const statusIcon = machine.status === 'unlocked' ? 'lock_open' : machine.status === 'alert' ? 'warning' : 'lock';
  const statusText = machine.status === 'unlocked' ? 'SAFE' : machine.status === 'alert' ? 'HAZARD' : 'LOCKED';
  const statusColor = machine.status === 'unlocked' ? 'var(--green)' : machine.status === 'alert' ? 'var(--amber)' : 'var(--red)';

  const myLogs = activityLogs.filter(l => l.workerId === currentUser.id).slice(0, 10);

  return `
    <div class="page-header">
      <h2>${machine.name}</h2>
      <span style="color:var(--text-3);font-size:13px">${machine.location || ''}</span>
    </div>
    <div class="worker-grid">
      <div>
        <div class="status-panel">
          <div class="status-orb ${statusClass}" id="statusOrb">
            <span class="material-icons-round">${statusIcon}</span>
            <div class="status-label" style="color:${statusColor}">${statusText}</div>
          </div>
          <p class="status-info" id="statusInfo">${myLock ? `You locked this machine at ${formatTime(myLock.appliedAt)}` : 'You have not locked this machine'}</p>
          <button class="action-btn ${myLock ? 'unlock' : 'lock'}" 
                  id="lockBtn" 
                  onclick="confirmLockAction('${machine.id}', ${myLock ? "'unlock'" : "'lock'"})"
                  ${machine.status === 'alert' ? 'disabled' : ''}>
            <span class="material-icons-round">${myLock ? 'lock_open' : 'lock'}</span>
            ${myLock ? 'UNLOCK MACHINE' : 'APPLY LOCK'}
          </button>
        </div>
        <div class="sensors-grid" id="sensorGrid">
          ${renderSensorCards(machine.id, sensors)}
        </div>
      </div>
      <div class="timeline-panel">
        <h3><span class="material-icons-round" style="font-size:20px">schedule</span> My Activity</h3>
        <ul class="timeline-list" id="timelineList">
          ${myLogs.map(renderTimelineItem).join('') || '<p style="color:var(--text-3);font-size:13px;padding:20px 0">No activity yet</p>'}
        </ul>
      </div>
    </div>
  `;
}

function renderSensorCards(machineId, sensors) {
  const tempClass = sensors.temperature > 60 ? 'danger' : sensors.temperature > 40 ? 'warning' : '';
  const gasClass = sensors.gasLevel > 500 ? 'danger' : sensors.gasLevel > 200 ? 'warning' : '';
  const flameClass = sensors.flameDetected ? 'danger' : '';

  return `
    <div class="sensor-card ${tempClass}" data-sensor="temp" data-machine="${machineId}">
      <div class="sensor-label"><span class="material-icons-round">thermostat</span> Temperature</div>
      <div class="sensor-val">${sensors.temperature}<span class="sensor-unit">°C</span></div>
    </div>
    <div class="sensor-card" data-sensor="hum" data-machine="${machineId}">
      <div class="sensor-label"><span class="material-icons-round">water_drop</span> Humidity</div>
      <div class="sensor-val">${sensors.humidity}<span class="sensor-unit">%</span></div>
    </div>
    <div class="sensor-card ${gasClass}" data-sensor="gas" data-machine="${machineId}">
      <div class="sensor-label"><span class="material-icons-round">air</span> Gas Level</div>
      <div class="sensor-val">${sensors.gasLevel}<span class="sensor-unit">ppm</span></div>
    </div>
    <div class="sensor-card ${flameClass}" data-sensor="flame" data-machine="${machineId}">
      <div class="sensor-label"><span class="material-icons-round">local_fire_department</span> Flame</div>
      <div class="sensor-val">${sensors.flameDetected ? '🔥 DETECTED' : 'None'}</div>
    </div>
  `;
}

function updateSensorUI(machineId, data) {
  // Update sensor cards in-place (no full re-render)
  const cards = document.querySelectorAll(`[data-machine="${machineId}"]`);
  cards.forEach(card => {
    const type = card.dataset.sensor;
    const valEl = card.querySelector('.sensor-val');
    if (!valEl) return;

    card.classList.remove('warning', 'danger');

    switch (type) {
      case 'temp':
        valEl.innerHTML = `${data.temperature}<span class="sensor-unit">°C</span>`;
        if (data.temperature > 60) card.classList.add('danger');
        else if (data.temperature > 40) card.classList.add('warning');
        break;
      case 'hum':
        valEl.innerHTML = `${data.humidity}<span class="sensor-unit">%</span>`;
        break;
      case 'gas':
        valEl.innerHTML = `${data.gasLevel}<span class="sensor-unit">ppm</span>`;
        if (data.gasLevel > 500) card.classList.add('danger');
        else if (data.gasLevel > 200) card.classList.add('warning');
        break;
      case 'flame':
        valEl.innerHTML = data.flameDetected ? '🔥 DETECTED' : 'None';
        if (data.flameDetected) card.classList.add('danger');
        break;
    }
  });
}

function updateStatusOrb() {
  const machine = machines[0];
  if (!machine) return;
  const orb = document.getElementById('statusOrb');
  if (!orb) return;

  orb.classList.remove('locked', 'safe', 'alert');
  const statusClass = machine.status === 'unlocked' ? 'safe' : machine.status === 'alert' ? 'alert' : 'locked';
  orb.classList.add(statusClass);

  const icon = orb.querySelector('.material-icons-round');
  const label = orb.querySelector('.status-label');
  if (machine.status === 'unlocked') {
    icon.textContent = 'lock_open';
    label.textContent = 'SAFE';
    label.style.color = 'var(--green)';
  } else if (machine.status === 'alert') {
    icon.textContent = 'warning';
    label.textContent = 'HAZARD';
    label.style.color = 'var(--amber)';
  } else {
    icon.textContent = 'lock';
    label.textContent = 'LOCKED';
    label.style.color = 'var(--red)';
  }
}

// ═══════════════════════════════════════════
//  LOCK / UNLOCK ACTIONS
// ═══════════════════════════════════════════

function confirmLockAction(machineId, action) {
  const machine = machines.find(m => m.id === machineId) || { name: machineId };
  const now = new Date().toLocaleString();

  showModal(
    action === 'lock' ? '🔒 Confirm Lock' : '🔓 Confirm Unlock',
    `
      <strong>Action:</strong> ${action === 'lock' ? 'Apply Lockout' : 'Remove Lock'}<br>
      <strong>Machine:</strong> ${machine.name}<br>
      <strong>Worker:</strong> ${currentUser.name}<br>
      <strong>Time:</strong> ${now}
    `,
    () => executeLockAction(machineId, action),
    action === 'lock' ? '' : 'green'
  );
}

async function executeLockAction(machineId, action) {
  closeModal();
  try {
    const res = await fetch(`/api/machines/${machineId}/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workerId: currentUser.id })
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    showToast(`Machine ${action === 'lock' ? 'locked' : 'unlocked'} successfully`, 'success');
    await loadData();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ═══════════════════════════════════════════
//  SUPERVISOR DASHBOARD
// ═══════════════════════════════════════════

function renderSupervisorDashboard() {
  const activeAlerts = alerts.filter(a => !a.isResolved);
  const activeLocks = [];
  machines.forEach(m => {
    (m.activeLocks || []).forEach(l => {
      if (l.isActive) activeLocks.push({ ...l, machineName: m.name });
    });
  });

  return `
    <div class="page-header">
      <h2>Supervisor Overview</h2>
      <span style="color:var(--text-3);font-size:13px">${new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</span>
    </div>

    <div class="sup-grid">
      <!-- Machine Overview -->
      <div class="card full-width">
        <div class="card-header">
          <h3><span class="material-icons-round">precision_manufacturing</span> Machine Overview</h3>
        </div>
        <div class="machine-cards">
          ${machines.map(m => {
            const sensors = sensorData[m.id] || {};
            return `
              <div class="machine-card" onclick="navigate('dashboard')">
                <div class="mc-header">
                  <div>
                    <div class="mc-name">${m.name}</div>
                    <div class="mc-location">${m.location}</div>
                  </div>
                  <div class="status-dot ${m.status}"></div>
                </div>
                <div class="mc-stats">
                  <span><span class="material-icons-round">lock</span> ${m.activeLockCount} locks</span>
                  <span><span class="material-icons-round">thermostat</span> ${sensors.temperature || '—'}°C</span>
                  <span><span class="material-icons-round">air</span> ${sensors.gasLevel || '—'} ppm</span>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <!-- Active Locks -->
      <div class="card">
        <div class="card-header">
          <h3><span class="material-icons-round">vpn_key</span> Who Has Locked</h3>
          ${activeLocks.length ? `<span class="count-badge">${activeLocks.length}</span>` : ''}
        </div>
        ${activeLocks.length ? `
          <table class="data-table">
            <thead><tr><th>Worker</th><th>Machine</th><th>Duration</th></tr></thead>
            <tbody>
              ${activeLocks.map(l => `
                <tr>
                  <td style="color:var(--text-1)">${l.workerName}</td>
                  <td>${l.machineName}</td>
                  <td>${timeSince(l.appliedAt)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        ` : '<p style="color:var(--text-3);font-size:13px;text-align:center;padding:20px">No active locks</p>'}
      </div>

      <!-- Live Sensors -->
      <div class="card">
        <div class="card-header">
          <h3><span class="material-icons-round">sensors</span> Live Sensors</h3>
        </div>
        ${machines.map(m => {
          const s = sensorData[m.id] || {};
          return `
            <p style="font-size:12px;color:var(--text-3);margin-bottom:6px;margin-top:10px">${m.name}</p>
            <div class="sensors-grid" style="margin-top:0">
              ${renderSensorCards(m.id, s)}
            </div>
          `;
        }).join('')}
      </div>

      <!-- Emergency Override -->
      <div class="card full-width">
        <button class="emergency-btn" onclick="confirmEmergencyOverride()">
          <span class="material-icons-round">gpp_bad</span>
          <span>EMERGENCY MACHINE LOCKDOWN</span>
        </button>
      </div>
    </div>
  `;
}

function confirmEmergencyOverride() {
  showModal(
    '🚨 Emergency Override',
    `
      <p style="margin-bottom:12px">This will <strong>force lock ALL machines</strong> and notify every active worker.</p>
      <p style="color:var(--amber)">This action is logged and cannot be undone via this interface.</p>
    `,
    async () => {
      closeModal();
      for (const machine of machines) {
        try {
          await fetch(`/api/machines/${machine.id}/override`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ supervisorId: currentUser.id, reason: 'Emergency override from dashboard' })
          });
        } catch (e) { /* continue */ }
      }
      showToast('Emergency lockdown executed on all machines', 'error');
      await loadData();
    }
  );
}

// ═══════════════════════════════════════════
//  SENSORS PAGE (Worker)
// ═══════════════════════════════════════════

function renderSensorsPage() {
  return `
    <div class="page-header"><h2>Sensor Monitoring</h2></div>
    ${machines.map(m => {
      const s = sensorData[m.id] || {};
      return `
        <div class="card" style="margin-bottom:20px">
          <div class="card-header"><h3>${m.name}</h3></div>
          <div class="sensors-grid">${renderSensorCards(m.id, s)}</div>
        </div>
      `;
    }).join('')}
  `;
}

// ═══════════════════════════════════════════
//  LOGS PAGE
// ═══════════════════════════════════════════

function renderLogsPage() {
  const isSuper = currentUser.role === 'supervisor';
  const logs = isSuper ? activityLogs.slice(0, 50) : activityLogs.filter(l => l.workerId === currentUser.id).slice(0, 30);

  return `
    <div class="page-header"><h2>${isSuper ? 'All Activity Logs' : 'My Activity Logs'}</h2></div>
    <div class="card">
      <ul class="timeline-list" style="max-height:calc(100vh - 180px);overflow-y:auto">
        ${logs.map(renderTimelineItem).join('') || '<p style="color:var(--text-3);padding:20px;text-align:center">No logs to display</p>'}
      </ul>
    </div>
  `;
}

// ═══════════════════════════════════════════
//  WORKERS PAGE (Supervisor)
// ═══════════════════════════════════════════

function renderWorkersPage() {
  return `
    <div class="page-header">
      <h2>Worker Management</h2>
      <button class="action-btn lock" style="padding:10px 20px;font-size:14px" onclick="showAddWorkerModal()">
        <span class="material-icons-round" style="font-size:18px">person_add</span> Add Worker
      </button>
    </div>
    <div class="worker-list">
      ${workers.map(w => `
        <div class="worker-row">
          <div class="worker-avatar"><span class="material-icons-round">person</span></div>
          <div class="worker-info">
            <h4>${w.name}</h4>
            <p>RFID: ${w.rfidUid} · Role: ${w.role}</p>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" ${w.isActive ? 'checked' : ''} onchange="toggleWorkerActive('${w.id}', this.checked)">
            <span class="toggle-slider"></span>
          </label>
          <div class="worker-actions">
            <button class="icon-btn" title="Delete" onclick="confirmDeleteWorker('${w.id}', '${w.name}')">
              <span class="material-icons-round">delete</span>
            </button>
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

function showAddWorkerModal() {
  const modalBody = document.getElementById('modalBody');
  const modalHeader = document.getElementById('modalHeader');
  const confirmBtn = document.getElementById('modalConfirm');

  modalHeader.textContent = 'Add New Worker';
  modalBody.innerHTML = `
    <div class="input-group" style="margin-bottom:12px">
      <span class="material-icons-round input-icon">person</span>
      <input type="text" id="newWorkerName" placeholder="Full Name" style="width:100%;padding:12px 12px 12px 44px;background:var(--bg-elevated);border:1px solid var(--border);border-radius:8px;color:var(--text-1);font-size:14px;outline:none">
    </div>
    <div class="input-group">
      <span class="material-icons-round input-icon">nfc</span>
      <input type="text" id="newWorkerRfid" placeholder="RFID UID" style="width:100%;padding:12px 12px 12px 44px;background:var(--bg-elevated);border:1px solid var(--border);border-radius:8px;color:var(--text-1);font-size:14px;outline:none">
    </div>
  `;

  confirmBtn.textContent = 'Add Worker';
  confirmBtn.className = 'modal-btn confirm';
  confirmBtn.onclick = async () => {
    const name = document.getElementById('newWorkerName').value.trim();
    const rfidUid = document.getElementById('newWorkerRfid').value.trim();
    if (!name || !rfidUid) return showToast('Fill all fields', 'error');

    try {
      const res = await fetch('/api/workers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, rfidUid, role: 'worker' })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      showToast(`Worker ${name} added`, 'success');
      closeModal();
      await loadData();
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  document.getElementById('confirmModal').classList.remove('hidden');
}

function confirmDeleteWorker(id, name) {
  showModal(
    'Delete Worker',
    `Are you sure you want to remove <strong>${name}</strong> from the system?`,
    async () => {
      closeModal();
      try {
        await fetch(`/api/workers/${id}`, { method: 'DELETE' });
        showToast(`${name} removed`, 'success');
        await loadData();
      } catch (e) {
        showToast('Failed to delete worker', 'error');
      }
    }
  );
}

async function toggleWorkerActive(id, active) {
  try {
    await fetch(`/api/workers/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: active })
    });
    showToast(`Worker ${active ? 'activated' : 'deactivated'}`, 'info');
  } catch (e) {
    showToast('Failed to update', 'error');
  }
}

// ═══════════════════════════════════════════
//  ALERTS PAGE (Supervisor)
// ═══════════════════════════════════════════

function renderAlertsPage() {
  const activeAlerts = alerts.filter(a => !a.isResolved);
  const resolvedAlerts = alerts.filter(a => a.isResolved);

  const alertIcon = (type) => {
    switch (type) {
      case 'gas': return 'air';
      case 'temperature': return 'thermostat';
      case 'flame': return 'local_fire_department';
      case 'override': return 'gpp_bad';
      default: return 'warning';
    }
  };

  const renderAlert = (a) => `
    <div class="alert-row">
      <div class="alert-icon-wrap ${a.alertType}">
        <span class="material-icons-round">${alertIcon(a.alertType)}</span>
      </div>
      <div class="alert-body">
        <h4>${a.alertType.toUpperCase()} — ${a.sensorValue}${a.alertType === 'temperature' ? '°C' : a.alertType === 'gas' ? ' ppm' : ''}</h4>
        <p>${a.machineName || a.machineId} · ${formatTime(a.createdAt)}</p>
      </div>
      ${a.isResolved
        ? `<span class="resolve-badge resolved">Resolved</span>`
        : `<button class="icon-btn" style="background:rgba(67,160,71,0.12);color:var(--green)" onclick="resolveAlert('${a.id}')">
            <span class="material-icons-round">check</span>
           </button>`
      }
    </div>
  `;

  return `
    <div class="page-header"><h2>Alert History</h2></div>
    ${activeAlerts.length ? `
      <div class="card" style="margin-bottom:20px;border-color:rgba(229,57,53,0.3)">
        <div class="card-header">
          <h3 style="color:var(--red)"><span class="material-icons-round">error</span> Active Alerts</h3>
          <span class="count-badge">${activeAlerts.length}</span>
        </div>
        ${activeAlerts.map(renderAlert).join('')}
      </div>
    ` : ''}
    <div class="card">
      <div class="card-header"><h3>All Alerts (${alerts.length})</h3></div>
      ${alerts.map(renderAlert).join('') || '<p style="color:var(--text-3);text-align:center;padding:20px">No alerts recorded</p>'}
    </div>
  `;
}

async function resolveAlert(id) {
  try {
    await fetch(`/api/alerts/${id}/resolve`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resolvedBy: currentUser.id })
    });
    showToast('Alert resolved', 'success');
    await loadData();
  } catch (e) {
    showToast('Failed to resolve alert', 'error');
  }
}

// ═══════════════════════════════════════════
//  SHARED COMPONENTS
// ═══════════════════════════════════════════

function renderTimelineItem(log) {
  const actionClass = log.action === 'lock' ? 'lock' : log.action === 'override' ? 'override' : 'unlock';
  const icon = log.action === 'lock' ? 'lock' : log.action === 'override' ? 'gpp_bad' : 'lock_open';
  const label = log.action === 'lock' ? 'Locked' : log.action === 'override' ? 'Override' : 'Unlocked';

  return `
    <li class="timeline-item">
      <div class="tl-dot ${actionClass}"><span class="material-icons-round" style="font-size:18px">${icon}</span></div>
      <div class="tl-body">
        <h4>${label} ${log.machineName || log.machineId}</h4>
        <p>${log.workerName} · ${formatTime(log.timestamp)}</p>
      </div>
    </li>
  `;
}

// ═══════════════════════════════════════════
//  MODAL & TOAST UTILITIES
// ═══════════════════════════════════════════

function showModal(title, body, onConfirm, confirmClass = '') {
  document.getElementById('modalHeader').textContent = title;
  document.getElementById('modalBody').innerHTML = body;

  const confirmBtn = document.getElementById('modalConfirm');
  confirmBtn.textContent = 'Confirm';
  confirmBtn.className = `modal-btn confirm ${confirmClass}`;
  confirmBtn.onclick = onConfirm;

  document.getElementById('confirmModal').classList.remove('hidden');
}

function closeModal() {
  document.getElementById('confirmModal').classList.add('hidden');
}

// Close modal on backdrop click
document.getElementById('confirmModal').addEventListener('click', function (e) {
  if (e.target === this) closeModal();
});

function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  const icons = { success: 'check_circle', error: 'error', warning: 'warning', info: 'info' };

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `
    <span class="material-icons-round toast-icon">${icons[type]}</span>
    <span class="toast-msg">${message}</span>
  `;

  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('leaving');
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

// ═══════════════════════════════════════════
//  HELPERS
// ═══════════════════════════════════════════

function formatTime(isoStr) {
  if (!isoStr) return '—';
  const d = new Date(isoStr);
  const now = new Date();
  const diffMs = now - d;
  const diffMin = Math.floor(diffMs / 60000);

  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffMin < 1440) return `${Math.floor(diffMin / 60)}h ago`;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function timeSince(isoStr) {
  if (!isoStr) return '—';
  const ms = Date.now() - new Date(isoStr).getTime();
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

// CSS spin animation for loading
const styleTag = document.createElement('style');
styleTag.textContent = `@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`;
document.head.appendChild(styleTag);
