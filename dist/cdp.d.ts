import { CDPTarget } from './types.js';
export declare class CDPClient {
    private options;
    private ws;
    private port;
    private transport;
    private consoleMessages;
    private networkRequests;
    private requestInterceptedCallback?;
    /** Subscribers for CDP events (keyed by method name, e.g. 'Page.loadEventFired'). */
    private eventListeners;
    /** Track whether the Page domain is already enabled to avoid duplicate Page.enable. */
    private pageEnabled;
    constructor(port: number, options?: {
        collectEvents?: boolean;
        timeout?: number;
        maxPayload?: number;
    });
    /** Subscribe to a CDP event (e.g. 'Page.loadEventFired'). Returns an unsubscribe fn. */
    on(method: string, listener: (params: any) => void): () => void;
    /** Remove a specific CDP event listener. */
    off(method: string, listener: (params: any) => void): void;
    getTargets(): Promise<CDPTarget[]>;
    /** Find the first non-DevTools tab from live targets */
    getCurrentTab(targets: CDPTarget[]): CDPTarget | null;
    get isConnected(): boolean;
    /** Resolve live focus, never assume /json ordering is the active tab. Probes are read-only. */
    resolveCurrentTab(targets?: CDPTarget[]): Promise<CDPTarget>;
    connect(tabId?: string): Promise<void>;
    private handleEvent;
    send(method: string, params?: any): Promise<any>;
    enableRuntime(): Promise<void>;
    enableConsole(): Promise<void>;
    enablePage(): Promise<void>;
    enableStorage(): Promise<void>;
    enableEmulation(): Promise<void>;
    navigate(url: string): Promise<any>;
    evaluate(expression: string): Promise<any>;
    /**
     * Evaluate an expression and return its value, throwing whatever the page threw.
     *
     * `evaluate()` hands back the raw CDP reply, and a thrown expression puts the failure in
     * `exceptionDetails` while leaving `result.value` undefined. Callers that read
     * `result.result?.value ?? false` therefore reported a confident `false`/`null` for an
     * expression that never ran — which is how a TypeError inside a `>>>` chain came out as
     * "not visible" rather than as an error.
     */
    private evalValue;
    getConsoleMessages(): Promise<{
        type: string;
        text: string;
        url?: string;
        line?: number;
        column?: number;
    }[]>;
    /** Atomically swap and return the console messages buffer, replacing with a fresh array */
    getAndClearConsoleMessages(): Promise<{
        type: string;
        text: string;
        url?: string;
        line?: number;
        column?: number;
    }[]>;
    clearConsoleMessages(): Promise<void>;
    takeSnapshot(): Promise<any>;
    takeScreenshot(): Promise<any>;
    /**
     * Resolve a selector to a frontend nodeId.
     *
     * Supports two forms:
     *  - Native CSS selectors → `DOM.querySelector` (single document root).
     *  - Shadow-piercing `>>>` selectors → evaluated to an element handle via
     *    `Runtime.evaluate`, then converted to a nodeId with `DOM.requestNode`.
     *
     * Throws `Element not found: <selector>` if nothing matches (including when a
     * `>>>` chain hits a missing host and the evaluation yields no element).
     */
    resolveNodeId(selector: string): Promise<number>;
    /**
     * Scroll a node into view and return a viewport point that really lands on it.
     * Measures AFTER scrolling (a pre-scroll box points at where the element used
     * to be), then hit-tests with elementFromPoint so an off-screen or covered
     * element fails loudly instead of "clicking" empty space and reporting success.
     */
    private clickPoint;
    private callOnNode;
    /** Returns a failure reason, or null when the point hits the node (or can't be checked). */
    private hitTest;
    click(selector: string): Promise<void>;
    fill(selector: string, value: string): Promise<void>;
    type(selector: string, text: string): Promise<void>;
    pressKey(key: string): Promise<void>;
    /**
     * Override the viewport size. A width or height of 0 means "no override" in
     * CDP's own convention, so `resize(0, 0)` clears the override instead of
     * installing a useless one that would still govern the tab.
     */
    resize(width: number, height: number): Promise<void>;
    /**
     * Navigate and wait for the load event. Same shape as reloadAndWait, and the
     * reason it exists is the same: a command that installs a session-scoped
     * override (user agent, device metrics) has to get the page loaded *before*
     * it disconnects, or the site never sees the override at all.
     */
    navigateAndWait(url: string, waitMs?: number): Promise<void>;
    reloadAndWait(waitMs?: number): Promise<void>;
    close(): Promise<void>;
    newTab(url: string): Promise<CDPTarget>;
    closeTab(tabId: string): Promise<void>;
    /**
     * Open a short-lived browser-level CDP session (the WebSocket from
     * /json/version). Browser-level methods — Target.*, Browser.* — are only
     * served there; the per-tab endpoints cannot express `newWindow`.
     */
    private withBrowserSession;
    /**
     * Open the real DevTools window for a tab - what F12 does - and return the id of the
     * DevTools frontend target. Chrome answers with the existing frontend when one is
     * already open for that tab, so the call is idempotent.
     */
    openDevTools(tabId: string): Promise<string>;
    /** Bring a tab to the front (browser-level), e.g. after DevTools opened over it. */
    activateTab(tabId: string): Promise<void>;
    /** Create a tab, optionally in its own OS window (CDP-level, no in-page JS). */
    createTab(url: string, newWindow?: boolean): Promise<CDPTarget>;
    /** The OS window hosting a tab, plus its on-screen bounds (from the browser-level session). */
    getWindowForTab(tabId: string): Promise<{
        windowId: number;
        bounds: any;
    }>;
    /** Group all page tabs by OS window. Tab IDs remain valid across windows for --tab targeting. */
    getWindows(): Promise<Array<{
        windowId: number;
        bounds: any;
        tabs: CDPTarget[];
    }>>;
    enableNetwork(): Promise<void>;
    getNetworkRequests(): Promise<{
        requestId: string;
        url: string;
        method: string;
        type: string;
        status?: number;
        responseHeaders?: any;
        responseBody?: string;
    }[]>;
    /** Public accessor for the collected network events (used by `har`). */
    getNetworkEvents(): Promise<{
        requestId: string;
        url: string;
        method: string;
        type: string;
        status?: number;
        responseHeaders?: any;
        responseBody?: string;
    }[]>;
    clearNetworkRequests(): Promise<void>;
    getResponseBody(requestId: string): Promise<any>;
    setCacheDisabled(disabled: boolean): Promise<void>;
    clearBrowserCache(): Promise<void>;
    setRequestInterception(patterns: any[]): Promise<void>;
    continueInterceptedRequest(interceptionId: string, errorReason?: string): Promise<void>;
    inspectElement(selector: string): Promise<{
        nodeId: any;
        attributes: any;
        box: any;
    }>;
    querySelectorAll(selector: string): Promise<any>;
    /**
     * Resolve a selector to frontend nodeIds, piercing shadow roots for `>>>` selectors.
     *
     * `DOM.querySelectorAll` cannot see into a shadow root — handed a `>>>` selector it
     * rejects the whole thing with a bare "DOM Error while querying". So for `>>>` we
     * evaluate the match list in the page and convert each element handle with
     * `DOM.requestNode`, which needs the same `DOM.getDocument` priming as `resolveNodeId`.
     */
    resolveNodeIds(selector: string): Promise<number[]>;
    getOuterHTML(nodeId: number): Promise<any>;
    setOuterHTML(nodeId: number, html: string): Promise<void>;
    setAttributeValue(nodeId: number, name: string, value: string): Promise<void>;
    setNodeValue(nodeId: number, value: string): Promise<void>;
    setDeviceMetricsOverride(width: number, height: number, deviceScaleFactor: number, mobile: boolean): Promise<void>;
    setGeolocationOverride(latitude: number, longitude: number, accuracy?: number): Promise<void>;
    setUserAgentOverride(userAgent: string): Promise<void>;
    setTimezoneOverride(timezoneId: string): Promise<void>;
    setNetworkConditions(offline: boolean, latency: number, downloadThroughput: number, uploadThroughput: number): Promise<void>;
    clearGeolocationOverride(): Promise<void>;
    /**
     * Drop any device-metrics override and hand the tab back its real window size.
     *
     * `Emulation.clearDeviceMetricsOverride` only reverts an override installed by
     * the *same* CDP session, and every dv command is a fresh connect/close — so a
     * bare clear does nothing to the stale override that is the whole problem here
     * (verified against Chrome 152: the size survives the owning session's exit).
     * Claiming ownership first with a no-op 0x0 override — 0 means "do not override
     * this dimension", so nothing on the page moves — makes the clear effective, and
     * the restored size then persists for later sessions.
     */
    clearDeviceMetricsOverride(): Promise<void>;
    /**
     * Restore the real user agent. CDP has no clearUserAgentOverride; an empty
     * userAgent disables the override (verified against Chrome 152).
     */
    clearUserAgentOverride(): Promise<void>;
    /**
     * Restore the host system timezone. Per the protocol, an empty timezoneId
     * disables the override rather than erroring.
     */
    clearTimezoneOverride(): Promise<void>;
    /** Restore unthrottled networking (-1 throughput means "no limit"). */
    clearNetworkConditions(): Promise<void>;
    getCookies(urls?: string[]): Promise<any>;
    clearCookies(browserContextId?: string): Promise<void>;
    clearDataForOrigin(origin: string, storageTypes: string): Promise<void>;
    getStorageItems(origin: string, isLocalStorage: boolean): Promise<any>;
    setStorageItem(origin: string, isLocalStorage: boolean, key: string, value: string): Promise<void>;
    removeStorageItem(origin: string, isLocalStorage: boolean, key: string): Promise<void>;
    onRequestIntercepted(callback: (params: any) => void): void;
    enableAccessibility(): Promise<void>;
    getFullAXTree(depth?: number, frameId?: string): Promise<{
        nodes: any[];
    }>;
    getPartialAXTree(opts: {
        nodeId?: number;
        backendNodeId?: number;
        objectId?: string;
        depth?: number;
        fetchRelatives?: boolean;
    }): Promise<any>;
    queryAXTree(opts: {
        nodeId?: number;
        backendNodeId?: number;
        objectId?: string;
        accessibleName?: string;
        role?: string;
    }): Promise<any>;
    /** Push nodes by backend DOM node IDs to frontend to get nodeIds */
    pushNodesByBackendIdsToFrontend(backendNodeIds: number[]): Promise<{
        nodeIds: number[];
    }>;
    /** Get attributes for a node (used to read data-dv-ref) */
    getAttributes(nodeId: number): Promise<{
        attributes: string[];
    }>;
    /** Get box model using backend node ID (convenience: push + getBoxModel) */
    getBoxModelByBackendNode(backendNodeId: number): Promise<any>;
    /** Get outer HTML using backend node ID */
    getOuterHTMLByBackendNode(backendNodeId: number): Promise<{
        outerHTML: string;
    }>;
    /** Get computed text content via evaluate on a backend node */
    getNodeTextByBackendNode(backendNodeId: number): Promise<string>;
    /** Inspect element using backend node ID */
    inspectBackendNode(backendNodeId: number): Promise<{
        nodeId: number;
        attributes: string[];
        box: any;
    }>;
    /** Click element by backend node ID */
    clickBackendNode(backendNodeId: number): Promise<void>;
    /** Fill an input by backend node ID */
    fillBackendNode(backendNodeId: number, value: string): Promise<void>;
    /** Type text into element by backend node ID */
    typeBackendNode(backendNodeId: number, text: string): Promise<void>;
    /** Resolve a DOM node to its object for inspection */
    resolveNode(nodeId: number): Promise<any>;
    /**
     * Get box model for a CSS selector (supports `>>>` shadow-piercing).
     *
     * Throws `Element not found: <selector>` when nothing matches — same as the plain-CSS
     * path below. Callers dereference `.content` directly, so returning `null` here only
     * turned a missing element into a "Cannot read properties of null" further downstream.
     */
    getBoxModelBySelector(selector: string): Promise<any>;
    /** Capture screenshot clipped to a bounding box (viewport CSS coords) */
    captureScreenshotWithClip(clip: {
        x: number;
        y: number;
        width: number;
        height: number;
        scale?: number;
    }): Promise<any>;
    /** Get the center point of a node by its frontend nodeId */
    private getNodeCenter;
    /** Hover over an element by backend DOM node ID */
    hoverBackendNode(backendNodeId: number): Promise<void>;
    /** Hover over an element by CSS or `>>>` shadow-piercing selector */
    hoverBySelector(selector: string): Promise<void>;
    /** Focus an element by backend DOM node ID */
    focusBackendNode(backendNodeId: number): Promise<void>;
    /** Focus an element by CSS or `>>>` shadow-piercing selector */
    focusBySelector(selector: string): Promise<void>;
    enablePerformance(): Promise<void>;
    getPerformanceMetrics(): Promise<any>;
    /** Scroll an element into view by CSS or `>>>` shadow-piercing selector */
    scrollIntoView(selector: string, options?: {
        behavior?: 'auto' | 'smooth';
        block?: 'start' | 'center' | 'end' | 'nearest';
        inline?: 'start' | 'center' | 'end' | 'nearest';
    }): Promise<void>;
    /** Scroll the window or an element by pixel offset (element may be `>>>` shadow-piercing) */
    scrollBy(selector: string | null, deltaX: number, deltaY: number): Promise<void>;
    getNavigationHistory(): Promise<any>;
    navigateToHistoryEntry(entryId: number): Promise<void>;
    /** Highlight an element in the browser by CSS selector (uses Overlay) */
    highlightNode(selector: string, color?: {
        r: number;
        g: number;
        b: number;
        a: number;
    }): Promise<void>;
    /** Hide any active overlay highlight */
    hideHighlight(): Promise<void>;
    /** Set files on an <input type=file> element via backend node ID */
    setFileInputFiles(backendNodeId: number, files: string[]): Promise<void>;
    /** Set files on an <input type=file> element via CSS or `>>>` shadow-piercing selector */
    setFileInputFilesBySelector(selector: string, files: string[]): Promise<void>;
    /** Drag an element (source selector) to a target (target selector or x,y) */
    dragAndDrop(sourceSelector: string, target: string | {
        x: number;
        y: number;
    }): Promise<void>;
    /** Double-click an element by CSS or `>>>` shadow-piercing selector */
    dblclick(selector: string): Promise<void>;
    /** Double-click an element by backend node ID */
    dblclickBackendNode(backendNodeId: number): Promise<void>;
    /** Print the page to PDF, returns base64-encoded PDF data */
    printToPDF(options?: {
        landscape?: boolean;
        printBackground?: boolean;
        paperWidth?: number;
        paperHeight?: number;
        marginTop?: number;
        marginBottom?: number;
        marginLeft?: number;
        marginRight?: number;
        pageRanges?: string;
        preferCSSPageSize?: boolean;
    }): Promise<string>;
    /** Grant clipboard read/write permissions to the current page origin */
    grantClipboardPermission(): Promise<void>;
    /** Write text to the system clipboard via navigator.clipboard.writeText */
    clipboardWriteText(text: string): Promise<void>;
    /** Read text from the system clipboard via navigator.clipboard.readText */
    clipboardReadText(): Promise<string>;
    /** Send Ctrl+C (copy) to the active element */
    clipboardCopy(): Promise<void>;
    /** Send Ctrl+V (paste) to the active element */
    clipboardPaste(): Promise<void>;
    /** Check if an element is visible (not display:none, visibility:visible, has offsetParent) */
    isVisible(selector: string): Promise<boolean>;
    /** Check if an element is enabled (not disabled) */
    isEnabled(selector: string): Promise<boolean>;
    /** Check if a checkbox/radio element is checked */
    isChecked(selector: string): Promise<boolean>;
    /** Get the value property of an input element */
    getElementValue(selector: string): Promise<string | null>;
    /** Get an attribute of an element */
    getElementAttribute(selector: string, attr: string): Promise<string | null>;
    /** Check a checkbox/radio element by CSS selector */
    check(selector: string): Promise<void>;
    /** Uncheck a checkbox/radio element by CSS selector */
    uncheck(selector: string): Promise<void>;
    /** Scroll an element into view by backend node ID */
    scrollIntoViewByBackendNode(backendNodeId: number): Promise<void>;
    /** Get computed styles of an element (optionally filter to specific properties) */
    getElementStyles(selector: string, props?: string[]): Promise<Record<string, string> | null>;
    /** Install a MutationObserver that records mutations to window.__dvMutations */
    installMutationObserver(): Promise<void>;
    /** Read accumulated mutations since last read (returns array and clears) */
    readMutations(): Promise<any[]>;
}
//# sourceMappingURL=cdp.d.ts.map