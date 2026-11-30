import { describe, it, expect } from 'vitest';
import {
  buildReassertCalls, mediaTypeViaDevTools, withoutMediaCall,
  buildMockCalls, buildClearCalls, mergeSettings, parseGeolocation, parseIdle,
  parsePressure, parseViewport, parseNumbers,
} from '../src/mock.js';
import { optionsToSettings } from '../src/commands/mock.js';

describe('mock settings → CDP calls', () => {
  it('print mode is one setEmulatedMedia call', () => {
    expect(buildMockCalls({ media: 'print' })).toEqual([
      { method: 'Emulation.setEmulatedMedia', params: { media: 'print', features: [] } },
    ]);
  });

  it('folds media features into the same call', () => {
    const [call] = buildMockCalls({ colorScheme: 'dark', reducedMotion: 'reduce' });
    expect(call.params).toEqual({
      media: '',
      features: [
        { name: 'prefers-color-scheme', value: 'dark' },
        { name: 'prefers-reduced-motion', value: 'reduce' },
      ],
    });
  });

  it('enables a sensor before feeding it a reading', () => {
    const calls = buildMockCalls({ sensors: { gyroscope: [1, 2, 3], 'ambient-light': 120, 'absolute-orientation': [0, 0, 0, 1] } });
    expect(calls).toEqual([
      { method: 'Emulation.setSensorOverrideEnabled', params: { enabled: true, type: 'gyroscope' } },
      { method: 'Emulation.setSensorOverrideReadings', params: { type: 'gyroscope', reading: { xyz: { x: 1, y: 2, z: 3 } } } },
      { method: 'Emulation.setSensorOverrideEnabled', params: { enabled: true, type: 'ambient-light' } },
      { method: 'Emulation.setSensorOverrideReadings', params: { type: 'ambient-light', reading: { single: { value: 120 } } } },
      { method: 'Emulation.setSensorOverrideEnabled', params: { enabled: true, type: 'absolute-orientation' } },
      { method: 'Emulation.setSensorOverrideReadings', params: { type: 'absolute-orientation', reading: { quaternion: { x: 0, y: 0, z: 0, w: 1 } } } },
    ]);
  });

  it('geolocation "unavailable" sends no coordinates', () => {
    expect(buildMockCalls({ geolocation: 'unavailable' })).toEqual([{ method: 'Emulation.setGeolocationOverride', params: {} }]);
  });

  it('derives screen orientation from the viewport shape unless told otherwise', () => {
    const wide = buildMockCalls({ viewport: { width: 800, height: 400, dpr: 2, mobile: true } })[0];
    expect((wide.params as any).screenOrientation.type).toBe('landscapePrimary');
    const forced = buildMockCalls({ viewport: { width: 800, height: 400, dpr: 2, mobile: true }, screenOrientation: 'portrait' })[0];
    expect((forced.params as any).screenOrientation.type).toBe('portraitPrimary');
  });

  it('clear calls undo exactly what was set, including the viewport that outlives its session', () => {
    const methods = buildClearCalls({ media: 'print', viewport: { width: 1, height: 1, dpr: 1, mobile: false }, geolocation: { latitude: 1, longitude: 2, accuracy: 5 } })
      .map((c) => c.method);
    expect(methods).toEqual(['Emulation.setEmulatedMedia', 'Emulation.clearDeviceMetricsOverride', 'Emulation.clearGeolocationOverride']);
    expect(buildClearCalls({})).toEqual([]);
  });

  it('merges sensors per sensor across invocations', () => {
    const merged = mergeSettings({ media: 'print', sensors: { gyroscope: [1, 1, 1] } }, { sensors: { accelerometer: [0, 0, 9.8] } });
    expect(merged).toEqual({ media: 'print', sensors: { gyroscope: [1, 1, 1], accelerometer: [0, 0, 9.8] } });
  });
});

describe('mock value parsing', () => {
  it('parses geo, viewport, idle, pressure', () => {
    expect(parseGeolocation('35.6,139.7')).toEqual({ latitude: 35.6, longitude: 139.7, accuracy: 100 });
    expect(() => parseGeolocation('91,0')).toThrow(/latitude/);
    expect(parseViewport('390x844@3', true)).toEqual({ width: 390, height: 844, dpr: 3, mobile: true });
    expect(() => parseViewport('390')).toThrow(/WIDTHxHEIGHT/);
    expect(parseIdle('idle-locked')).toEqual({ isUserActive: false, isScreenUnlocked: false });
    expect(parsePressure('cpu:critical')).toEqual({ source: 'cpu', state: 'critical' });
    expect(() => parseNumbers('1,2', 3, 'x')).toThrow(/expected 3/);
  });

  it('maps CLI flags and rejects bad enum values', () => {
    expect(optionsToSettings({ media: 'print', gyroscope: '0,0,1', linearAcceleration: '1,2,3', fps: true }))
      .toEqual({ media: 'print', sensors: { gyroscope: [0, 0, 1], 'linear-acceleration': [1, 2, 3] }, fps: true });
    expect(() => optionsToSettings({ media: 'paper' })).toThrow(/--media/);
    expect(() => optionsToSettings({ cpu: '0.5' })).toThrow(/--cpu/);
  });
});

describe('mock re-assert and DevTools routing', () => {
  const vp = { width: 1, height: 1, dpr: 1, mobile: false };

  it('buildReassertCalls replays media-class overrides only', () => {
    const calls = buildReassertCalls({ media: 'print', viewport: vp, cpuThrottle: 4 });
    expect(calls.map((c) => c.method)).toEqual(['Emulation.setEmulatedMedia']);
    expect(buildReassertCalls({ cpuThrottle: 4 })).toEqual([]);
  });

  it('only a bare media type goes through the DevTools Rendering dropdown', () => {
    expect(mediaTypeViaDevTools({ media: 'print' })).toBe(true);
    expect(mediaTypeViaDevTools({ media: 'screen', cpuThrottle: 2 })).toBe(true);
    expect(mediaTypeViaDevTools({ media: 'print', colorScheme: 'dark' })).toBe(false);
    expect(mediaTypeViaDevTools({ colorScheme: 'dark' })).toBe(false);
    expect(mediaTypeViaDevTools({})).toBe(false);
  });

  it('withoutMediaCall removes only the setEmulatedMedia call', () => {
    const calls = withoutMediaCall(buildMockCalls({ media: 'print', viewport: vp }));
    expect(calls.map((c) => c.method)).toEqual(['Emulation.setDeviceMetricsOverride']);
  });
});
