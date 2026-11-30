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
 */
export declare function runMockHolder(profile: string, tab: string, settings: MockSettings, announce?: boolean): Promise<void>;
export declare function mock(options: MockOptions): Promise<void>;
/** Entry for the hidden `__mock-holder` command. */
export declare function mockHolderEntry(options: {
    profile: string;
    tab: string;
}): Promise<void>;
//# sourceMappingURL=mock.d.ts.map