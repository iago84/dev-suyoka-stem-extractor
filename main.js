const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const path = require('path');
const { spawn } = require('child_process');
const fs = require('fs');

// SDK de licencias y actualizaciones (license.naira-studio.com/SDK/electron/)
const { LicenseManager, verifyTokenOffline } = require(path.join(__dirname, 'naira-license-sdk', 'license-manager.js'));
const { UpdateManager } = require(path.join(__dirname, 'naira-license-sdk', 'update-manager.js'));


let mainWindow;
const APP_NAME = 'SUYOKA Stem Extractor';
const APP_VERSION = '1.0.0';

const APP_SLUG = 'suyoka-stem-extractor';
const NAIRA_LICENSE_PUBLIC_KEY = process.env.NAIRA_LICENSE_PUBLIC_KEY || 'p_4KMgnq4SmrbU5K_zO6I3YJ5Q4yTIUV6evG9wWX590';
const NAIRA_LICENSE_URL = process.env.NAIRA_LICENSE_URL || 'http://127.0.0.1:8057';

const licenseManager = new LicenseManager({
  product: APP_SLUG,
  serviceUrl: NAIRA_LICENSE_URL,
  appVersion: '1.0.0',
  publicKey: NAIRA_LICENSE_PUBLIC_KEY,
});

const updateManager = new UpdateManager({
  product: APP_SLUG,
  currentVersion: '1.0.0',
  mode: 'notify',
  serviceUrl: NAIRA_LICENSE_URL,
  getLicenseToken: () => licenseManager.getToken(),
  locale: 'es',
});


function createWindow() {
    Menu.setApplicationMenu(null);

    mainWindow = new BrowserWindow({
        width: 1100,
        height: 750,
        minWidth: 900,
        minHeight: 600,
        icon: path.join(__dirname, 'assets', 'icons', 'icon.png'),
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: false
        },
        titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'hidden',
        frame: false,
        backgroundColor: '#0a0a0f'
    });

    mainWindow.loadFile(path.join(__dirname, 'html', 'index.html'));
    mainWindow.on('closed', () => { mainWindow = null; });
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });

const ACTIVE_JOBS = new Map();

function resolvePython() {
  // Try PyInstaller onefile build first (production)
  const pyInstallerExe = process.platform === 'win32'
    ? path.join(process.resourcesPath, 'python', 'suyoka-stem-extractor-backend.exe')
    : path.join(process.resourcesPath, 'python', 'suyoka-stem-extractor-backend');

  if (fs.existsSync(pyInstallerExe)) return pyInstallerExe;

  // Try virtual environment first (.venv created by setup)
  const venvPython = process.platform === 'win32'
    ? path.join(__dirname, '.venv', 'Scripts', 'python.exe')
    : path.join(__dirname, '.venv', 'bin', 'python');

  if (fs.existsSync(venvPython)) return venvPython;

  // Fallback to system Python
  const candidates = ['python', 'python3', 'py'];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate) || isCommandAvailable(candidate)) {
      return candidate;
    }
  }

  return 'python';
}

function isCommandAvailable(cmd) {
    try {
        const { execSync } = require('child_process');
        const check = execSync(`where ${cmd}`, { stdio: 'pipe' });
        return check.toString().trim().length > 0;
    } catch {
        return false;
    }
}

function resolveScript() {
    // When using PyInstaller onefile, the script is embedded in the exe
    // Return null to indicate we should use the exe directly
    const pyInstallerExe = process.platform === 'win32'
        ? path.join(process.resourcesPath, 'python', 'suyoka-stem-extractor-backend.exe')
        : path.join(process.resourcesPath, 'python', 'suyoka-stem-extractor-backend');

    if (fs.existsSync(pyInstallerExe)) {
        return null; // Signal to use exe directly
    }

    const candidates = [
        path.join(__dirname, 'tools', 'stem-extractor.py'),
        path.join(process.resourcesPath, 'tools', 'stem-extractor.py'),
        path.join(process.resourcesPath, 'app.asar.unpacked', 'tools', 'stem-extractor.py'),
        path.join(__dirname, '..', 'tools', 'stem-extractor.py')
    ];

    for (const candidate of candidates) {
        if (fs.existsSync(candidate)) {
            return candidate;
        }
    }

    return path.join(__dirname, 'tools', 'stem-extractor.py');
}

