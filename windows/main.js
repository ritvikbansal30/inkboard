// Inkboard for Windows: the web app in its own window, tuned for pens, touch screens and smart boards.
// It always loads the live site, so every Inkboard update arrives by itself (and it still opens offline once used).
const { app, BrowserWindow, shell, session, desktopCapturer, Menu } = require('electron');

const URL = 'https://ritvikbansal30.github.io/inkboard/';

// ---- speed: use the graphics card even on boards whose chip Chrome distrusts (the usual cause of a laggy board)
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('enable-zero-copy');
app.commandLine.appendSwitch('force_high_performance_gpu');            // laptops with two graphics chips: the fast one
app.commandLine.appendSwitch('disable-renderer-backgrounding');         // don't slow down when another window is on top (screen sharing)
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('enable-features', 'CanvasOopRasterization,PointerRawUpdate');
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');   // keep drawing when covered by a meeting app

// Google sign-in refuses "embedded" browsers: present as plain Chrome
app.userAgentFallback = app.userAgentFallback.replace(/ (Electron|inkboard)\/\S+/gi, '');

if (!app.requestSingleInstanceLock()) app.quit();
let win;

function create() {
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 1400, height: 900, minWidth: 700, minHeight: 500,
    backgroundColor: '#f4f2fb', title: 'Inkboard', icon: __dirname + '/icon.png', autoHideMenuBar: true, show: false,
    webPreferences: { contextIsolation: true, sandbox: true, spellcheck: false, backgroundThrottling: false },
  });
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  win.loadURL(URL);
  const wc = win.webContents;
  wc.setVisualZoomLevelLimits(1, 1);   // a pinch zooms the page inside Inkboard, never the whole window
  // links: Google / Firebase sign-in opens in a small window; anything else opens in the normal browser
  wc.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\/([^/]+\.)?(google\.com|googleapis\.com|firebaseapp\.com|github\.io)\//.test(url)) return { action: 'allow', overrideBrowserWindowOptions: { width: 520, height: 680, autoHideMenuBar: true } };
    shell.openExternal(url); return { action: 'deny' };
  });
  wc.on('will-navigate', (e, url) => { if (!url.startsWith(URL) && !/google\.com|firebaseapp\.com/.test(url)) { e.preventDefault(); shell.openExternal(url); } });
  // keys: F11 full screen, Ctrl+R reload, Ctrl+Shift+I tools, Ctrl+0 reset zoom
  wc.on('before-input-event', (e, i) => {
    if (i.type !== 'keyDown') return;
    if (i.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    else if (i.control && i.key.toLowerCase() === 'r') { wc.reloadIgnoringCache(); e.preventDefault(); }
    else if (i.control && i.shift && i.key.toLowerCase() === 'i') { wc.toggleDevTools(); e.preventDefault(); }
  });
  // class recordings that capture the screen: record the whole main screen
  session.defaultSession.setDisplayMediaRequestHandler((req, cb) => {
    desktopCapturer.getSources({ types: ['screen'] }).then(s => cb({ video: s[0] })).catch(() => cb({}));
  }, { useSystemPicker: true });
  wc.on('render-process-gone', () => setTimeout(() => wc.reload(), 500));   // recover by itself instead of a blank window
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(create);
app.on('window-all-closed', () => app.quit());
