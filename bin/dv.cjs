#!/usr/bin/env node
// Dispatcher so `npx github:missbjs/dv dv60 <command>` works: npx runs the bin
// named after the package ("dv"), so this shim takes the profile from the first
// argument and behaves exactly like bin/dvN.cjs. A profile is mandatory — there
// is deliberately no bare-`dv` mode.
const bin = process.argv[2];
const m = /^dv([1-9]\d{0,2})$/.exec(bin || '');
if (!m || Number(m[1]) > 128) {
  console.error('Usage: dv <dv1…dv128> <command> [options]');
  console.error('  e.g. npx github:missbjs/dv dv60 status');
  process.exit(1);
}
process.argv.splice(2, 1);
process.env.DV_BIN_NAME = bin;
require('../dist/cli.js');
