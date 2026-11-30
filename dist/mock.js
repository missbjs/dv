import fs from 'fs';
import path from 'path';
import { profileRoot } from './runtime.js';
export const SENSOR_TYPES = [
    'accelerometer', 'gyroscope', 'magnetometer', 'gravity', 'linear-acceleration',
    'ambient-light', 'absolute-orientation', 'relative-orientation',
];
export const VISION_DEFICIENCIES = [
    'none', 'blurredVision', 'reducedContrast', 'achromatopsia', 'deuteranopia', 'protanopia', 'tritanopia',
];
const NETWORK_PRESETS = {
    offline: { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 },
    'slow-3g': { offline: false, latency: 2000, downloadThroughput: (500 * 1024) / 8, uploadThroughput: (500 * 1024) / 8 },
    'fast-3g': { offline: false, latency: 562.5, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 },
    none: { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 },
};
/** Parse "1,2,3" into numbers, requiring exactly `count` finite values. */
export function parseNumbers(value, count, label) {
    const parts = value.split(',').map((s) => s.trim());
    const nums = parts.map(Number);
    if (parts.length !== count || parts.some((p) => p === '') || nums.some((n) => !Number.isFinite(n))) {
        throw new Error(`${label}: expected ${count} comma-separated number(s), got "${value}"`);
    }
    return nums;
}
/** Parse "WIDTHxHEIGHT[@DPR]" (e.g. 390x844@3). */
export function parseViewport(value, mobile = false) {
    const m = /^(\d+)x(\d+)(?:@(\d+(?:\.\d+)?))?$/i.exec(value.trim());
    if (!m)
        throw new Error(`viewport: expected WIDTHxHEIGHT[@DPR] (e.g. 390x844@3), got "${value}"`);
    return { width: Number(m[1]), height: Number(m[2]), dpr: m[3] ? Number(m[3]) : 1, mobile };
}
export function parseGeolocation(value) {
    if (value === 'unavailable')
        return 'unavailable';
    const parts = value.split(',');
    if (parts.length < 2 || parts.length > 3) {
        throw new Error(`geo: expected LAT,LNG[,ACCURACY] or "unavailable", got "${value}"`);
    }
    const [latitude, longitude, accuracy = 100] = parseNumbers(value, parts.length, 'geo');
    if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180)
        throw new Error('geo: latitude must be within ±90 and longitude within ±180');
    return { latitude, longitude, accuracy };
}
export function parseIdle(value) {
    const m = /^(active|idle)-(unlocked|locked)$/.exec(value);
    if (!m)
        throw new Error(`idle: expected active-unlocked | active-locked | idle-unlocked | idle-locked, got "${value}"`);
    return { isUserActive: m[1] === 'active', isScreenUnlocked: m[2] === 'unlocked' };
}
export function parsePressure(value) {
    const m = /^([a-z]+):(nominal|fair|serious|critical)$/.exec(value);
    if (!m)
        throw new Error(`pressure: expected SOURCE:STATE (e.g. cpu:critical; states nominal|fair|serious|critical), got "${value}"`);
    return { source: m[1], state: m[2] };
}
/** One sensor reading in CDP shape: ambient-light is a scalar, orientations a quaternion, the rest xyz. */
function sensorReading(type, value) {
    if (type === 'ambient-light')
        return { single: { value: Array.isArray(value) ? value[0] : value } };
    const v = Array.isArray(value) ? value : [value];
    if (type === 'absolute-orientation' || type === 'relative-orientation') {
        return { quaternion: { x: v[0], y: v[1], z: v[2], w: v[3] } };
    }
    return { xyz: { x: v[0], y: v[1], z: v[2] } };
}
export function parseSensor(type, value) {
    if (type === 'ambient-light')
        return parseNumbers(value, 1, type)[0];
    if (type === 'absolute-orientation' || type === 'relative-orientation')
        return parseNumbers(value, 4, `${type} (x,y,z,w)`);
    return parseNumbers(value, 3, `${type} (x,y,z)`);
}
const MEDIA_FEATURES = [
    ['colorScheme', 'prefers-color-scheme'],
    ['reducedMotion', 'prefers-reduced-motion'],
    ['reducedData', 'prefers-reduced-data'],
    ['reducedTransparency', 'prefers-reduced-transparency'],
    ['forcedColors', 'forced-colors'],
    ['contrast', 'prefers-contrast'],
    ['colorGamut', 'color-gamut'],
];
function mediaCall(s) {
    const features = MEDIA_FEATURES
        .filter(([key]) => s[key] !== undefined)
        .map(([key, name]) => ({ name, value: String(s[key]) }));
    if (s.media === undefined && features.length === 0)
        return null;
    // `media: ''` hands the media type back to the page; it is what "no override" means here.
    return { method: 'Emulation.setEmulatedMedia', params: { media: s.media ?? '', features } };
}
/** Every CDP call needed to put `s` into effect, in dependency order. */
export function buildMockCalls(s) {
    const calls = [];
    const push = (method, params) => calls.push({ method, params });
    const media = mediaCall(s);
    if (media)
        calls.push(media);
    if (s.visionDeficiency !== undefined)
        push('Emulation.setEmulatedVisionDeficiency', { type: s.visionDeficiency });
    if (s.autoDarkMode !== undefined)
        push('Emulation.setAutoDarkModeOverride', { enabled: s.autoDarkMode });
    if (s.focusEmulation !== undefined)
        push('Emulation.setFocusEmulationEnabled', { enabled: s.focusEmulation });
    if (s.viewport) {
        const { width, height, dpr, mobile } = s.viewport;
        const landscape = s.screenOrientation ? s.screenOrientation === 'landscape' : width > height;
        push('Emulation.setDeviceMetricsOverride', {
            width, height, deviceScaleFactor: dpr, mobile,
            screenOrientation: landscape ? { type: 'landscapePrimary', angle: 90 } : { type: 'portraitPrimary', angle: 0 },
        });
    }
    if (s.touch !== undefined) {
        push('Emulation.setTouchEmulationEnabled', { enabled: s.touch, maxTouchPoints: s.touch ? 5 : 0 });
        push('Emulation.setEmitTouchEventsForMouse', { enabled: s.touch, configuration: 'mobile' });
    }
    if (s.hideScrollbars !== undefined)
        push('Emulation.setScrollbarsHidden', { hidden: s.hideScrollbars });
    if (s.disableJs !== undefined)
        push('Emulation.setScriptExecutionDisabled', { value: s.disableJs });
    if (s.locale !== undefined)
        push('Emulation.setLocaleOverride', { locale: s.locale });
    if (s.timezone !== undefined)
        push('Emulation.setTimezoneOverride', { timezoneId: s.timezone });
    if (s.userAgent !== undefined)
        push('Emulation.setUserAgentOverride', { userAgent: s.userAgent });
    if (s.cpuThrottle !== undefined)
        push('Emulation.setCPUThrottlingRate', { rate: s.cpuThrottle });
    if (s.hardwareConcurrency !== undefined)
        push('Emulation.setHardwareConcurrencyOverride', { hardwareConcurrency: s.hardwareConcurrency });
    if (s.network !== undefined || s.cacheDisabled !== undefined || s.blockUrls)
        push('Network.enable');
    if (s.network !== undefined)
        push('Network.emulateNetworkConditions', { ...NETWORK_PRESETS[s.network] });
    if (s.cacheDisabled !== undefined)
        push('Network.setCacheDisabled', { cacheDisabled: s.cacheDisabled });
    if (s.blockUrls)
        push('Network.setBlockedURLs', { urls: s.blockUrls });
    if (s.geolocation === 'unavailable')
        push('Emulation.setGeolocationOverride', {});
    else if (s.geolocation)
        push('Emulation.setGeolocationOverride', { ...s.geolocation });
    if (s.orientation)
        push('DeviceOrientation.setDeviceOrientationOverride', { ...s.orientation });
    for (const [type, value] of Object.entries(s.sensors ?? {})) {
        push('Emulation.setSensorOverrideEnabled', { enabled: true, type });
        push('Emulation.setSensorOverrideReadings', { type, reading: sensorReading(type, value) });
    }
    if (s.idle)
        push('Emulation.setIdleOverride', { ...s.idle });
    if (s.pressure) {
        push('Emulation.setPressureSourceOverrideEnabled', { enabled: true, source: s.pressure.source });
        push('Emulation.setPressureStateOverride', { source: s.pressure.source, state: s.pressure.state });
    }
    const overlays = [
        [s.fps, 'Overlay.setShowFPSCounter', { show: s.fps }],
        [s.paintFlashing, 'Overlay.setShowPaintRects', { result: s.paintFlashing }],
        [s.layoutShiftRegions, 'Overlay.setShowLayoutShiftRegions', { result: s.layoutShiftRegions }],
        [s.scrollBottleneck, 'Overlay.setShowScrollBottleneckRects', { show: s.scrollBottleneck }],
    ];
    const wanted = overlays.filter(([on]) => on !== undefined);
    if (wanted.length) {
        push('DOM.enable');
        push('Overlay.enable');
        for (const [, method, params] of wanted)
            push(method, params);
    }
    return calls;
}
/**
 * The overrides another session's detach can wipe (emulated media, vision deficiency,
 * auto dark mode, focus emulation). The holder replays these when Blink reports the
 * wipe (CSS.mediaQueryResultChanged) and on a slow safety poll.
 */
