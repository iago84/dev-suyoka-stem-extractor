const { contextBridge, ipcRenderer, shell } = require('electron');

contextBridge.exposeInMainWorld('suyoka', {
    app: {
        getInfo: () => ipcRenderer.invoke('app:get-info'),
        getDefaultPath: () => ipcRenderer.invoke('app:get-default-path'),
        minimize: () => ipcRenderer.invoke('app:minimize'),
        maximize: () => ipcRenderer.invoke('app:maximize'),
        close: () => ipcRenderer.invoke('app:close')
    },
    stem: {
        start: (task) => ipcRenderer.invoke('stem:start', task),
        cancel: (taskId) => ipcRenderer.invoke('stem:cancel', taskId),
        openFile: () => ipcRenderer.invoke('stem:open-file'),
        openFolder: () => ipcRenderer.invoke('stem:open-folder'),
        onProgress: (callback) => {
            const handler = (_, data) => callback(data);
            ipcRenderer.on('stem:progress', handler);
            return () => ipcRenderer.removeListener('stem:progress', handler);
        },
        onFinished: (callback) => {
            const handler = (_, data) => callback(data);
            ipcRenderer.on('stem:finished', handler);
            return () => ipcRenderer.removeListener('stem:finished', handler);
        },
        onLog: (callback) => {
            const handler = (_, data) => callback(data);
            ipcRenderer.on('stem:log', handler);
            return () => ipcRenderer.removeListener('stem:log', handler);
        },
        onResult: (callback) => {
            const handler = (_, data) => callback(data);
            ipcRenderer.on('stem:result', handler);
            return () => ipcRenderer.removeListener('stem:result', handler);
        }
    },
    shell: {
        openExternal: (url) => shell.openExternal(url)
    }
});

