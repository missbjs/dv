import { CDPClient } from './cdp.js';

/**
 * Drives the real DevTools window the way a person does: F12 (Target.openDevTools),
 * Rendering tab, "Emulate CSS media type" dropdown. The DevTools frontend then issues
 * Emulation.setEmulatedMedia itself, on its own session - dv never patches CSS and
 * never evaluates anything in the inspected page to change the media type.
 *
 * The frontend is a page target of its own (devtools://), so dv's normal CDP plumbing
 * can see and operate its DOM. Everything below runs in the frontend, never the tab
 * being inspected.
 */

export type MediaType = 'print' | 'screen' | '';

const MEDIA_SELECT_LABEL = 'Emulate CSS media type';

/** Shadow-piercing walk, shared by every script run inside the frontend. */
const DEEP = `
const deep = (pred, root = document, out = []) => {
  for (const el of root.querySelectorAll('*')) {
    if (pred(el)) out.push(el);
    if (el.shadowRoot) deep(pred, el.shadowRoot, out);
  }
  return out;
};
`;

const findSelectScript = `(() => { ${DEEP}
  const [s] = deep((e) => e.tagName === 'SELECT' && e.getAttribute('aria-label') === ${JSON.stringify(MEDIA_SELECT_LABEL)});
  return s ? { value: s.value, options: [...s.options].map((o) => o.value) } : null;
})()`;

/** Pick an option the way the dropdown does: set it, then fire the change the UI would fire. */
const pickScript = (value: string) => `(() => { ${DEEP}
  const [s] = deep((e) => e.tagName === 'SELECT' && e.getAttribute('aria-label') === ${JSON.stringify(MEDIA_SELECT_LABEL)});
  if (!s) return null;
  s.value = ${JSON.stringify(value)};
  s.dispatchEvent(new Event('input', { bubbles: true }));
  s.dispatchEvent(new Event('change', { bubbles: true }));
  return s.value;
})()`;

/** Centre of the first visible element whose aria-label / own text matches, for a real click. */
const centreScript = (match: { aria?: string; text?: string }) => `(() => { ${DEEP}
  const want = ${JSON.stringify(match)};
  const els = deep((e) => {
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    if (want.aria) return e.getAttribute('aria-label') === want.aria;
    const t = (e.getAttribute('aria-label') || e.textContent || '').trim();
    return (e.getAttribute('role') === 'menuitem' || e.tagName === 'DEVTOOLS-MENU-ITEM' || e.classList.contains('soft-context-menu-item')) && t.startsWith(want.text);
  });
  const el = els.find((e) => e.getAttribute('role') === 'menuitem') || els[0];
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
})()`;

async function evalIn<T>(client: CDPClient, expression: string): Promise<T> {
  const r = await client.send('Runtime.evaluate', { expression, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value as T;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function click(client: CDPClient, match: { aria?: string; text?: string }): Promise<boolean> {
  const at = await evalIn<{ x: number; y: number } | null>(client, centreScript(match));
  if (!at) return false;
  const base = { x: at.x, y: at.y, button: 'left', clickCount: 1 };
  await client.send('Input.dispatchMouseEvent', { ...base, type: 'mouseMoved' });
  await client.send('Input.dispatchMouseEvent', { ...base, type: 'mousePressed' });
  await client.send('Input.dispatchMouseEvent', { ...base, type: 'mouseReleased' });
  return true;
}

async function waitFor<T>(fn: () => Promise<T | null | false>, ms: number): Promise<T | null> {
  const deadline = Date.now() + ms;
  do {
    const v = await fn();
    if (v) return v;
    await sleep(100);
  } while (Date.now() < deadline);
  return null;
}

/** Make the Rendering tab's media dropdown exist: ⋮ → More tools → Rendering, like a person would. */
async function showRenderingTab(client: CDPClient): Promise<void> {
  if (await evalIn(client, findSelectScript)) return;
  // The frontend page is connectable before its UI has rendered.
  const menu = await waitFor(async () => (await click(client, { aria: 'Customize and control DevTools' })) || null, 15000);
  if (!menu) throw new Error('DevTools main menu not found');
  const more = await waitFor(async () => (await click(client, { text: 'More tools' })) || null, 3000);
  if (!more) throw new Error('DevTools "More tools" menu item not found');
  const rendering = await waitFor(async () => (await click(client, { text: 'Rendering' })) || null, 3000);
  if (!rendering) throw new Error('DevTools "Rendering" menu item not found');
  if (!(await waitFor(() => evalIn(client, findSelectScript), 5000))) {
    throw new Error(`Rendering tab opened but "${MEDIA_SELECT_LABEL}" dropdown did not appear`);
  }
}

/**
 * Choose print / screen / no emulation in the Rendering tab of the DevTools window
 * `frontendTab`. Throws if the dropdown cannot be reached or does not take the value.
 */
export async function setMediaViaRenderingTab(port: number, frontendTab: string, media: MediaType): Promise<void> {
  const client = new CDPClient(port);
  // A just-opened DevTools window can take a moment to become connectable.
  let lastError: unknown;
  const connected = await waitFor(async () => {
    try { await client.connect(frontendTab); return true; } catch (e) { lastError = e; return false; }
  }, 8000);
  if (!connected) throw lastError instanceof Error ? lastError : new Error(`cannot connect to DevTools window ${frontendTab}`);
  try {
    await client.send('Runtime.enable');
    await showRenderingTab(client);
    const got = await evalIn<string | null>(client, pickScript(media));
    if (got !== media) throw new Error(`Rendering dropdown did not accept "${media || 'No emulation'}"`);
    await sleep(100); // let the frontend finish its Emulation.setEmulatedMedia round trip
  } finally {
    await client.close();
  }
}

/**
 * Open DevTools for `tab` (F12) and report the frontend target. `opened` is false when
 * a DevTools window for that tab already existed (the user's or an earlier mock's), so
 * `--clear` knows whether closing it is dv's to do.
 */
export async function openDevToolsFor(port: number, tab: string): Promise<{ frontend: string; opened: boolean }> {
  const client = new CDPClient(port);
  const before = new Set((await client.getTargets()).map((t) => t.id));
  const frontend = await client.openDevTools(tab);
  // DevTools opens as a foreground tab; hand focus back to the tab being worked on.
  await client.activateTab(tab).catch(() => {});
  return { frontend, opened: !before.has(frontend) };
}
