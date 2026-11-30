#!/usr/bin/env node

import { Command, Option, InvalidArgumentError } from 'commander';
import { start } from './commands/start.js';
import { stop } from './commands/stop.js';
import { status } from './commands/status.js';
import { navigate } from './commands/navigate.js';
import { evalCommand } from './commands/eval.js';
import { snapshot } from './commands/snapshot.js';
import { screenshot } from './commands/screenshot.js';
import { consoleCommand } from './commands/console.js';
import { click } from './commands/click.js';
import { fill } from './commands/fill.js';
import { type } from './commands/type.js';
import { key } from './commands/key.js';
import { tabs } from './commands/tabs.js';
import { windows } from './commands/windows.js';
import { select } from './commands/select.js';
import { newPage } from './commands/new.js';
import { close } from './commands/close.js';
import { resize } from './commands/resize.js';
import { reset } from './commands/reset.js';
import { monitor } from './commands/monitor.js';
import { query } from './commands/query.js';
import { listProfiles } from './profiles.js';
// Network commands
import { network } from './commands/network.js';
import { intercept } from './commands/intercept.js';
import { request } from './commands/request.js';
import { capture } from './commands/capture.js';
import { clearCache } from './commands/clear-cache.js';
// DOM commands
import { inspect } from './commands/inspect.js';
import { queryAll } from './commands/query-all.js';
import { getText } from './commands/get-text.js';
import { getHtml } from './commands/get-html.js';
import { setText } from './commands/set-text.js';
import { setHtml } from './commands/set-html.js';
import { setAttribute } from './commands/set-attribute.js';
// Emulation commands
import { emulate } from './commands/emulate.js';
import { location } from './commands/location.js';
import { userAgent } from './commands/user-agent.js';
import { timezone } from './commands/timezone.js';
import { mock, mockHolderEntry } from './commands/mock.js';
import { throttle } from './commands/throttle.js';
// Storage commands
import { cookies } from './commands/cookies.js';
import { cookiesClear } from './commands/cookies-clear.js';
import { storageClear } from './commands/storage-clear.js';
import { localStorage } from './commands/local-storage.js';
import { sessionStorage } from './commands/session-storage.js';
// New feature commands
import { read } from './commands/read.js';
import { wait } from './commands/wait.js';
import { batch } from './commands/batch.js';
import { find } from './commands/find.js';
import { diff } from './commands/diff.js';
import { a11y } from './commands/a11y.js';
// Medium/low priority feature commands
import { hover } from './commands/hover.js';
import { focus } from './commands/focus.js';
import { perf } from './commands/perf.js';
import { scroll } from './commands/scroll.js';
import { history } from './commands/history.js';
import { upload } from './commands/upload.js';
import { har } from './commands/har.js';
import { dialog } from './commands/dialog.js';
import { frame } from './commands/frame.js';
import { watch } from './commands/watch.js';
import { drag } from './commands/drag.js';
import { highlight } from './commands/highlight.js';
// Agent-browser parity commands
import { dblclick } from './commands/dblclick.js';
import { check, uncheck } from './commands/check.js';
import { scrollIntoView } from './commands/scroll-into-view.js';
import { clipboard } from './commands/clipboard.js';
import { pdf } from './commands/pdf.js';
import { isVisible, isEnabled, isChecked } from './commands/is-state.js';
import { getValue } from './commands/get-value.js';
import { getAttr } from './commands/get-attr.js';
import { getBox } from './commands/get-box.js';
import { getStyles } from './commands/get-styles.js';
import { printStructured } from './output.js';
import chalk from 'chalk';
import { createRequire } from 'node:module';
import { forceProfile } from './runtime.js';
import { runNetworkRecorder, prepareTabCommand } from './network-recorder.js';
import { ensureChromeRunning } from './ensureChrome.js';
import { ensureSkill } from './ensure-skill.js';

// dv.exe has the version baked in at build time (bun --define); there is no
// package.json beside the executable to read.
declare const __DV_VERSION__: string | undefined;
const version = typeof __DV_VERSION__ === 'string'
  ? __DV_VERSION__
  : (createRequire(import.meta.url)('../package.json') as { version: string }).version;

forceProfile(process.argv);

const program = new Command();

/**
 * Parse a viewport dimension. Rejects junk instead of silently passing NaN
 * through, and keeps 0 — which CDP reads as "no override" — a valid value.
 */
function parseDimension(value: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new InvalidArgumentError('must be a non-negative integer (0 clears the override)');
  }
  return parsed;
}

// Detect which binary was invoked for help text display
const binName = process.env.DV_BIN_NAME || 'dv';
program
  .name(binName)
  .description('Chrome DevTools Protocol CLI wrapper')
  .version(version);

// Create --profile option (hidden when invoked via dv1-dv128 wrappers)
const profileOption = new Option('--profile <profile>', `Profile name (${listProfiles().map(p => p.name).join(', ')})`).makeOptionMandatory();
if (process.env.DV_BIN_NAME) {
  profileOption.hidden = true;
}

// Browser focus is resolved afresh; target list order is not an active-tab signal.
const tabOption = new Option('--tab <id>', 'Tab ID (default: live focused/uniquely visible browser tab)');
const legacyTabOption = new Option('--tab-id <id>', 'Deprecated: use --tab instead');

