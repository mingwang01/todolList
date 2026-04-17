const { app, BrowserWindow } = require('electron');
const path = require('path');

function createWindow() {
  // 创建浏览器窗口
  const win = new BrowserWindow({
    width: 400,
    height: 800,
    minWidth: 350,
    minHeight: 600,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  });

  // 隐藏顶部菜单栏
  win.setMenuBarVisibility(false);

  // 判断是否是开发环境
  // 开发环境下加载 Vite 本地开发服务器
  if (!app.isPackaged) {
    win.loadURL('http://localhost:5177');
    // 如果需要，可以打开开发者工具
    // win.webContents.openDevTools();
  } else {
    // 生产环境下加载打包后的 HTML 文件
    win.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

// Electron 完成初始化后，准备创建浏览器窗口
app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    // 在 macOS 上，当单击 dock 图标且没有其他窗口打开时，通常会重新创建一个窗口
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

// 除了 macOS 外，当所有窗口都被关闭的时候退出程序
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});