/**
 * DevTools-style emulation ("Rendering", "Sensors", "Network conditions", device
 * toolbar) as one declarative settings object. `buildMockCalls` turns it into CDP
 * calls and `buildClearCalls` into the calls that undo it, so both are testable
 * without a browser.
 */
export interface MockSettings {
    media?: 'print' | 'screen';
    colorScheme?: 'light' | 'dark' | 'no-preference';
    reducedMotion?: 'reduce' | 'no-preference';
    reducedData?: 'reduce' | 'no-preference';
    reducedTransparency?: 'reduce' | 'no-preference';
    forcedColors?: 'active' | 'none';
    contrast?: 'more' | 'less' | 'custom' | 'no-preference';
    colorGamut?: 'srgb' | 'p3' | 'rec2020';
    visionDeficiency?: string;
    autoDarkMode?: boolean;
    focusEmulation?: boolean;
    viewport?: {
        width: number;
        height: number;
        dpr: number;
        mobile: boolean;
    };
    screenOrientation?: 'portrait' | 'landscape';
    touch?: boolean;
    hideScrollbars?: boolean;
    disableJs?: boolean;
    locale?: string;
    timezone?: string;
    userAgent?: string;
    cpuThrottle?: number;
    hardwareConcurrency?: number;
    network?: 'offline' | 'slow-3g' | 'fast-3g' | 'none';
    cacheDisabled?: boolean;
    blockUrls?: string[];
    geolocation?: {
        latitude: number;
        longitude: number;
        accuracy: number;
    } | 'unavailable';
    orientation?: {
        alpha: number;
        beta: number;
        gamma: number;
    };
    sensors?: Partial<Record<SensorType, number | number[]>>;
    idle?: {
        isUserActive: boolean;
        isScreenUnlocked: boolean;
    };
    pressure?: {
        source: string;
        state: string;
    };
    fps?: boolean;
    paintFlashing?: boolean;
    layoutShiftRegions?: boolean;
    scrollBottleneck?: boolean;
}
export declare const SENSOR_TYPES: readonly ['accelerometer', 'gyroscope', 'magnetometer', 'gravity', 'linear-acceleration', 'ambient-light', 'absolute-orientation', 'relative-orientation'];
export type SensorType = typeof SENSOR_TYPES[number];
export declare const VISION_DEFICIENCIES: readonly ['none', 'blurredVision', 'reducedContrast', 'achromatopsia', 'deuteranopia', 'protanopia', 'tritanopia'];
export interface CdpCall {
    method: string;
    params?: Record<string, unknown>;
}
/** Parse "1,2,3" into numbers, requiring exactly `count` finite values. */
export declare function parseNumbers(value: string, count: number, label: string): number[];
/** Parse "WIDTHxHEIGHT[@DPR]" (e.g. 390x844@3). */
export declare function parseViewport(value: string, mobile?: boolean): NonNullable<MockSettings['viewport']>;
export declare function parseGeolocation(value: string): NonNullable<MockSettings['geolocation']>;
export declare function parseIdle(value: string): NonNullable<MockSettings['idle']>;
export declare function parsePressure(value: string): NonNullable<MockSettings['pressure']>;
export declare function parseSensor(type: SensorType, value: string): number | number[];
/** Every CDP call needed to put `s` into effect, in dependency order. */
export declare function buildMockCalls(s: MockSettings): CdpCall[];
/**
 * The overrides another session's detach can wipe (emulated media, vision deficiency,
 * auto dark mode, focus emulation). The holder replays these when Blink reports the
 * wipe (CSS.mediaQueryResultChanged) and on a slow safety poll.
 */
export declare function buildReassertCalls(s: MockSettings): CdpCall[];
/**
 * True when the emulated media is only a media TYPE (print/screen). That is exactly what the
 * DevTools Rendering tab's "Emulate CSS media type" dropdown controls, so the holder drives
 * that dropdown. Media features (colour scheme, ...) live in other Rendering controls and go
 * straight to CDP.
 */
export declare function mediaTypeViaDevTools(s: MockSettings): boolean;
/** Drop the setEmulatedMedia call - used when the DevTools dropdown already applied it. */
export declare function withoutMediaCall(calls: CdpCall[]): CdpCall[];
/** The calls that take `s` back off — run after the holder is gone, since the viewport outlives its session. */
export declare function buildClearCalls(s: MockSettings): CdpCall[];
/** Later settings win key by key; `sensors` merges per sensor so `--gyroscope` then `--accelerometer` accumulate. */
export declare function mergeSettings(base: MockSettings, next: MockSettings): MockSettings;
export interface MockState {
    profile: string;
    tab: string;
    pid: number;
    startedAt: string;
    settings: MockSettings;
    /** How the media type was applied: the real DevTools Rendering dropdown, or a direct CDP call. */
    via?: 'devtools' | 'direct';
    /** The DevTools window dv drives for this tab; `opened` = dv opened it (so --clear closes it). */
    devtools?: {
        tab: string;
        opened: boolean;
    };
}
export declare function mockDir(): string;
export declare function mockStatePath(profile: string, tab: string): string;
export declare function readMockState(file: string): MockState | null;
export declare function writeMockState(state: MockState): string;
export declare function isAlive(pid: number): boolean;
/** Holders of this profile that are still running; stale state files are swept as a side effect. */
export declare function listMockStates(profile: string): MockState[];
//# sourceMappingURL=mock.d.ts.map