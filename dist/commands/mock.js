import { spawn } from 'node:child_process';
import fs from 'fs';
import chalk from 'chalk';
import { CDPClient } from '../cdp.js';
import { targetTab } from '../tab.js';
import { getPortFromProfile } from '../utils.js';
import { selfCommand } from '../runtime.js';
import { openDevToolsFor, setMediaViaRenderingTab } from '../devtools-rendering.js';
import { printStructured } from '../output.js';
import { SENSOR_TYPES, VISION_DEFICIENCIES, buildClearCalls, buildMockCalls, buildReassertCalls, isAlive, mediaTypeViaDevTools, withoutMediaCall, listMockStates, mergeSettings, mockStatePath, parseGeolocation, parseIdle, parseNumbers, parsePressure, parseSensor, parseViewport, readMockState, writeMockState, } from '../mock.js';
const SETTINGS_ENV = 'DV_MOCK_SETTINGS';
const INHERIT_DEVTOOLS_ENV = 'DV_MOCK_DEVTOOLS'; // frontend tab id a replaced holder had opened
const SAFETY_POLL_MS = 500;
function oneOf(value, allowed, label) {
    if (!allowed.includes(value))
        throw new Error(`${label}: expected ${allowed.join(' | ')}, got "${value}"`);
    return value;
}
const camel = (kebab) => kebab.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
/** Turn parsed CLI flags into settings. Throws a one-line message on a bad value. */
export function optionsToSettings(o) {
    const s = {};
    const str = (k) => (typeof o[k] === 'string' ? o[k] : undefined);
    const num = (k, label) => {
        const v = str(k);
        if (v === undefined)
            return undefined;
        const n = Number(v);
        if (!Number.isFinite(n) || n < 0)
            throw new Error(`${label}: expected a non-negative number, got "${v}"`);
        return n;
    };
    let v;
    if ((v = str('media')))
        s.media = oneOf(v, ['print', 'screen'], '--media');
    if ((v = str('colorScheme')))
        s.colorScheme = oneOf(v, ['light', 'dark', 'no-preference'], '--color-scheme');
    if ((v = str('reducedMotion')))
        s.reducedMotion = oneOf(v, ['reduce', 'no-preference'], '--reduced-motion');
    if ((v = str('reducedData')))
        s.reducedData = oneOf(v, ['reduce', 'no-preference'], '--reduced-data');
    if ((v = str('reducedTransparency')))
        s.reducedTransparency = oneOf(v, ['reduce', 'no-preference'], '--reduced-transparency');
    if ((v = str('forcedColors')))
        s.forcedColors = oneOf(v, ['active', 'none'], '--forced-colors');
    if ((v = str('contrast')))
        s.contrast = oneOf(v, ['more', 'less', 'custom', 'no-preference'], '--contrast');
    if ((v = str('colorGamut')))
        s.colorGamut = oneOf(v, ['srgb', 'p3', 'rec2020'], '--color-gamut');
    if ((v = str('visionDeficiency')))
        s.visionDeficiency = oneOf(v, VISION_DEFICIENCIES, '--vision-deficiency');
    if (o.autoDarkMode)
        s.autoDarkMode = true;
    if (o.focus)
        s.focusEmulation = true;
    if ((v = str('viewport')))
        s.viewport = parseViewport(v, Boolean(o.mobile));
    if ((v = str('screenOrientation')))
        s.screenOrientation = oneOf(v, ['portrait', 'landscape'], '--screen-orientation');
    if (o.touch)
        s.touch = true;
    if (o.hideScrollbars)
        s.hideScrollbars = true;
    if (o.disableJs)
        s.disableJs = true;
    if ((v = str('locale')))
        s.locale = v;
    if ((v = str('timezone')))
        s.timezone = v;
    if ((v = str('userAgent')))
        s.userAgent = v;
    const cpu = num('cpu', '--cpu');
    if (cpu !== undefined) {
        if (cpu < 1)
            throw new Error('--cpu: slowdown factor must be 1 or more (4 = 4x slower)');
        s.cpuThrottle = cpu;
    }
    const cores = num('cores', '--cores');
    if (cores !== undefined)
        s.hardwareConcurrency = Math.max(1, Math.round(cores));
    if ((v = str('network')))
        s.network = oneOf(v, ['offline', 'slow-3g', 'fast-3g', 'none'], '--network');
    if (o.disableCache)
        s.cacheDisabled = true;
    if (Array.isArray(o.blockUrl) && o.blockUrl.length)
        s.blockUrls = o.blockUrl;
    if ((v = str('geo')))
        s.geolocation = parseGeolocation(v);
    if ((v = str('orientation'))) {
        const [alpha, beta, gamma] = parseNumbers(v, 3, '--orientation (alpha,beta,gamma)');
        s.orientation = { alpha, beta, gamma };
    }
    for (const type of SENSOR_TYPES) {
        if ((v = str(camel(type))))
            (s.sensors ??= {})[type] = parseSensor(type, v);
    }
    if ((v = str('idle')))
        s.idle = parseIdle(v);
    if ((v = str('pressure')))
        s.pressure = parsePressure(v);
    if (o.fps)
        s.fps = true;
    if (o.paintFlashing)
        s.paintFlashing = true;
    if (o.layoutShiftRegions)
        s.layoutShiftRegions = true;
    if (o.scrollBottleneck)
        s.scrollBottleneck = true;
    return s;
}
/** Run calls one by one; a command this Chrome does not know must not stop the rest. */
async function runCalls(client, calls) {
    const errors = [];
    for (const call of calls) {
        try {
            await client.send(call.method, call.params);
        }
        catch (error) {
            errors.push(`${call.method}: ${error instanceof Error ? error.message : error}`);
        }
    }
    return errors;
}
/**
 * The long-lived half. CDP overrides belong to the connection that set them, so
 * something has to keep a connection open; this process does, until the tab
 * closes, it is killed by `mock --clear`, or (foreground) Ctrl+C.
 *
 * A print/screen media type is applied through the real DevTools Rendering tab
 * ("Emulate CSS media type" dropdown), like a person using F12. Chrome keeps emulated
 * media in state shared by every session on the tab, and ANY session detaching (a short
 * `dv eval`, a screenshot, DevTools itself) resets it. So the holder also listens for
 * CSS.mediaQueryResultChanged - fired ~4ms after such a wipe - and puts the value back at
 * once; a slow poll is the safety net. If the DevTools UI cannot be driven, the media type
 * is set by a direct CDP call instead (state.via = 'direct').
 */
