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
/**
 * Choose print / screen / no emulation in the Rendering tab of the DevTools window
 * `frontendTab`. Throws if the dropdown cannot be reached or does not take the value.
 */
export declare function setMediaViaRenderingTab(port: number, frontendTab: string, media: MediaType): Promise<void>;
/**
 * Open DevTools for `tab` (F12) and report the frontend target. `opened` is false when
 * a DevTools window for that tab already existed (the user's or an earlier mock's), so
 * `--clear` knows whether closing it is dv's to do.
 */
export declare function openDevToolsFor(port: number, tab: string): Promise<{
    frontend: string;
    opened: boolean;
}>;
//# sourceMappingURL=devtools-rendering.d.ts.map