// Private same-binary worker. Profile pinning applies exactly as for public commands.
program.command('__network-recorder', { hidden: true })
  .addOption(profileOption)
  .action((options: { profile: string }) => runNetworkRecorder(options.profile));

// Start Chrome
program
  .command('start')
  .description('Start Chrome with remote debugging')
  .addOption(profileOption)
  .option('--headless', 'Run in headless mode (no visible window)')
  .action(start);

// Status
program
  .command('status')
  .description('Check if Chrome is running and show open tabs (warns on emulated viewports)')
  .addOption(profileOption)
  .option('--json', 'Output as JSON')
  .option('--yaml', 'Output as YAML')
  .option('--no-viewport', 'Skip the per-tab viewport probe')
  .action(status);

// Stop Chrome
program
  .command('stop')
  .description('Stop Chrome process for the current profile')
  .addOption(profileOption)
  .action(stop);

// Navigate / goto
program
  .command('navigate')
  .alias('goto')
  .description('Navigate to URL on the current tab')
  .addOption(profileOption)
  .argument('<url>', 'URL to navigate to')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action((url: string, options: Record<string, any>) => {
    navigate({ ...options, url, profile: options.profile || process.env.DV_PROFILE! });
  });

// Evaluate JavaScript
program
  .command('eval')
  .description('Evaluate JavaScript in the tab')
  .addOption(profileOption)
  .option('-s, --script <script>', 'JavaScript expression to evaluate')
  .option('-f, --file <file>', 'JavaScript file to evaluate')
  .option('--json', 'Output as JSON')
  .option('--yaml', 'Output as YAML')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action(evalCommand);

// Take snapshot
program
  .command('snapshot')
  .description('Take accessibility tree snapshot')
  .addOption(profileOption)
  .option('--json', 'Output as JSON')
  .option('--yaml', 'Output as YAML')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action(snapshot);

// Take screenshot
program
  .command('screenshot')
  .description('Take screenshot of the current tab (optionally a specific element)')
  .addOption(profileOption)
  .argument('<output>', 'Output file path')
  .option('-s, --selector <selector>', 'Capture only this element (CSS selector)')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action((output: string, options: Record<string, any>) => {
    screenshot({ ...options, output, profile: options.profile || process.env.DV_PROFILE! });
  });

// Console
program
  .command('console')
  .description('List console messages from the current tab')
  .addOption(profileOption)
  .option('-t, --type <type>', 'Filter by message type (log, warn, error, info, debug)')
  .option('-f, --filter <pattern>', 'Filter messages by pattern')
  .option('--json', 'Output as JSON')
  .option('--yaml', 'Output as YAML')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action(consoleCommand);

// Reload
program
  .command('reload')
  .description('Reload the current tab')
  .addOption(profileOption)
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action(async (options: Record<string, any>) => {
    const { CDPClient } = await import('./cdp.js');
    const { getPortFromProfile } = await import('./utils.js');
    const client = new CDPClient(getPortFromProfile(options.profile));
    try {
      await client.connect(options.tab ?? options.tabId);
      await client.enablePage();
      await client.reloadAndWait(2000);
      console.log(chalk.green('Tab reloaded'));
    } catch (error) {
      console.error(chalk.red(`Error: ${error instanceof Error ? error.message : error}`));
      process.exit(1);
    } finally {
      await client.close();
    }
  });

// Front
program
  .command('front')
  .description('Bring a tab to the foreground and report whether it is visible and focused')
  .addOption(profileOption)
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action(async (options: Record<string, any>) => {
    const { CDPClient } = await import('./cdp.js');
    const { getPortFromProfile } = await import('./utils.js');
    const client = new CDPClient(getPortFromProfile(options.profile));
    try {
      await client.connect(options.tab ?? options.tabId);
      await client.send('Page.bringToFront');
      await new Promise((resolve) => setTimeout(resolve, 400));
      const r = await client.send('Runtime.evaluate', {
        expression: "JSON.stringify({visible:document.visibilityState==='visible',focused:document.hasFocus()})",
        returnByValue: true,
      });
      console.log(r.result?.value ?? '{}');
    } catch (error) {
      console.error(chalk.red(`Error: ${error instanceof Error ? error.message : error}`));
      process.exit(1);
    } finally {
      await client.close();
    }
  });

// Click
program
  .command('click')
  .description('Click element by selector')
  .addOption(profileOption)
  .argument('<selector>', 'CSS selector')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action((selector: string, options: Record<string, any>) => {
    click({ ...options, selector, profile: options.profile || process.env.DV_PROFILE! });
  });

// Fill
program
  .command('fill')
  .description('Fill input with value (clears existing value)')
  .addOption(profileOption)
  .argument('<selector>', 'CSS selector')
  .argument('<value>', 'Value to fill')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action((selector: string, value: string, options: Record<string, any>) => {
    fill({ ...options, selector, value, profile: options.profile || process.env.DV_PROFILE! });
  });

// Type
program
  .command('type')
  .description('Type text into element (appends to existing)')
  .addOption(profileOption)
  .argument('<selector>', 'CSS selector')
  .argument('<text>', 'Text to type')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action((selector: string, text: string, options: Record<string, any>) => {
    type({ ...options, selector, text, profile: options.profile || process.env.DV_PROFILE! });
  });

