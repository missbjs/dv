/** Locate an installed CDP-capable browser. CHROME_PATH wins if it exists. */
export declare function findBrowser(): string | undefined;
/** Best-effort silent install of Chrome via the platform package manager. */
export declare function installChrome(): boolean;
/** Find a browser, installing Chrome if none is present. */
export declare function resolveBrowser(): string | undefined;
//# sourceMappingURL=browser-path.d.ts.map