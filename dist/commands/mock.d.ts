import { TabOptions } from '../tab.js';
import { OutputOptions } from '../output.js';
import { MockSettings } from '../mock.js';
export interface MockOptions extends TabOptions, OutputOptions {
    profile: string;
    list?: boolean;
    clear?: boolean;
    allTabs?: boolean;
    foreground?: boolean;
    [flag: string]: unknown;
}
/** Turn parsed CLI flags into settings. Throws a one-line message on a bad value. */
export declare function optionsToSettings(o: Record<string, unknown>): MockSettings;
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
export declare function runMockHolder(profile: string, tab: string, settings: MockSettings, announce?: boolean, inheritedFrontend?: string): Promise<void>;
export declare function mock(options: MockOptions): Promise<void>;
/** Entry for the hidden `__mock-holder` command. */
export declare function mockHolderEntry(options: {
    profile: string;
    tab: string;
}): Promise<void>;
//# sourceMappingURL=mock.d.ts.map