// Key
program
  .command('key')
  .description('Press a key')
  .addOption(profileOption)
  .requiredOption('-k, --key <key>', 'Key to press (e.g., Enter, Escape, Tab)')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action(key);

// Tabs
program
  .command('tabs')
  .description('List all open tabs')
  .addOption(profileOption)
  .option('--json', 'Output as JSON')
  .option('--yaml', 'Output as YAML')
  .action(tabs);

// Windows
program
  .command('windows')
  .description('List all OS windows with their tabs (use tab IDs with --tab)')
  .addOption(profileOption)
  .option('--json', 'Output as JSON')
  .option('--yaml', 'Output as YAML')
  .action(windows);

// Select
program
  .command('select')
  .description('Select a tab by ID or index')
  .addOption(profileOption)
  .option('--tab <id>', 'Tab ID')
  .option('--tab-id <id>', 'Deprecated: use --tab instead')
  .option('-i, --index <index>', 'Tab index (1-based)', parseInt)
  .action(select);

// New tab
program
  .command('new')
  .description('Open a new tab with URL')
  .addOption(profileOption)
  .argument('<url>', 'URL to open')
  .option('--window', 'Open the tab in its own OS window (detached, for parallel work)')
  .option('--json', 'Output as JSON')
  .option('--yaml', 'Output as YAML')
  .action((url: string, options: Record<string, any>) => {
    newPage({ ...options, url, profile: options.profile || process.env.DV_PROFILE! });
  });

// Close tab
program
  .command('close')
  .description('Close a tab')
  .addOption(profileOption)
  .argument('<tab>', 'Tab ID to close')
  .action((tabId: string, options: Record<string, any>) => {
    close({ ...options, tab: tabId, profile: options.profile || process.env.DV_PROFILE! });
  });

// Resize
program
  .command('resize')
  .description('Resize viewport (use 0 0 to clear the override)')
  .addOption(profileOption)
  .argument('<width>', 'Viewport width, or 0 to clear the override', parseDimension)
  .argument('<height>', 'Viewport height, or 0 to clear the override', parseDimension)
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action((width: number, height: number, options: Record<string, any>) => {
    resize({ ...options, width, height, profile: options.profile || process.env.DV_PROFILE! });
  });

// Reset emulation state
program
  .command('reset')
  .description('Clear emulation overrides (viewport, user agent, timezone, geolocation, network)')
  .addOption(profileOption)
  .option('--viewport', 'Clear only the device metrics (viewport) override')
  .option('--user-agent', 'Clear only the user agent override')
  .option('--timezone', 'Clear only the timezone override')
  .option('--geolocation', 'Clear only the geolocation override')
  .option('--network', 'Clear only the network throttling')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .option('--all-tabs', 'Clear on every open content tab')
  .option('--json', 'Output as JSON')
  .option('--yaml', 'Output as YAML')
  .action(reset);

// Monitor
program
  .command('monitor')
  .description('Monitor console messages in real-time')
  .addOption(profileOption)
  .requiredOption('-t, --types <types>', 'Comma-separated message types (error,warn,log)')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action(monitor);

// Profiles
const profilesCmd = program
  .command('profiles')
  .description('List available profiles')
  .option('--json', 'Output as JSON')
  .option('--yaml', 'Output as YAML')
  .action((options: Record<string, any>) => {
    const profileList = listProfiles();
    if (printStructured(profileList, options)) return;
    console.log(chalk.blue('Available profiles:\n'));
    profileList.forEach(p => {
      console.log(chalk.bold(`  ${p.name}`));
      console.log(chalk.gray(`    Port: ${p.port}`));
      console.log();
    });
  });

if (process.env.DV_BIN_NAME) {
  (profilesCmd as unknown as { _hidden: boolean })._hidden = true;
}

// Query command — shadow DOM piercing via >>>
program
  .command('query')
  .description('Query element content (supports shadow DOM piercing with >>>)')
  .addOption(profileOption)
  .argument('<selector>', 'CSS selector (use >>> to pierce shadow roots, e.g. "my-comp >>> .btn")')
  .option('--html', 'Get outerHTML (default)')
  .option('--text', 'Get textContent')
  .option('--attr <name>', 'Get attribute value')
  .option('--count', 'Count matching elements')
  .option('--exists', 'Check if element exists')
  .option('--style', 'Get computed CSS styles as an object')
  .option('--computed-style', 'Alias for --style (deprecated)')
  .option('--props <list>', 'Comma-separated CSS properties to include (with --style)')
  .option('--json', 'Output as JSON')
  .option('--yaml', 'Output as YAML')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action((selector: string, options: Record<string, any>) => {
    query({ ...options, selector, profile: options.profile || process.env.DV_PROFILE! });
  });

// Network commands
program
  .command('network')
  .description('List persistent network history (non-destructive)')
  .addOption(profileOption)
  .option('-f, --filter <pattern>', 'Filter by URL pattern')
  .option('--clear', 'Clear this tab’s shared history and saved bodies (current tab unless --tab is supplied)')
  .option('--json', 'Output as JSON')
  .option('--yaml', 'Output as YAML')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action(network);

program
  .command('intercept')
  .description('Intercept network requests')
  .addOption(profileOption)
  .requiredOption('-u, --url <url>', 'URL pattern to intercept')
  .requiredOption('-a, --action <action>', 'Action: block or mock')
  .option('-r, --response <response>', 'Mock response body')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action(intercept);