export async function runMockHolder(profile, tab, settings, announce = false, inheritedFrontend) {
    const port = getPortFromProfile(profile);
    const client = new CDPClient(port);
    await client.connect(tab);
    const errors = [];
    let via;
    let devtools;
    let calls = buildMockCalls(settings);
    if (mediaTypeViaDevTools(settings)) {
        try {
            const dt = await openDevToolsFor(port, tab);
            // A window the previous holder of this tab opened is still dv's to close.
            devtools = { tab: dt.frontend, opened: dt.opened || dt.frontend === inheritedFrontend };
            await setMediaViaRenderingTab(port, dt.frontend, settings.media);
            via = 'devtools';
            calls = withoutMediaCall(calls);
        }
        catch (error) {
            via = 'direct';
            errors.push(`DevTools Rendering tab unavailable, set media directly: ${error instanceof Error ? error.message : error}`);
        }
    }
    errors.push(...(await runCalls(client, calls)));
    const state = {
        profile, tab, pid: process.pid, startedAt: new Date().toISOString(), settings, errors, via, devtools,
    };
    const file = writeMockState(state);
    const bye = () => {
        // Only remove our own record: a replacement holder may already own the file.
        if (readMockState(file)?.pid === process.pid)
            fs.rmSync(file, { force: true });
        process.exit(0);
    };
    client.on('disconnected', bye);
    process.on('SIGINT', bye);
    process.on('SIGTERM', bye);
    if (announce) {
        for (const e of errors)
            console.error(chalk.red(`✗ ${e}`));
        console.log(chalk.green(`✓ Mock active on tab ${tab} — press Ctrl+C to end it`));
    }
    const reassert = buildReassertCalls(settings);
    if (reassert.length) {
        let busy = false;
        let again = false;
        const run = () => {
            if (busy) {
                again = true;
                return;
            }
            busy = true;
            runCalls(client, reassert).finally(() => {
                busy = false;
                if (again) {
                    again = false;
                    run();
                }
            });
        };
        try {
            await client.send('DOM.enable');
            await client.send('CSS.enable');
            client.on('CSS.mediaQueryResultChanged', run);
        }
        catch { /* the poll below still covers it */ }
        setInterval(run, SAFETY_POLL_MS);
    }
    else {
        setInterval(() => { }, 1 << 30); // keep the event loop alive
    }
}
function stopHolder(state) {
    try {
        process.kill(state.pid);
    }
    catch { /* already gone */ }
    fs.rmSync(mockStatePath(state.profile, state.tab), { force: true });
}
async function waitFor(check, ms) {
    const deadline = Date.now() + ms;
    while (Date.now() < deadline) {
        if (check())
            return true;
        await new Promise((r) => setTimeout(r, 100));
    }
    return check();
}
export async function mock(options) {
    const profile = options.profile;
    const port = getPortFromProfile(profile);
    try {
        if (options.list) {
            const states = listMockStates(profile);
            if (printStructured({ mocks: states }, options))
                return;
            if (!states.length) {
                console.log(chalk.gray('No active mocks.'));
                return;
            }
            for (const st of states) {
                console.log(chalk.blue(`tab ${st.tab}`) + chalk.gray(`  pid ${st.pid}  since ${st.startedAt}`));
                console.log(chalk.gray('  ' + JSON.stringify(st.settings)));
            }
            return;
        }
        if (options.clear) {
            const requested = targetTab(options);
            const targets = listMockStates(profile).filter((st) => options.allTabs || !requested || st.tab === requested);
            if (!options.allTabs && !requested && targets.length > 1) {
                throw new Error(`${targets.length} tabs have active mocks; pass --tab <id> or --all-tabs.`);
            }
            const cleared = [];
            for (const st of targets) {
                stopHolder(st);
                if (st.devtools?.opened) {
                    // DevTools window dv opened for this mock: closing it is dv's to do. A window that
                    // was already open (the user's) is left alone.
                    await new CDPClient(port).closeTab(st.devtools.tab).catch(() => { });
                }
                // The viewport override outlives its session, so undo what the holder's death does not.
                const client = new CDPClient(port);
                try {
                    await client.connect(st.tab);
                    await runCalls(client, buildClearCalls(st.settings));
                }
                catch { /* tab already closed: nothing left to clear */ }
                finally {
                    await client.close();
                }
                cleared.push(st.tab);
            }
            if (printStructured({ cleared }, options))
                return;
            console.log(cleared.length ? chalk.green(`✓ Cleared mocks on ${cleared.length} tab(s)`) : chalk.gray('No active mocks to clear.'));
            return;
        }
        const next = optionsToSettings(options);
        if (Object.keys(next).length === 0) {
            throw new Error('Nothing to mock. Pass at least one setting (see --help), or use --list / --clear.');
        }
        let tab = targetTab(options);
        if (!tab)
            tab = (await new CDPClient(port).resolveCurrentTab()).id;
        const file = mockStatePath(profile, tab);
        const previous = readMockState(file);
        const settings = previous && isAlive(previous.pid) ? mergeSettings(previous.settings, next) : next;
        if (options.foreground) {
            if (previous && isAlive(previous.pid))
                stopHolder(previous);
            await runMockHolder(profile, tab, settings, true, previous?.devtools?.opened ? previous.devtools.tab : undefined);
            return;
        }
        if (previous && isAlive(previous.pid))
            stopHolder(previous);
        const self = selfCommand();
        const child = spawn(self.file, [...self.args, '__mock-holder', '--tab', tab], {
            detached: true, stdio: 'ignore', windowsHide: true,
            env: {
                ...process.env, DV_BIN_NAME: profile, [SETTINGS_ENV]: JSON.stringify(settings),
                ...(previous?.devtools?.opened ? { [INHERIT_DEVTOOLS_ENV]: previous.devtools.tab } : {}),
            },
        });
        let spawnError;
        child.on('error', (e) => { spawnError = e; });
        child.unref();
        let started = null;
        await waitFor(() => {
            if (spawnError)
                return true;
            const st = readMockState(file);
            if (st && st.pid === child.pid) {
                started = st;
                return true;
            }
            return false;
        }, 15000);
        if (spawnError)
            throw spawnError;
        const held = started;
        if (!held)
            throw new Error(`Mock holder did not start for tab ${tab}. Is Chrome running? Try "${profile} start".`);
        const errors = held.errors ?? [];
        if (printStructured({ tab, pid: held.pid, settings, errors }, options)) {
            if (errors.length)
                process.exit(1);
            return;
        }
        console.log(chalk.green(`✓ Mock active on tab ${tab}`));
        console.log(chalk.gray(JSON.stringify(settings)));
        for (const e of errors)
            console.error(chalk.red(`✗ ${e}`));
        console.log(chalk.gray(`Held by background process ${held.pid}; end it with: ${profile} mock --clear --tab ${tab}`));
        if (errors.length)
            process.exit(1);
    }
    catch (error) {
        console.error(chalk.red(`Error: ${error instanceof Error ? error.message : error}`));
        process.exit(1);
    }
}
/** Entry for the hidden `__mock-holder` command. */
export async function mockHolderEntry(options) {
    const raw = process.env[SETTINGS_ENV];
    if (!raw) {
        console.error('missing settings');
        process.exit(1);
    }
    await runMockHolder(options.profile, options.tab, JSON.parse(raw), false, process.env[INHERIT_DEVTOOLS_ENV]);
}
//# sourceMappingURL=mock.js.map