export function buildReassertCalls(s) {
    const media = mediaCall(s);
    const calls = media ? [media] : [];
    if (s.visionDeficiency !== undefined)
        calls.push({ method: 'Emulation.setEmulatedVisionDeficiency', params: { type: s.visionDeficiency } });
    if (s.autoDarkMode !== undefined)
        calls.push({ method: 'Emulation.setAutoDarkModeOverride', params: { enabled: s.autoDarkMode } });
    if (s.focusEmulation !== undefined)
        calls.push({ method: 'Emulation.setFocusEmulationEnabled', params: { enabled: s.focusEmulation } });
    return calls;
}
/**
 * True when the emulated media is only a media TYPE (print/screen). That is exactly what the
 * DevTools Rendering tab's "Emulate CSS media type" dropdown controls, so the holder drives
 * that dropdown. Media features (colour scheme, ...) live in other Rendering controls and go
 * straight to CDP.
 */
export function mediaTypeViaDevTools(s) {
    return s.media !== undefined && MEDIA_FEATURES.every(([key]) => s[key] === undefined);
}
/** Drop the setEmulatedMedia call - used when the DevTools dropdown already applied it. */
export function withoutMediaCall(calls) {
    return calls.filter((c) => c.method !== 'Emulation.setEmulatedMedia');
}
/** The calls that take `s` back off — run after the holder is gone, since the viewport outlives its session. */
export function buildClearCalls(s) {
    const calls = [];
    const push = (method, params) => calls.push({ method, params });
    if (mediaCall(s))
        push('Emulation.setEmulatedMedia', { media: '', features: [] });
    if (s.visionDeficiency !== undefined)
        push('Emulation.setEmulatedVisionDeficiency', { type: 'none' });
    if (s.autoDarkMode !== undefined)
        push('Emulation.setAutoDarkModeOverride', {});
    if (s.focusEmulation !== undefined)
        push('Emulation.setFocusEmulationEnabled', { enabled: false });
    if (s.viewport)
        push('Emulation.clearDeviceMetricsOverride');
    if (s.touch !== undefined)
        push('Emulation.setTouchEmulationEnabled', { enabled: false });
    if (s.hideScrollbars !== undefined)
        push('Emulation.setScrollbarsHidden', { hidden: false });
    if (s.disableJs !== undefined)
        push('Emulation.setScriptExecutionDisabled', { value: false });
    if (s.locale !== undefined)
        push('Emulation.setLocaleOverride', {});
    if (s.timezone !== undefined)
        push('Emulation.setTimezoneOverride', { timezoneId: '' });
    if (s.userAgent !== undefined)
        push('Emulation.setUserAgentOverride', { userAgent: '' });
    if (s.cpuThrottle !== undefined)
        push('Emulation.setCPUThrottlingRate', { rate: 1 });
    if (s.hardwareConcurrency !== undefined)
        push('Emulation.setHardwareConcurrencyOverride', { hardwareConcurrency: 0 });
    if (s.network !== undefined)
        push('Network.emulateNetworkConditions', { ...NETWORK_PRESETS.none });
    if (s.cacheDisabled !== undefined)
        push('Network.setCacheDisabled', { cacheDisabled: false });
    if (s.blockUrls)
        push('Network.setBlockedURLs', { urls: [] });
    if (s.geolocation !== undefined)
        push('Emulation.clearGeolocationOverride');
    if (s.orientation)
        push('DeviceOrientation.clearDeviceOrientationOverride');
    for (const type of Object.keys(s.sensors ?? {}))
        push('Emulation.setSensorOverrideEnabled', { enabled: false, type });
    if (s.idle)
        push('Emulation.clearIdleOverride');
    if (s.pressure)
        push('Emulation.setPressureSourceOverrideEnabled', { enabled: false, source: s.pressure.source });
    for (const [on, method, key] of [
        [s.fps, 'Overlay.setShowFPSCounter', 'show'],
        [s.paintFlashing, 'Overlay.setShowPaintRects', 'result'],
        [s.layoutShiftRegions, 'Overlay.setShowLayoutShiftRegions', 'result'],
        [s.scrollBottleneck, 'Overlay.setShowScrollBottleneckRects', 'show'],
    ]) {
        if (on !== undefined)
            push(method, { [key]: false });
    }
    return calls;
}
/** Later settings win key by key; `sensors` merges per sensor so `--gyroscope` then `--accelerometer` accumulate. */
export function mergeSettings(base, next) {
    const merged = { ...base, ...next };
    if (base.sensors || next.sensors)
        merged.sensors = { ...base.sensors, ...next.sensors };
    return merged;
}
export function mockDir() {
    return path.join(profileRoot(), '.mock');
}
export function mockStatePath(profile, tab) {
    // Tab ids are hex GUIDs, but the name still comes from the browser — keep it filename-safe.
    return path.join(mockDir(), `${profile}-${tab.replace(/[^A-Za-z0-9_-]/g, '_')}.json`);
}
export function readMockState(file) {
    try {
        return JSON.parse(fs.readFileSync(file, 'utf8'));
    }
    catch {
        return null;
    }
}
export function writeMockState(state) {
    const file = mockStatePath(state.profile, state.tab);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(state, null, 2));
    return file;
}
export function isAlive(pid) {
    try {
        process.kill(pid, 0);
        return true;
    }
    catch (e) {
        return e.code === 'EPERM';
    }
}
/** Holders of this profile that are still running; stale state files are swept as a side effect. */
export function listMockStates(profile) {
    const dir = mockDir();
    if (!fs.existsSync(dir))
        return [];
    const live = [];
    for (const name of fs.readdirSync(dir)) {
        if (!name.startsWith(`${profile}-`) || !name.endsWith('.json'))
            continue;
        const file = path.join(dir, name);
        const state = readMockState(file);
        if (state?.profile === profile && isAlive(state.pid))
            live.push(state);
        else if (state?.profile === profile)
            fs.rmSync(file, { force: true });
    }
    return live;
}
//# sourceMappingURL=mock.js.map