program
  .command('request')
  .description('Get request details')
  .addOption(profileOption)
  .requiredOption('-i, --id <id>', 'Request ID')
  .option('--body', 'Include response body')
  .option('--json', 'Output as JSON')
  .option('--yaml', 'Output as YAML')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action(request);

program
  .command('capture')
  .description('Run one action and return the correlated network response (single CDP session)')
  .addOption(profileOption)
  .requiredOption('-m, --match <regex>', 'Regex the request URL must match')
  .option('--fill <selector>', 'CSS selector to fill before capturing')
  .option('--text <text>', 'Text to fill into --fill')
  .option('--key <key>', 'Key to press after filling (e.g. Enter)')
  .option('--script <js>', 'Page expression to run as the action; must evaluate to true (e.g. click one verified card)')
  .option('--timeout <ms>', 'Max wait for the response', '20000')
  .option('--out <file>', 'Write full JSON (with body) to a new file; never overwrites')
  .option('--json', 'Output as JSON (default)')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action(capture);

program
  .command('clear-cache')
  .description('Clear browser cache')
  .addOption(profileOption)
  .action(clearCache);

// DOM commands
program
  .command('inspect')
  .description('Inspect element details')
  .addOption(profileOption)
  .requiredOption('-s, --selector <selector>', 'CSS selector')
  .option('--json', 'Output as JSON')
  .option('--yaml', 'Output as YAML')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action(inspect);

program
  .command('query-all')
  .description('Query all matching elements (supports >>> shadow piercing with --text/--html/--attr/--style)')
  .addOption(profileOption)
  .argument('[selector]', 'CSS selector (use >>> to pierce shadow roots)')
  .option('-s, --selector <selector>', 'CSS selector (alternative to positional argument)')
  .option('--text', 'Get textContent of each match')
  .option('--html', 'Get outerHTML of each match')
  .option('--attr <name>', 'Get attribute value of each match')
  .option('--style', 'Get computed CSS styles of each match')
  .option('--props <list>', 'Comma-separated CSS properties to include (with --style)')
  .option('--json', 'Output as JSON')
  .option('--yaml', 'Output as YAML')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action((selector: string | undefined, options: Record<string, any>) => {
    const sel = options.selector || selector;
    if (!sel) {
      console.error('Error: selector is required. Provide as positional argument or via --selector/-s.');
      process.exit(1);
    }
    queryAll({ ...options, selector: sel, profile: options.profile || process.env.DV_PROFILE! });
  });

program
  .command('get-text')
  .description('Get element text content')
  .addOption(profileOption)
  .requiredOption('-s, --selector <selector>', 'CSS selector (supports >>> shadow piercing)')
  .option('--json', 'Output as JSON')
  .option('--yaml', 'Output as YAML')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action(getText);

program
  .command('get-html')
  .description('Get element HTML')
  .addOption(profileOption)
  .requiredOption('-s, --selector <selector>', 'CSS selector (supports >>> shadow piercing)')
  .option('--json', 'Output as JSON')
  .option('--yaml', 'Output as YAML')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action(getHtml);

program
  .command('set-text')
  .description('Set element text content')
  .addOption(profileOption)
  .requiredOption('-s, --selector <selector>', 'CSS selector')
  .requiredOption('-v, --value <value>', 'Text value')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action(setText);

program
  .command('set-html')
  .description('Set element HTML')
  .addOption(profileOption)
  .requiredOption('-s, --selector <selector>', 'CSS selector')
  .requiredOption('-v, --value <value>', 'HTML value')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action(setHtml);

program
  .command('set-attribute')
  .description('Set element attribute')
  .addOption(profileOption)
  .requiredOption('-s, --selector <selector>', 'CSS selector')
  .requiredOption('-a, --attr <attr>', 'Attribute name')
  .requiredOption('-v, --value <value>', 'Attribute value')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action(setAttribute);

// Emulation commands
program
  .command('emulate')
  .description('Emulate device')
  .addOption(profileOption)
  .requiredOption('-d, --device <device>', 'Device name (e.g., iphone-13, pixel-5, ipad-pro)')
  .option('--navigate <url>', 'Load this URL in the same session, so the site sees the device user agent')
  .option('--reload', 'Reload the current page in the same session, for the same reason')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action(emulate);

program
  .command('location')
  .description('Set geolocation')
  .addOption(profileOption)
  .argument('<lat>', 'Latitude', parseFloat)
  .argument('<lng>', 'Longitude', parseFloat)
  .option('--accuracy <accuracy>', 'Accuracy in meters', parseFloat)
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action((lat: number, lng: number, options: Record<string, any>) => {
    location({ ...options, lat, lng, profile: options.profile || process.env.DV_PROFILE! });
  });

program
  .command('user-agent')
  .description('Set user agent')
  .addOption(profileOption)
  .requiredOption('--ua <ua>', 'User agent string')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action(userAgent);

program
  .command('timezone')
  .description('Set timezone')
  .addOption(profileOption)
  .requiredOption('--tz <tz>', 'Timezone ID (e.g., America/New_York)')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action(timezone);

