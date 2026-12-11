/**
 * SUYOKA Stem Extractor â€” Main Application Logic
 * Updated for new design system UI
 */

// ============================================================================
// State Management
// ============================================================================

const AppState = {
  selectedFile: null,
  activeTaskId: null,
  outputDir: '',
  settings: {}
};

// ============================================================================
// DOM Elements
// ============================================================================

const Elements = {};

const PHASES = ['init', 'model', 'separate', 'finalize'];
let phaseStartTimes = {};

// ============================================================================
// Initialization
// ============================================================================

document.addEventListener('DOMContentLoaded', async () => {
  cacheElements();
  setupEventListeners();
  setupDragAndDrop();
  await loadSettings();
  initLicenseSection();
});

// ============================================================================
// Element Caching
// ============================================================================

function cacheElements() {
  Elements.dropZone = document.getElementById('dropZone');
  Elements.dropContent = document.getElementById('dropContent');
  Elements.fileInput = document.getElementById('fileInput');
  Elements.fileInfoCard = document.getElementById('fileInfoCard');
  Elements.fileTypeBadge = document.getElementById('fileTypeBadge');
  Elements.fileName = document.getElementById('fileName');
  Elements.fileMeta = document.getElementById('fileMeta');
  Elements.outputFolder = document.getElementById('outputFolder');
  Elements.modelSelect = document.getElementById('modelSelect');
  Elements.firstRunNotice = document.getElementById('firstRunNotice');
  Elements.progressEmpty = document.getElementById('progressEmpty');
  Elements.jobCard = document.getElementById('jobCard');
  Elements.jobTitle = document.getElementById('jobTitle');
  Elements.jobStatus = document.getElementById('jobStatus');
  Elements.jobProgressBar = document.getElementById('jobProgressBar');
  Elements.jobLog = document.getElementById('jobLog');
  Elements.resultCard = document.getElementById('resultCard');
  Elements.resultsGrid = document.getElementById('resultsGrid');
  Elements.startBtn = document.getElementById('startBtn');
  Elements.cancelBtn = document.getElementById('cancelBtn');
  Elements.progressPercent = document.getElementById('progressPercent');
  Elements.progressEta = document.getElementById('progressEta');
}

// ============================================================================
// Event Listeners
// ============================================================================

function setupEventListeners() {
  // File input
  Elements.fileInput.addEventListener('change', (e) => {
    if (e.target.files.length) handleFile(e.target.files[0]);
  });

  // Drop zone click
  Elements.dropZone.addEventListener('click', (e) => {
    if (e.target === Elements.dropZone || e.target === Elements.dropContent || e.target.closest('.drop-content')) {
      Elements.fileInput.click();
    }
  });

  // Keyboard activation
  Elements.dropZone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      Elements.fileInput.click();
    }
  });

  // Stem cards
  document.querySelectorAll('.stem-card').forEach(card => {
    const checkbox = card.querySelector('input[type="checkbox"]');
    card.addEventListener('click', (e) => {
      if (e.target !== checkbox) {
        checkbox.checked = !checkbox.checked;
        checkbox.dispatchEvent(new Event('change'));
      }
    });
    checkbox.addEventListener('change', () => {
      card.classList.toggle('has-selection', checkbox.checked);
      updateStartButtonState();
    });
  });

  // Model select - show first-run notice for heavy models
  Elements.modelSelect.addEventListener('change', () => {
    const model = Elements.modelSelect.value;
    const heavyModels = ['htdemucs', 'htdemucs_ft', 'auto'];
    const isFirstRun = !localStorage.getItem('suyoka-stem-first-run-done');
    Elements.firstRunNotice.classList.toggle('sy-hidden', !heavyModels.includes(model) || !isFirstRun);
  });

  // Check first-run on load
  const initialModel = Elements.modelSelect.value;
  const heavyModels = ['htdemucs', 'htdemucs_ft', 'auto'];
  const isFirstRun = !localStorage.getItem('suyoka-stem-first-run-done');
  Elements.firstRunNotice.classList.toggle('sy-hidden', !heavyModels.includes(initialModel) || !isFirstRun);
}