ipcMain.handle('stem:start', async (event, task) => {
    const taskId = task.taskId || `stem_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;

    const pythonBinary = resolvePython();
    const scriptPath = resolveScript();
    const outdir = task.outdir || path.join(app.getPath('home'), 'Music', 'Stems');

    if (!fs.existsSync(outdir)) {
        fs.mkdirSync(outdir, { recursive: true });
    }

    let args;
    let cwd;
    let usePyInstallerExe = false;

    if (scriptPath === null) {
        // Using PyInstaller onefile build - the exe contains the script
        usePyInstallerExe = true;
        args = [
            task.inputPath,
            outdir,
            task.stems ? task.stems.join(',') : 'vocals,drums,bass,other',
            task.outputFormat || 'mp3'
        ];
        if (task.model) {
            args.push('--model', task.model);
        }
        cwd = path.dirname(pythonBinary);
    } else {
        // Using Python script
        args = [
            scriptPath,
            task.inputPath,
            outdir,
            task.stems ? task.stems.join(',') : 'vocals,drums,bass,other',
            task.outputFormat || 'mp3'
        ];
        if (task.model) {
            args.push('--model', task.model);
        }
        cwd = path.join(__dirname, 'tools');
    }

    mainWindow.webContents.send('stem:log', { taskId, message: `Starting: ${pythonBinary} ${args.join(' ')}\n` });

    const child = spawn(pythonBinary, args, {
        cwd: cwd,
        shell: false,
        env: {
            ...process.env,
            PATH: process.env.PATH
        }
    });

    ACTIVE_JOBS.set(taskId, child);

    child.stdout.on('data', (data) => {
        const lines = data.toString().split('\n');
        for (const line of lines) {
            if (!line.trim()) continue;
            try {
                const parsed = JSON.parse(line);
                if (parsed.type === 'progress') {
                    mainWindow.webContents.send('stem:progress', { taskId, message: parsed.message, percent: parsed.percent || 0 });
                } else if (parsed.type === 'result') {
                    mainWindow.webContents.send('stem:result', { taskId, data: parsed.data });
                } else if (parsed.type === 'error') {
                    mainWindow.webContents.send('stem:log', { taskId, message: `ERROR: ${parsed.message}\n` });
                }
            } catch {
                mainWindow.webContents.send('stem:log', { taskId, message: line });
            }
        }
    });

    child.stderr.on('data', (data) => {
        const msg = data.toString();
        mainWindow.webContents.send('stem:log', { taskId, message: msg });
    });

    child.on('close', (code) => {
        ACTIVE_JOBS.delete(taskId);
        const success = code === 0;
        mainWindow.webContents.send('stem:finished', { taskId, success, code });
    });

    return { taskId, started: true, binary: pythonBinary, usePyInstallerExe };
});

ipcMain.handle('stem:cancel', async (event, taskId) => {
    const child = ACTIVE_JOBS.get(taskId);
    if (child) {
        child.kill('SIGTERM');
        ACTIVE_JOBS.delete(taskId);
        return { success: true };
    }
    return { success: false, error: 'Task not found' };
});

ipcMain.handle('stem:open-file', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
        properties: ['openFile'],
        filters: [
            { name: 'Audio & Video', extensions: ['mp3', 'wav', 'flac', 'm4a', 'aac', 'ogg', 'mp4', 'mkv', 'avi', 'mov', 'wmv', 'webm'] },
            { name: 'Audio', extensions: ['mp3', 'wav', 'flac', 'm4a', 'aac', 'ogg'] },
            { name: 'Video', extensions: ['mp4', 'mkv', 'avi', 'mov', 'wmv', 'webm'] },
            { name: 'All Files', extensions: ['*'] }
        ]
    });
    if (result.canceled) return { success: false, canceled: true };
    return { success: true, path: result.filePaths[0] };
});

ipcMain.handle('stem:open-folder', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
        properties: ['openDirectory']
    });
    if (result.canceled) return { success: false, canceled: true };
    return { success: true, path: result.filePaths[0] };
});

ipcMain.handle('app:get-info', () => {
    return {
        name: APP_NAME,
        version: APP_VERSION,
        platform: process.platform,
        arch: process.arch
    };
});

ipcMain.handle('app:get-default-path', () => {
    return path.join(app.getPath('music'), 'Stems');
});

ipcMain.handle('app:minimize', () => {
    mainWindow?.minimize();
});

ipcMain.handle('app:maximize', () => {
    if (mainWindow?.isMaximized()) {
        mainWindow.unmaximize();
    } else {
        mainWindow?.maximize();
    }
});

ipcMain.handle('app:close', () => {
    mainWindow?.close();
});


// --- IPC: Licencias (servidor license.naira-studio.com) ---
ipcMain.handle('license:activate', async (event, licenseKey) => {
    try {
      const result = await licenseManager.activate(licenseKey);
      return { success: true, valid: true, entitlements: result.entitlements || [] };
    } catch (err) {
      return { success: false, error: err.message || String(err) };
    }
});

ipcMain.handle('license:validate', async () => {
    try {
      const offline = licenseManager.statusOffline();
      if (offline.valid) {
        return { valid: true, source: 'offline', features: offline.features || [], updatesUntil: offline.updatesUntil, minVersion: offline.minVersion };
      }
      const online = await licenseManager.validate();
      return { valid: online.valid, source: 'online', reason: online.reason, features: online.features || [], entitlements: online.entitlements || [], update: online.update };
    } catch (err) {
      const offline = licenseManager.statusOffline();
      return { valid: offline.valid, source: 'offline-fallback', reason: offline.reason || err.message, features: offline.features || [] };
    }
});

ipcMain.handle('license:status-offline', () => {
    return licenseManager.statusOffline();
});

ipcMain.handle('license:get-token', () => {
    return { token: licenseManager.getToken() || null };
});

// --- IPC: Actualizaciones ---
ipcMain.handle('updates:check', async () => {
    try {
      const decision = await updateManager.check();
      return decision;
    } catch (err) {
      return { state: 'error', error: err.message || String(err) };
    }
});