// DevTools Rendering / Sensors / Network-conditions emulation, held across commands
program
  .command('mock')
  .alias('devtools')
  .description('Emulate DevTools Rendering, Sensors, device and network settings; stays active until --clear')
  .addOption(profileOption)
  .option('--list', 'List active mocks on this profile')
  .option('--clear', 'End the mock on --tab (or every tab with --all-tabs) and undo its overrides')
  .option('--foreground', 'Hold the mock in this process until Ctrl+C instead of a background process')
  .option('--all-tabs', 'With --clear: every tab that has a mock')
  .addHelpText('after', `
Examples:
  Set print rendering:    dv1 mock --tab <id> --media print
  Back to screen media:   dv1 mock --tab <id> --media screen
  Unset (clear mocks):    dv1 mock --tab <id> --clear
  Show active mocks:      dv1 mock --list
`)
  // Rendering: emulated CSS media
  .option('--media <type>', 'Emulated CSS media type: print | screen')
  .option('--color-scheme <v>', 'prefers-color-scheme: light | dark | no-preference')
  .option('--reduced-motion <v>', 'prefers-reduced-motion: reduce | no-preference')
  .option('--reduced-data <v>', 'prefers-reduced-data: reduce | no-preference')
  .option('--reduced-transparency <v>', 'prefers-reduced-transparency: reduce | no-preference')
  .option('--forced-colors <v>', 'forced-colors: active | none')
  .option('--contrast <v>', 'prefers-contrast: more | less | custom | no-preference')
  .option('--color-gamut <v>', 'color-gamut: srgb | p3 | rec2020')
  .option('--vision-deficiency <v>', 'blurredVision | reducedContrast | achromatopsia | deuteranopia | protanopia | tritanopia | none')
  .option('--auto-dark-mode', 'Enable auto dark mode')
  .option('--focus', 'Emulate a focused page')
  // Device
  .option('--viewport <WxH[@dpr]>', 'Device metrics, e.g. 390x844@3')
  .option('--mobile', 'With --viewport: emulate a mobile device')
  .option('--screen-orientation <v>', 'portrait | landscape (default: from viewport shape)')
  .option('--touch', 'Emulate touch input')
  .option('--hide-scrollbars', 'Hide scrollbars')
  .option('--disable-js', 'Disable JavaScript')
  .option('--locale <locale>', 'Locale override, e.g. fr-FR')
  .option('--timezone <id>', 'Timezone ID, e.g. Asia/Tokyo')
  .option('--user-agent <ua>', 'User agent string')
  .option('--cpu <rate>', 'CPU slowdown factor (4 = 4x slower)')
  .option('--cores <n>', 'navigator.hardwareConcurrency')
  // Network
  .option('--network <preset>', 'offline | slow-3g | fast-3g | none')
  .option('--disable-cache', 'Disable the HTTP cache')
  .option('--block-url <pattern>', 'Block URLs matching the pattern (repeatable)', (v: string, all: string[] = []) => [...all, v])
  // Location + sensors
  .option('--geo <lat,lng[,acc]>', 'Geolocation, or "unavailable" for a position error')
  .option('--orientation <a,b,g>', 'Device orientation alpha,beta,gamma (degrees)')
  .option('--accelerometer <x,y,z>', 'Accelerometer (m/s^2)')
  .option('--gyroscope <x,y,z>', 'Gyroscope (rad/s)')
  .option('--magnetometer <x,y,z>', 'Magnetometer (µT)')
  .option('--gravity <x,y,z>', 'Gravity sensor (m/s^2)')
  .option('--linear-acceleration <x,y,z>', 'Linear acceleration sensor (m/s^2)')
  .option('--ambient-light <lux>', 'Ambient light sensor (lux)')
  .option('--absolute-orientation <x,y,z,w>', 'Absolute orientation sensor (quaternion)')
  .option('--relative-orientation <x,y,z,w>', 'Relative orientation sensor (quaternion)')
  .option('--idle <state>', 'Idle detector: active-unlocked | active-locked | idle-unlocked | idle-locked')
  .option('--pressure <source:state>', 'Compute pressure, e.g. cpu:critical')
  // Overlays
  .option('--fps', 'Show the FPS meter')
  .option('--paint-flashing', 'Flash repainted areas')
  .option('--layout-shift-regions', 'Highlight layout shift regions')
  .option('--scroll-bottleneck', 'Highlight scroll performance issues')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .option('--json', 'Output as JSON')
  .option('--yaml', 'Output as YAML')
  .action(mock);

program.command('__mock-holder', { hidden: true })
  .addOption(profileOption)
  .requiredOption('--tab <id>', 'Tab to hold the mock on')
  .action(mockHolderEntry);

program
  .command('throttle')
  .description('Throttle network')
  .addOption(profileOption)
  .option('--offline', 'Go offline')
  .option('--slow-3g', 'Slow 3G')
  .option('--fast-3g', 'Fast 3G')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action(throttle);

// Storage commands
program
  .command('cookies')
  .description('List cookies')
  .addOption(profileOption)
  .option('--domain <domain>', 'Filter by domain')
  .option('--json', 'Output as JSON')
  .option('--yaml', 'Output as YAML')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action(cookies);

program
  .command('cookies-clear')
  .description('Clear cookies')
  .addOption(profileOption)
  .option('--domain <domain>', 'Clear cookies for domain')
  .action(cookiesClear);

program
  .command('storage-clear')
  .description('Clear storage')
  .addOption(profileOption)
  .requiredOption('-t, --type <type>', 'Storage type: local, session, or all')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action(storageClear);

