import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';

const temporaryDirectory = resolve('.cache/tmp');
mkdirSync(temporaryDirectory, { recursive: true });
const installedChrome =
  process.platform === 'win32' &&
  Boolean(process.env.ProgramFiles) &&
  existsSync(join(process.env.ProgramFiles, 'Google/Chrome/Application/chrome.exe'));
// A local browser is sufficient when CDN downloads are unavailable; CI uses installed Chromium.
const channel =
  process.env.PLAYWRIGHT_CHANNEL ??
  (process.argv[2] === 'test' && installedChrome ? 'chrome' : undefined);
const child = spawn(
  process.execPath,
  [resolve('node_modules/@playwright/test/cli.js'), ...process.argv.slice(2)],
  {
    stdio: 'inherit',
    env: {
      ...process.env,
      ...(channel ? { PLAYWRIGHT_CHANNEL: channel } : {}),
      PLAYWRIGHT_BROWSERS_PATH: resolve('.playwright'),
      TEMP: temporaryDirectory,
      TMP: temporaryDirectory,
    },
  },
);
child.on('error', (error) => {
  process.stderr.write(error.message + '\n');
  process.exitCode = 1;
});
child.on('exit', (code) => {
  process.exitCode = code ?? 1;
});
