import { execFileSync, spawnSync } from 'child_process';
import { existsSync } from 'fs';
import { join } from 'path';
/** Chromium-based, CDP-capable browsers in order of preference. */
const WIN_EXES = [
    ['Google', 'Chrome', 'Application', 'chrome.exe'],
    ['Microsoft', 'Edge', 'Application', 'msedge.exe'],
    ['Chromium', 'Application', 'chrome.exe'],
    ['BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'],
];
const WIN_APP_PATHS = ['chrome.exe', 'msedge.exe', 'brave.exe'];
const MAC_APPS = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
];
const LINUX_BINS = [
    'google-chrome',
    'google-chrome-stable',
    'microsoft-edge',
    'microsoft-edge-stable',
    'chromium',
    'chromium-browser',
    'brave-browser',
];
function winRegistryPath(exe) {
    for (const hive of ['HKCU', 'HKLM']) {
        try {
            const out = execFileSync('reg', ['query', `${hive}\\Software\\Microsoft\\Windows\\CurrentVersion\\App Paths\\${exe}`, '/ve'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
            const match = out.match(/REG_SZ\s+(.+)/);
            const path = match?.[1].trim();
            if (path && existsSync(path))
                return path;
        }
        catch { /* key missing */ }
    }
    return undefined;
}
function winPath() {
    const roots = [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA]
        .filter((r) => !!r);
    for (const parts of WIN_EXES) {
        for (const root of roots) {
            const path = join(root, ...parts);
            if (existsSync(path))
                return path;
        }
    }
    for (const exe of WIN_APP_PATHS) {
        const path = winRegistryPath(exe);
        if (path)
            return path;
    }
    return undefined;
}
function linuxPath() {
    for (const bin of LINUX_BINS) {
        const res = spawnSync('which', [bin], { encoding: 'utf8' });
        const path = res.stdout?.trim();
        if (res.status === 0 && path)
            return path;
    }
    return undefined;
}
/** Locate an installed CDP-capable browser. CHROME_PATH wins if it exists. */
export function findBrowser() {
    const override = process.env.CHROME_PATH;
    if (override && existsSync(override))
        return override;
    if (process.platform === 'win32')
        return winPath();
    if (process.platform === 'darwin')
        return MAC_APPS.find(existsSync);
    return linuxPath();
}
function run(cmd, args) {
    const res = spawnSync(cmd, args, { stdio: 'ignore' });
    return res.status === 0;
}
/** Best-effort silent install of Chrome via the platform package manager. */
export function installChrome() {
    if (process.platform === 'win32') {
        return run('winget', [
            'install', '-e', '--id', 'Google.Chrome', '--silent',
            '--accept-package-agreements', '--accept-source-agreements',
        ]);
    }
    if (process.platform === 'darwin') {
        return run('brew', ['install', '--cask', 'google-chrome']);
    }
    const sudo = process.getuid?.() === 0 ? [] : ['sudo', '-n'];
    const attempts = [
        [...sudo, 'apt-get', 'install', '-y', 'chromium'],
        [...sudo, 'apt-get', 'install', '-y', 'chromium-browser'],
        [...sudo, 'dnf', 'install', '-y', 'chromium'],
        [...sudo, 'pacman', '-S', '--noconfirm', 'chromium'],
        [...sudo, 'zypper', '--non-interactive', 'install', 'chromium'],
    ];
    return attempts.some(([cmd, ...args]) => run(cmd, args));
}
/** Find a browser, installing Chrome if none is present. */
export function resolveBrowser() {
    return findBrowser() ?? (installChrome() ? findBrowser() : undefined);
}
//# sourceMappingURL=browser-path.js.map