program
  .command('local-storage')
  .description('List localStorage items')
  .addOption(profileOption)
  .option('-k, --key <key>', 'Filter by key')
  .option('--json', 'Output as JSON')
  .option('--yaml', 'Output as YAML')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action(localStorage);

program
  .command('session-storage')
  .description('List sessionStorage items')
  .addOption(profileOption)
  .option('-k, --key <key>', 'Filter by key')
  .option('--json', 'Output as JSON')
  .option('--yaml', 'Output as YAML')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action(sessionStorage);

// Read command
program
  .command('read')
  .description('Read page content (HTML, text, accessibility tree, or HTTP fetch)')
  .addOption(profileOption)
  .argument('[selector]', 'Optional CSS selector (supports >>>) to scope --html / --text output')
  .option('--url <url>', 'Fetch URL via HTTP instead of reading from the page')
  .option('--snapshot', 'Output accessibility snapshot tree')
  .option('--text', 'Output page body text content')
  .option('--html', 'Output HTML (whole document, or the element when a selector is given)')
  .option('--dom', 'Alias for --html')
  .option('--json', 'Output as JSON')
  .option('--yaml', 'Output as YAML')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action((selector: string | undefined, options: Record<string, any>) => {
    read({ ...options, selector, profile: options.profile || process.env.DV_PROFILE! });
  });

// Wait command
program
  .command('wait')
  .description('Wait for a condition on the page')
  .addOption(profileOption)
  .option('--load', 'Wait for page load event')
  .option('--domcontentloaded', 'Wait for DOMContentLoaded')
  .option('--networkidle', 'Wait for ~500ms of no network activity')
  .option('-s, --selector <selector>', 'CSS selector or @e ref to wait for')
  .option('--text <text>', 'Text to wait for (case-insensitive)')
  .option('--ms <ms>', 'Simple sleep in ms', parseInt)
  .option('-t, --timeout <ms>', 'Max wait time in ms (default: 30000)', parseInt)
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action(wait);

// Batch command
program
  .command('batch')
  .description('Run multiple dv commands sequentially')
  .addOption(profileOption)
  .option('--bail', 'Stop on first non-zero exit code')
  .option('--delay <ms>', 'Delay between commands in ms', parseInt)
  .argument('<commands...>', 'Commands to run (e.g. "navigate https://example.com" "snapshot")')
  .action((commands: string[], options: Record<string, any>) => {
    batch({ ...options, commands, profile: options.profile || process.env.DV_PROFILE! });
  });

// Find command
program
  .command('find')
  .description('Find element by semantic locator and optionally act on it')
  .addOption(profileOption)
  .requiredOption('-m, --mode <mode>', 'Locator mode: text, role, label, placeholder, testid')
  .requiredOption('-v, --value <value>', 'Value to match')
  .option('-a, --action <action>', 'Action: click, fill, type, inspect, text, html')
  .option('--action-value <value>', 'Value for fill/type action')
  .option('--json', 'Output as JSON')
  .option('--yaml', 'Output as YAML')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action(find);

// Diff command
program
  .command('diff')
  .description('Compare two snapshots or current page with a saved snapshot')
  .addOption(profileOption)
  .option('--files <files...>', 'Two snapshot JSON files to compare')
  .option('--compare <file>', 'Compare current page with a saved snapshot file')
  .option('--output <file>', 'Save diff result to file')
  .option('--json', 'Output as JSON')
  .option('--yaml', 'Output as YAML')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action((options: Record<string, any>) => {
    diff({ ...options, profile: options.profile || process.env.DV_PROFILE! });
  });

// A11y command
program
  .command('a11y')
  .description('Run accessibility audit on the current page')
  .addOption(profileOption)
  .option('--json', 'Output as JSON')
  .option('--yaml', 'Output as YAML')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action(a11y);

// Hover command
program
  .command('hover')
  .description('Hover over an element by CSS selector')
  .addOption(profileOption)
  .argument('<selector>', 'CSS selector')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action((selector: string, options: Record<string, any>) => {
    hover({ ...options, selector, profile: options.profile || process.env.DV_PROFILE! });
  });

// Focus command
program
  .command('focus')
  .description('Focus an element by CSS selector')
  .addOption(profileOption)
  .argument('<selector>', 'CSS selector')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action((selector: string, options: Record<string, any>) => {
    focus({ ...options, selector, profile: options.profile || process.env.DV_PROFILE! });
  });

// Perf command
program
  .command('perf')
  .description('Show performance metrics')
  .addOption(profileOption)
  .option('--json', 'Output as JSON')
  .option('--yaml', 'Output as YAML')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action((options: Record<string, any>) => {
    perf({ ...options, profile: options.profile || process.env.DV_PROFILE! });
  });

// Scroll command
program
  .command('scroll')
  .description('Scroll the page or an element')
  .addOption(profileOption)
  .option('-s, --selector <selector>', 'Element to scroll (omit to scroll window)')
  .option('-x, --delta-x <px>', 'Horizontal scroll offset', parseInt)
  .option('-y, --delta-y <px>', 'Vertical scroll offset', parseInt)
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action((options: Record<string, any>) => {
    scroll({ ...options, profile: options.profile || process.env.DV_PROFILE! });
  });