// ============================================================================
// Drag & Drop
// ============================================================================

function setupDragAndDrop() {
  ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(event => {
    Elements.dropZone.addEventListener(event, (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
  });

  ['dragenter', 'dragover'].forEach(event => {
    Elements.dropZone.addEventListener(event, () => {
      Elements.dropZone.classList.add('sy-drag-active');
    });
  });

  ['dragleave', 'drop'].forEach(event => {
    Elements.dropZone.addEventListener(event, () => {
      Elements.dropZone.classList.remove('sy-drag-active');
    });
  });

  Elements.dropZone.addEventListener('drop', (e) => {
    const files = e.dataTransfer.files;
    if (files.length) handleFile(files[0]);
  });
}

// ============================================================================
// File Handling
// ============================================================================

function handleFile(file) {
  if (!file) return;

  const maxSize = 500 * 1024 * 1024; // 500MB
  if (file.size > maxSize) {
    SyToast.show({ type: 'error', title: 'File too large', message: 'Maximum file size is 500MB' });
    return;
  }

  AppState.selectedFile = file;
  renderFileInfo();
  updateStartButtonState();

  SyToast.show({
    type: 'success',
    title: 'File loaded',
    message: `${file.name} (${formatFileSize(file.size)})`
  });
}

function renderFileInfo() {
  const { selectedFile } = AppState;
  const isAudio = selectedFile.type.startsWith('audio/');
  const isVideo = selectedFile.type.startsWith('video/');

  Elements.fileTypeBadge.innerHTML = isAudio
    ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M11 5v6a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-6"/><path d="M9 8v8"/><path d="M14 5v14"/></svg>'
    : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>';

  Elements.fileTypeBadge.className = `file-type-badge ${isAudio ? 'audio' : 'video'}`;
  Elements.fileName.textContent = selectedFile.name;
  Elements.fileMeta.innerHTML = `
    <span>${formatFileSize(selectedFile.size)}</span>
    <span>${isAudio ? 'Audio' : 'Video'}</span>
    ${selectedFile.type ? `<span>${selectedFile.type}</span>` : ''}
  `;

  Elements.dropContent.classList.add('sy-hidden');
  Elements.fileInfoCard.classList.remove('sy-hidden');
}

function removeFile() {
  AppState.selectedFile = null;
  Elements.dropContent.classList.remove('sy-hidden');
  Elements.fileInfoCard.classList.add('sy-hidden');
  Elements.fileInput.value = '';
  updateStartButtonState();
}

function updateStartButtonState() {
  const hasFile = !!AppState.selectedFile;
  const hasStems = getSelectedStems().length > 0;
  Elements.startBtn.disabled = !(hasFile && hasStems);
}

// ============================================================================
// Stem Selection
// ============================================================================

function getSelectedStems() {
  const checkboxes = document.querySelectorAll('.stem-card input[type="checkbox"]:checked');
  return Array.from(checkboxes).map(cb => cb.value);
}

// ============================================================================
// Output Folder
// ============================================================================

async function selectFolder() {
  try {
    const result = await window.suyoka.stem.openFolder();
    if (result.success) {
      Elements.outputFolder.value = result.path;
      AppState.outputDir = result.path;
      saveSettings();
    }
  } catch (e) {
    console.error('Folder selection failed:', e);
  }
}

// ============================================================================
// Task Building
// ============================================================================

function getTaskFromUI() {
  if (!AppState.selectedFile) {
    SyToast.show({ type: 'error', title: 'No file', message: 'Please select an input file' });
    return null;
  }

  const stems = getSelectedStems();
  if (stems.length === 0) {
    SyToast.show({ type: 'error', title: 'No stems', message: 'Please select at least one stem to extract' });
    return null;
  }

  const outdir = Elements.outputFolder.value || AppState.outputDir;

  return {
    inputPath: AppState.selectedFile.path,
    outdir,
    stems,
    outputFormat: document.getElementById('outputFormat').value,
    model: document.getElementById('modelSelect').value
  };
}

// ============================================================================
// Phase Management
// ============================================================================

function setPhase(phase) {
  const phaseElements = document.querySelectorAll('.phase-step');
  const currentIndex = PHASES.indexOf(phase);
  
  phaseElements.forEach((el, i) => {
    const stepPhase = el.dataset.phase;
    el.classList.remove('active', 'completed');
    
    if (i < currentIndex) {
      el.classList.add('completed');
    } else if (i === currentIndex) {
      el.classList.add('active');
    }
  });
  
  // Update status text
  const phaseLabels = {
    init: 'Initializing...',
    model: 'Loading AI model...',
    separate: 'Separating stems...',
    finalize: 'Finalizing output...'
  };
  
  if (Elements.jobStatus) {
    Elements.jobStatus.textContent = phaseLabels[phase] || 'Processing...';
  }
  
  // Record phase start time for ETA
  phaseStartTimes[phase] = Date.now();
}

function updateProgress(percent, message) {
  if (Elements.jobProgressBar) {
    Elements.jobProgressBar.style.width = `${Math.min(100, Math.max(0, percent))}%`;
    Elements.jobProgressBar.parentElement.setAttribute('aria-valuenow', Math.min(100, Math.max(0, percent)));
  }
  if (Elements.progressPercent) {
    Elements.progressPercent.textContent = `${Math.round(percent)}%`;
  }
  if (message && Elements.jobLog) {
    Elements.jobLog.textContent += message + '\n';
    Elements.jobLog.scrollTop = Elements.jobLog.scrollHeight;
  }
  
  // Estimate ETA based on current phase progress
  if (percent > 0 && percent < 100) {
    const currentPhase = PHASES.find(p => {
      const el = document.querySelector(`.phase-step[data-phase="${p}"]`);
      return el && el.classList.contains('active');
    });
    if (currentPhase && phaseStartTimes[currentPhase]) {
      const elapsed = Date.now() - phaseStartTimes[currentPhase];
      const estimatedTotal = elapsed / (percent / 100);
      const remaining = estimatedTotal - elapsed;
      if (remaining > 1000 && Elements.progressEta) {
        Elements.progressEta.textContent = `~${formatDuration(remaining / 1000)} remaining`;
        Elements.progressEta.classList.remove('sy-hidden');
      }
    }
  } else if (Elements.progressEta) {
    Elements.progressEta.classList.add('sy-hidden');
  }
}

function completeAllPhases() {
  document.querySelectorAll('.phase-step').forEach(el => {
    el.classList.remove('active');
    el.classList.add('completed');
  });
  updateProgress(100);
  if (Elements.progressEta) Elements.progressEta.classList.add('sy-hidden');
}

// ============================================================================
// Extraction Control
// ============================================================================

async function startExtraction() {
  const task = getTaskFromUI();
  if (!task) return;

  // Generate task ID
  AppState.activeTaskId = `stem_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
  phaseStartTimes = {};

  // Mark first-run as done if using heavy model
  const model = Elements.modelSelect.value;
  if (['htdemucs', 'htdemucs_ft', 'auto'].includes(model)) {
    localStorage.setItem('suyoka-stem-first-run-done', 'true');
    Elements.firstRunNotice.classList.add('sy-hidden');
  }

  // UI state
  Elements.startBtn.classList.add('sy-hidden');
  Elements.cancelBtn.classList.remove('sy-hidden');
  Elements.progressEmpty.classList.add('sy-hidden');
  Elements.jobCard.classList.remove('sy-hidden');
  Elements.resultCard.classList.add('sy-hidden');

  Elements.jobTitle.textContent = AppState.selectedFile.name;
  Elements.jobProgressBar.style.width = '0%';
  Elements.jobProgressBar.parentElement.setAttribute('aria-valuenow', '0');
  Elements.jobLog.textContent = '';
  Elements.progressPercent.textContent = '0%';
  if (Elements.progressEta) Elements.progressEta.classList.add('sy-hidden');

  // Reset phases
  document.querySelectorAll('.phase-step').forEach(el => {
    el.classList.remove('active', 'completed');
  });
  setPhase('init');

  // Progress listener
  const removeProgress = window.suyoka.stem.onProgress((data) => {
    if (data.taskId === AppState.activeTaskId) {
      // Parse phase from message
      const msg = data.message || '';
      let phase = 'init';
      if (msg.includes('Loading') || msg.includes('Downloading') || msg.includes('model')) {
        phase = 'model';
      } else if (msg.includes('Separat') || msg.includes('separat') || data.percent > 0) {
        phase = 'separate';
      } else if (msg.includes('Saving') || msg.includes('Finaliz') || msg.includes('Complete')) {
        phase = 'finalize';
      }
      setPhase(phase);
      updateProgress(data.percent || 0, msg);
    }
  });

  // Finished listener
  const removeFinished = window.suyoka.stem.onFinished((data) => {
    if (data.taskId === AppState.activeTaskId) {
      const statusEl = Elements.jobStatus;
      const bar = Elements.jobProgressBar;

      if (data.success) {
        statusEl.textContent = 'Completed';
        statusEl.className = 'job-status completed';
        bar.style.width = '100%';
        bar.parentElement.setAttribute('aria-valuenow', '100');
        completeAllPhases();
      } else {
        statusEl.textContent = `Failed (code ${data.code})`;
        statusEl.className = 'job-status error';
      }

      Elements.cancelBtn.classList.add('sy-hidden');
      Elements.startBtn.classList.remove('sy-hidden');
      Elements.startBtn.disabled = false;
      Elements.startBtn.innerHTML = `
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <polygon points="5 3 19 12 5 21 5 3"/>
        </svg>
        <span>Extract Stems</span>
      `;
    }
    if (typeof removeProgress === 'function') removeProgress();
    if (typeof removeFinished === 'function') removeFinished();
  });

  // Result listener
  const removeResult = window.suyoka.stem.onResult((data) => {
    if (data.taskId === AppState.activeTaskId) {
      renderResults(data.data);
    }
    if (typeof removeResult === 'function') removeResult();
  });

  try {
    const result = await window.suyoka.stem.start({
      taskId: AppState.activeTaskId,
      ...task
    });

    if (result && result.started) {
      AppState.activeTaskId = result.taskId || AppState.activeTaskId;
    }
  } catch (e) {
    SyToast.show({ type: 'error', title: 'Failed to start', message: e.message });
    Elements.cancelBtn.classList.add('sy-hidden');
    Elements.startBtn.classList.remove('sy-hidden');
  }
}

async function cancelExtraction() {
  if (AppState.activeTaskId) {
    await window.suyoka.stem.cancel(AppState.activeTaskId);
    Elements.jobStatus.textContent = 'Cancelled';
    Elements.jobStatus.className = 'job-status cancelled';
    Elements.cancelBtn.classList.add('sy-hidden');
    Elements.startBtn.classList.remove('sy-hidden');
    Elements.startBtn.disabled = false;
  }
}

function renderResults(data) {
  Elements.resultCard.classList.remove('sy-hidden');
  Elements.resultsGrid.innerHTML = '';

  if (data && data.stems && Array.isArray(data.stems)) {
    data.stems.forEach(stem => {
      const item = document.createElement('div');
      item.className = 'result-item';
      const icon = getStemIcon(stem.name);
      const audioUrl = stem.path || stem.url || '';
      const fileSize = stem.size ? formatFileSize(stem.size) : '';
      const duration = stem.duration ? formatDuration(stem.duration) : '';
      
      item.innerHTML = `
        <div class="result-header">
          <div class="result-icon">${icon}</div>
          <div class="result-info">
            <div class="result-name">${escapeHtml(stem.name || stem)}</div>
            <div class="result-meta">
              ${fileSize ? `<span>${fileSize}</span>` : ''}
              ${duration ? `<span>${duration}</span>` : ''}
              ${stem.format ? `<span>${stem.format.toUpperCase()}</span>` : ''}
            </div>
          </div>
        </div>
        <div class="result-audio">
          ${audioUrl ? `
            <audio controls preload="metadata" src="${escapeHtml(audioUrl)}" onerror="this.style.display='none'; this.nextElementSibling.style.display='block';">
              Your browser does not support the audio element.
            </audio>
            <div class="sy-empty" style="display: none; padding: 12px; text-align: center;">
              <span style="color: var(--sy-text-muted); font-size: var(--sy-text-sm);">Audio preview not available</span>
            </div>
          ` : '<div class="sy-empty" style="padding: 12px; text-align: center;"><span style="color: var(--sy-text-muted); font-size: var(--sy-text-sm);">No audio file</span></div>'}
        </div>
        <div class="result-actions">
          ${audioUrl ? `
            <button class="sy-btn sy-btn-primary result-btn result-btn-play" onclick="playAudio('${escapeHtml(audioUrl)}', this)">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polygon points="5 3 19 12 5 21 5 3"/></svg>
              <span>Play</span>
            </button>
            <button class="sy-btn sy-btn-secondary result-btn result-btn-download" onclick="downloadFile('${escapeHtml(audioUrl)}', '${escapeHtml(stem.name || stem)}')">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
              <span>Download</span>
            </button>
          ` : `
            <button class="sy-btn sy-btn-secondary result-btn result-btn-download" disabled style="opacity: 0.5;">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
              <span>Unavailable</span>
            </button>
          `}
        </div>
      `;
      Elements.resultsGrid.appendChild(item);
    });

    // Stagger animation
    const items = Elements.resultsGrid.querySelectorAll('.result-item');
    SyAnimate.stagger(items, 80, 'sy-animate-scale-in');
  } else {
    Elements.resultsGrid.innerHTML = '<p style="color: var(--sy-text-muted); text-align: center; padding: 40px 20px; grid-column: 1 / -1;">No stems were extracted.</p>';
  }
}

function playAudio(url, btn) {
  const audio = btn.closest('.result-item').querySelector('audio');
  if (audio) {
    if (audio.paused) {
      audio.play().catch(() => {
        SyToast.show({ type: 'error', title: 'Playback failed', message: 'Could not play audio' });
      });
      btn.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>
        <span>Pause</span>
      `;
    } else {
      audio.pause();
      btn.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polygon points="5 3 19 12 5 21 5 3"/></svg>
        <span>Play</span>
      `;
    }
  }
}

async function downloadFile(url, filename) {
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    SyToast.show({ type: 'success', title: 'Download started', message: filename });
  } catch (e) {
    SyToast.show({ type: 'error', title: 'Download failed', message: e.message });
  }
}

function formatDuration(seconds) {
  if (!seconds) return '';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

async function openOutputFolder() {
  const outdir = Elements.outputFolder.value;
  if (outdir) {
    const result = await window.suyoka.stem.openFolder();
    if (result.success) {
      Elements.outputFolder.value = result.path;
    }
  }
}

// ============================================================================
// Settings Persistence
// ============================================================================

function saveSettings() {
  const settings = {
    outdir: Elements.outputFolder.value,
    format: document.getElementById('outputFormat').value,
    model: document.getElementById('modelSelect').value
  };
  try {
    localStorage.setItem('suyoka-stem-settings', JSON.stringify(settings));
  } catch (e) {
    console.error('Failed to save settings:', e);
  }
}

async function loadSettings() {
  const saved = localStorage.getItem('suyoka-stem-settings');
  if (!saved) {
    // Set default output folder
    try {
      const defaultPath = await window.suyoka.app.getDefaultPath();
      Elements.outputFolder.value = defaultPath;
      AppState.outputDir = defaultPath;
    } catch {
      Elements.outputFolder.value = 'Music/Stems';
      AppState.outputDir = 'Music/Stems';
    }
    return;
  }

  try {
    const settings = JSON.parse(saved);
    if (settings.outdir) Elements.outputFolder.value = settings.outdir;
    if (settings.format) document.getElementById('outputFormat').value = settings.format;
    if (settings.model) document.getElementById('modelSelect').value = settings.model;
    AppState.outputDir = Elements.outputFolder.value;
  } catch (e) {
    console.error('Failed to load settings:', e);
  }
}

// ============================================================================
// License Management
// ============================================================================

async function initLicenseSection() {
  const licenseSection = document.getElementById('license');
  if (!licenseSection) return;
  if (window.LicenseManager) {
    const licenses = await LicenseManager.getLicenses();
    renderMyLicenses(licenses);
  }
}

function renderMyLicenses(licenses) {
  const listDiv = document.getElementById('my-licenses-list');
  if (!listDiv) return;
  if (!licenses || licenses.length === 0) {
    listDiv.innerHTML = '<p class="sy-empty-message">No active licenses.</p>';
    return;
  }
  listDiv.innerHTML = licenses.map(license => {
    const expired = LicenseManager.isExpired(license);
    const statusClass = expired ? 'expired' : 'active';
    const statusText = expired ? 'Expired' : 'Active';
    return `
      <div class="license-item">
        <div class="license-item-info">
          <div class="license-item-name">${license.appName}</div>
          <div class="license-item-key">${license.key}</div>
        </div>
        <span class="license-item-status ${statusClass}">${statusText}</span>
      </div>
    `;
  }).join('');
}

function showLicenseResult(element, type, message) {
  element.className = `license-result ${type} sy-visible`;
  element.textContent = message;
  setTimeout(() => { element.classList.remove('sy-visible'); }, 8000);
}

async function activateLicense() {
  const appId = 'suyoka-stem-extractor';
  const appName = 'SUYOKA Stem Extractor';
  const keyInput = document.getElementById('license-key-input');
  const emailInput = document.getElementById('license-email-input');
  const typeSelect = document.getElementById('license-type-select');
  const resultDiv = document.getElementById('license-result');
  if (!keyInput || !emailInput || !typeSelect || !resultDiv) return;

  const rawKey = keyInput.value.trim();
  const email = emailInput.value.trim();
  const licenseType = typeSelect.value;

  if (!rawKey || rawKey.length < 15) { showLicenseResult(resultDiv, 'error', 'Enter a valid license code.'); return; }
  if (!email || !email.includes('@')) { showLicenseResult(resultDiv, 'error', 'Enter a valid email.'); return; }
  if (!window.LicenseManager) { showLicenseResult(resultDiv, 'error', 'License system not available.'); return; }

  const result = LicenseManager.activate(appId, appName, licenseType, rawKey, email);
  if (result.success) {
    showLicenseResult(resultDiv, 'success', `License activated!\n\nKey: ${result.license.key}\nType: ${licenseType}\nDevice: ${result.license.deviceId}`);
    keyInput.value = '';
    renderMyLicenses(LicenseManager.getLicenses());
  } else {
    showLicenseResult(resultDiv, 'error', result.error);
  }
}

async function validateLicense() {
  const keyInput = document.getElementById('validate-key-input');
  const resultDiv = document.getElementById('validate-result');
  if (!keyInput || !resultDiv) return;
  const rawKey = keyInput.value.trim();
  if (!rawKey || rawKey.length < 15) { showLicenseResult(resultDiv, 'error', 'Enter a valid license code.'); return; }
  if (!window.LicenseManager) { showLicenseResult(resultDiv, 'error', 'License system not available.'); return; }
  const result = LicenseManager.validate(rawKey);
  if (result.valid) {
    showLicenseResult(resultDiv, 'success', `Valid license.\n\nApp: ${result.license.appName}\nType: ${result.license.type}`);
  } else {
    showLicenseResult(resultDiv, 'error', result.error);
  }
}

// ============================================================================
// Theme Toggle
// ============================================================================

function toggleTheme() {
  document.body.classList.toggle('light-theme');
  localStorage.setItem('suyoka-theme', document.body.classList.contains('light-theme') ? 'light' : 'dark');
}

// Load saved theme
if (localStorage.getItem('suyoka-theme') === 'light') {
  document.body.classList.add('light-theme');
}

// ============================================================================
// Utility
// ============================================================================

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function formatFileSize(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

function formatDuration(seconds) {
  if (!seconds || seconds < 1) return '';
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  if (m < 60) return `${m}m ${s}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}
