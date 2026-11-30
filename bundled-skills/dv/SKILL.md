---
name: dv
description: How to use the dv browser-automation CLI (dv1…dv128). Load this whenever the user mentions any dvN command (e.g. "dv90 goto …", "use dv3 to screenshot …") or asks for browser/DOM/CDP automation.
---

# dv — Chrome DevTools Protocol CLI (dv1…dv128)

`dv1` … `dv128` are prebuilt CLI commands, each pinned to one fixed Chrome
profile (own user-data-dir + remote-debugging port). They are the ONLY
sanctioned way to do browser automation, DOM inspection, or CDP work when
dv is installed. Never call raw CDP, chrome-devtools-mcp, Playwright/
Puppeteer, or launch Chrome yourself — that splits Chrome across two
user-data-dirs and corrupts profile state.

## If you don't know what a dvN command can do

Do NOT ask the user. Self-resolve: run `dvN --help` (any dvN works, e.g.
`dv1 --help`) for the full command list, or `dvN <command> --help` for
flags of a specific command. Treat any `dv<number>` token in user text as
"run this browser tool with that profile".

## Which profile to use

- **Default to `dv1`** unless the user names another profile
  ("dv90 goto …" → use `dv90`).
- Profiles dv2–dv128 give heavy tasks their own Chrome, but you do NOT
  need a separate profile to run tasks in parallel.

## Concurrency — per-tab, not per-profile

- Get tab IDs from `dvN tabs`, then pass `--tab <id>` on every per-tab
  command (goto, eval, click, …). This gives full isolation per task even
  on the same profile.
- Without `--tab`, commands resolve to the focused tab — concurrent calls
  collapse onto the same page.
- `dvN windows` shows which OS window holds which tab;
  `dvN new <url> --window` detaches a tab into its own window (tab ID
  still works). Tab IDs work across any window of the profile.

## Quick reference

```
dv1 start                 # ensure Chrome is running on this profile's port
dv1 goto <url>            # navigate (alias: navigate)
dv1 snapshot              # accessibility tree (preferred over HTML scraping)
dv1 screenshot ./out.png
dv1 click "button.submit"
dv1 fill "input[name=q]" "text"
dv1 eval "document.title"
dv1 tabs                  # list open tabs
dv1 reset                 # clear emulation overrides (viewport/UA/tz/geo/network)
dv1 mock --tab <id> --media print   # DevTools-style mocks (media, sensors, geo, cpu…); undo: mock --clear --tab <id>
```

Full command list: `dv1 --help`. Examples: `dv1 <command> --help`.

## Hard rules

- Never run bare `dv` or `dv.exe`, and never pass `--profile` — profiles
  are pinned by the dvN binary name.
- Don't log out, clear cookies, or reset a profile's session unless the
  user asks — logins on these profiles belong to the user.
- `dvN start` is the only sanctioned Chrome launcher.