// History command
program
  .command('history')
  .description('Navigate back/forward in browser history')
  .addOption(profileOption)
  .option('--back', 'Go back one entry')
  .option('--forward', 'Go forward one entry')
  .option('--list', 'List navigation history')
  .option('--go <entry>', 'Go to a specific history entry index', parseInt)
  .option('--json', 'Output as JSON')
  .option('--yaml', 'Output as YAML')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action((options: Record<string, any>) => {
    history({ ...options, profile: options.profile || process.env.DV_PROFILE! });
  });

// Upload command
program
  .command('upload')
  .description('Upload file(s) to an <input type=file> element')
  .addOption(profileOption)
  .requiredOption('-s, --selector <selector>', 'CSS selector for file input element')
  .requiredOption('-f, --files <files...>', 'File paths to upload')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action((options: Record<string, any>) => {
    upload({ selector: options.selector, files: options.files, profile: options.profile || process.env.DV_PROFILE! });
  });

// HAR export command
program
  .command('har')
  .description('Export network activity as HAR file')
  .addOption(profileOption)
  .argument('<output>', 'Output HAR file path')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action((output: string, options: Record<string, any>) => {
    har({ ...options, output, profile: options.profile || process.env.DV_PROFILE! });
  });

// Dialog command
program
  .command('dialog')
  .description('Handle JavaScript dialogs (alert, confirm, prompt)')
  .addOption(profileOption)
  .option('--accept', 'Accept dialog (default)')
  .option('--dismiss', 'Dismiss dialog')
  .option('--text <text>', 'Text for prompt dialogs')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action((options: Record<string, any>) => {
    dialog({ ...options, profile: options.profile || process.env.DV_PROFILE! });
  });

// Frame command
program
  .command('frame')
  .description('Switch to a specific frame or iframe context')
  .addOption(profileOption)
  .option('-s, --selector <selector>', 'CSS selector for iframe element')
  .option('--parent', 'Switch to parent frame')
  .option('--top', 'Switch to top-level frame')
  .option('--list', 'List all frames')
  .option('--index <index>', 'Switch to frame by child index', parseInt)
  .option('--json', 'Output as JSON')
  .option('--yaml', 'Output as YAML')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action((options: Record<string, any>) => {
    frame({ ...options, profile: options.profile || process.env.DV_PROFILE! });
  });

// Watch command (DOM MutationObserver)
program
  .command('watch')
  .description('Watch DOM mutations in real-time')
  .addOption(profileOption)
  .option('--install', 'Install MutationObserver on the page')
  .option('--read', 'Read accumulated mutations')
  .option('--continuous', 'Install and continuously poll for mutations')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action((options: Record<string, any>) => {
    watch({ ...options, profile: options.profile || process.env.DV_PROFILE! });
  });

// Drag command
program
  .command('drag')
  .description('Drag and drop an element')
  .addOption(profileOption)
  .requiredOption('-s, --source <selector>', 'Source element selector')
  .requiredOption('-t, --target <target>', 'Target selector or x,y (e.g. "x=100,y=200")')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action((options: Record<string, any>) => {
    drag({ source: options.source, target: options.target, profile: options.profile || process.env.DV_PROFILE! });
  });

// Highlight command
program
  .command('highlight')
  .description('Highlight an element in the browser')
  .addOption(profileOption)
  .option('-s, --selector <selector>', 'CSS selector')
  .option('--hide', 'Hide the highlight')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action((options: Record<string, any>) => {
    highlight({ ...options, profile: options.profile || process.env.DV_PROFILE! });
  });

// Agent-browser parity commands
program
  .command('dblclick')
  .description('Double-click an element')
  .addOption(profileOption)
  .argument('<selector>', 'CSS selector (use >>> to pierce shadow roots)')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action((selector: string, options: Record<string, any>) => {
    dblclick({ ...options, selector, profile: options.profile || process.env.DV_PROFILE! });
  });

program
  .command('check')
  .description('Check a checkbox or radio button')
  .addOption(profileOption)
  .argument('<selector>', 'CSS selector (use >>> to pierce shadow roots)')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action((selector: string, options: Record<string, any>) => {
    check({ ...options, selector, profile: options.profile || process.env.DV_PROFILE! });
  });

program
  .command('uncheck')
  .description('Uncheck a checkbox or radio button')
  .addOption(profileOption)
  .argument('<selector>', 'CSS selector (use >>> to pierce shadow roots)')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action((selector: string, options: Record<string, any>) => {
    uncheck({ ...options, selector, profile: options.profile || process.env.DV_PROFILE! });
  });

program
  .command('scroll-into-view')
  .description('Scroll an element into view')
  .addOption(profileOption)
  .argument('<selector>', 'CSS selector (use >>> to pierce shadow roots)')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action((selector: string, options: Record<string, any>) => {
    scrollIntoView({ ...options, selector, profile: options.profile || process.env.DV_PROFILE! });
  });

program
  .command('clipboard')
  .description('Read, write, copy, or paste clipboard content')
  .addOption(profileOption)
  .argument('<action>', 'Action: read, write, copy, paste')
  .argument('[text]', 'Text to write (required for write action)')
  .option('--json', 'Output as JSON (read action only)')
  .option('--yaml', 'Output as YAML (read action only)')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action((action: string, text: string | undefined, options: Record<string, any>) => {
    clipboard({ ...options, action: action as 'read' | 'write' | 'copy' | 'paste', text, profile: options.profile || process.env.DV_PROFILE! });
  });

program
  .command('pdf')
  .description('Print page to PDF')
  .addOption(profileOption)
  .option('-o, --output <file>', 'Output file path', 'page.pdf')
  .option('--landscape', 'Landscape orientation')
  .option('--print-background', 'Print background graphics')
  .option('--paper-width <width>', 'Paper width in inches', parseFloat)
  .option('--paper-height <height>', 'Paper height in inches', parseFloat)
  .option('--margin-top <margin>', 'Top margin in inches', parseFloat)
  .option('--margin-bottom <margin>', 'Bottom margin in inches', parseFloat)
  .option('--margin-left <margin>', 'Left margin in inches', parseFloat)
  .option('--margin-right <margin>', 'Right margin in inches', parseFloat)
  .option('--page-ranges <ranges>', 'Page ranges to print, e.g. "1-5,8"')
  .option('--prefer-css-page-size', 'Prefer CSS-defined page size')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action((options: Record<string, any>) => {
    pdf({ ...options, profile: options.profile || process.env.DV_PROFILE! });
  });

program
  .command('is-visible')
  .description('Check if an element is visible')
  .addOption(profileOption)
  .argument('<selector>', 'CSS selector (use >>> to pierce shadow roots)')
  .option('--json', 'Output as JSON')
  .option('--yaml', 'Output as YAML')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action((selector: string, options: Record<string, any>) => {
    isVisible({ ...options, selector, profile: options.profile || process.env.DV_PROFILE! });
  });

program
  .command('is-enabled')
  .description('Check if an element is enabled')
  .addOption(profileOption)
  .argument('<selector>', 'CSS selector (use >>> to pierce shadow roots)')
  .option('--json', 'Output as JSON')
  .option('--yaml', 'Output as YAML')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action((selector: string, options: Record<string, any>) => {
    isEnabled({ ...options, selector, profile: options.profile || process.env.DV_PROFILE! });
  });

program
  .command('is-checked')
  .description('Check if a checkbox or radio button is checked')
  .addOption(profileOption)
  .argument('<selector>', 'CSS selector (use >>> to pierce shadow roots)')
  .option('--json', 'Output as JSON')
  .option('--yaml', 'Output as YAML')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action((selector: string, options: Record<string, any>) => {
    isChecked({ ...options, selector, profile: options.profile || process.env.DV_PROFILE! });
  });

program
  .command('value')
  .alias('get-value')
  .description('Get the value of an input element')
  .addOption(profileOption)
  .argument('<selector>', 'CSS selector (use >>> to pierce shadow roots)')
  .option('--json', 'Output as JSON')
  .option('--yaml', 'Output as YAML')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action((selector: string, options: Record<string, any>) => {
    getValue({ ...options, selector, profile: options.profile || process.env.DV_PROFILE! });
  });

program
  .command('attr')
  .alias('get-attr')
  .description('Get an attribute value from an element')
  .addOption(profileOption)
  .argument('<selector>', 'CSS selector (use >>> to pierce shadow roots)')
  .argument('<attr>', 'Attribute name')
  .option('--json', 'Output as JSON')
  .option('--yaml', 'Output as YAML')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action((selector: string, attr: string, options: Record<string, any>) => {
    getAttr({ ...options, selector, attr, profile: options.profile || process.env.DV_PROFILE! });
  });

program
  .command('box')
  .alias('get-box')
  .description('Get the box model of an element')
  .addOption(profileOption)
  .argument('<selector>', 'CSS selector (use >>> to pierce shadow roots)')
  .option('--json', 'Output as JSON')
  .option('--yaml', 'Output as YAML')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action((selector: string, options: Record<string, any>) => {
    getBox({ ...options, selector, profile: options.profile || process.env.DV_PROFILE! });
  });

program
  .command('style')
  .alias('get-styles')
  .description('Get computed CSS styles of an element')
  .addOption(profileOption)
  .argument('<selector>', 'CSS selector (use >>> to pierce shadow roots)')
  .option('--props <list>', 'Comma-separated CSS property names to filter')
  .option('--json', 'Output as JSON')
  .option('--yaml', 'Output as YAML')
  .addOption(tabOption)
  .addOption(legacyTabOption)
  .action((selector: string, options: Record<string, any>) => {
    getStyles({ ...options, selector, profile: options.profile || process.env.DV_PROFILE! });
  });

program.hook('preAction', async (_program, command) => {
  const name = command.name();
  // Historical reads resolve their own scope. Status/tabs and internal worker never hand off.
  if (['network', 'request', 'har', 'select', '__mock-holder'].includes(name)) return;
  if (!command.options.some(option => option.long === '--tab')) return;
  const options = command.opts();
  if (options.allTabs) return;
  if (name === 'navigate') await ensureChromeRunning(options.profile);
  await prepareTabCommand(name, options as { profile: string; tab?: string; tabId?: string });
});

program.hook('preAction', () => {
  // Keep the bundled dv skill synced to the user's agent skill folders
  // (pnpm blocks install scripts, so install-time prepare may never run).
  ensureSkill();
});

program.parseAsync().catch(error => {
  console.error(chalk.red(`Error: ${error instanceof Error ? error.message : error}`));
  process.exitCode = 1;
});