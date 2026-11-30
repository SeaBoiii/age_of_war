/**
 * Minimal Chrome DevTools Protocol driver for automated, real-browser QA of the game.
 * Uses a locally installed Chrome/Edge in headless mode; no extra dependencies.
 *
 *   node scripts/qa/cdp.mjs --url http://localhost:5173/ --scenario scripts/qa/scenarios/smoke.json --out qa-shots
 *
 * Scenario steps (JSON array):
 *   { "wait": 1500 }                          wait milliseconds
 *   { "waitFor": "<js expression>", "timeout": 20000 }
 *   { "eval": "<js expression>" }             evaluate in the page (await supported)
 *   { "key": "Enter" }                        dispatch a key press
 *   { "click": [x, y] }                       mouse click at CSS pixel coordinates
 *   { "shot": "name" }                        save a PNG screenshot
 *   { "viewport": [w, h, dpr?, mobile?] }     resize the emulated viewport
 *   { "throttle": 4 }                         slow the CPU N times (phone-class perf checks)
 */
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((pairs, token, index, all) => {
    if (token.startsWith('--')) {
      const next = all[index + 1];
      pairs.push([token.slice(2), next && !next.startsWith('--') ? next : true]);
    }
    return pairs;
  }, []),
);

const BROWSERS = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
];
const browserPath = args.browser ?? BROWSERS.find((p) => existsSync(p));
if (!browserPath) {
  console.error('No Chrome/Edge found. Pass --browser <path>.');
  process.exit(1);
}

const url = args.url ?? 'http://localhost:5173/';
const outDir = resolve(args.out ?? 'qa-shots');
const steps = args.scenario ? JSON.parse(readFileSync(args.scenario, 'utf8')) : [{ wait: 4000 }, { shot: 'default' }];
const port = Number(args.port ?? 9333);
const width = Number(args.width ?? 1280);
const height = Number(args.height ?? 720);
mkdirSync(outDir, { recursive: true });

const profile = join(tmpdir(), `aow-qa-${Date.now()}`);
const browser = spawn(browserPath, [
  '--headless=new',
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${profile}`,
  `--window-size=${width},${height}`,
  '--autoplay-policy=no-user-gesture-required',
  ...(args.software ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11', '--enable-gpu']),
  '--ignore-gpu-blocklist',
  '--no-first-run',
  '--no-default-browser-check',
  'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getTarget() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json`);
      const list = await response.json();
      const page = list.find((t) => t.type === 'page');
      if (page) {
        return page;
      }
    } catch {
      // browser still starting
    }
    await sleep(250);
  }
  throw new Error('Could not connect to the browser');
}

let nextId = 1;
const pending = new Map();
const consoleLines = [];

async function main() {
  const target = await getTarget();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolveOpen, reject) => {
    ws.addEventListener('open', resolveOpen);
    ws.addEventListener('error', reject);
  });
  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve: res, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) {
        reject(new Error(msg.error.message));
      } else {
        res(msg.result);
      }
      return;
    }
    if (msg.method === 'Runtime.consoleAPICalled') {
      const text = msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ');
      consoleLines.push(`[${msg.params.type}] ${text}`);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      consoleLines.push(`[exception] ${msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text}`);
    } else if (msg.method === 'Log.entryAdded') {
      consoleLines.push(`[${msg.params.entry.level}] ${msg.params.entry.text} ${msg.params.entry.url ?? ''}`);
    }
  });
  const send = (method, params = {}) =>
    new Promise((res, reject) => {
      const id = nextId++;
      pending.set(id, { resolve: res, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (expression) => {
    const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) {
      throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    }
    return result.result.value;
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url });
  await sleep(1500);

  for (const step of steps) {
    if (step.wait) {
      await sleep(step.wait);
    } else if (step.waitFor) {
      const deadline = Date.now() + (step.timeout ?? 20000);
      let ok = false;
      while (Date.now() < deadline) {
        try {
          if (await evaluate(step.waitFor)) {
            ok = true;
            break;
          }
        } catch {
          // keep polling
        }
        await sleep(250);
      }
      console.log(`waitFor ${step.waitFor.slice(0, 60)} -> ${ok ? 'ok' : 'TIMEOUT'}`);
    } else if (step.eval) {
      const value = await evaluate(step.eval);
      if (value !== undefined) {
        console.log('eval ->', typeof value === 'string' ? value : JSON.stringify(value));
      }
    } else if (step.key) {
      const key = step.key;
      const code = key.length === 1 ? `Key${key.toUpperCase()}` : key;
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, text: key.length === 1 ? key : undefined, windowsVirtualKeyCode: key === 'Enter' ? 13 : key === 'Escape' ? 27 : key.toUpperCase().charCodeAt(0) });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: key === 'Enter' ? 13 : key === 'Escape' ? 27 : key.toUpperCase().charCodeAt(0) });
    } else if (step.click) {
      const [x, y] = step.click;
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    } else if (step.throttle) {
      await send('Emulation.setCPUThrottlingRate', { rate: Number(step.throttle) });
    } else if (step.viewport) {
      const [w, h, dpr = 1, mobile = false] = step.viewport;
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile });
      if (mobile) {
        await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      }
    } else if (step.shot) {
      const shot = await send('Page.captureScreenshot', { format: 'png' });
      const file = join(outDir, `${step.shot}.png`);
      writeFileSync(file, Buffer.from(shot.data, 'base64'));
      console.log('shot', file);
    }
  }

  const errors = consoleLines.filter((l) => /error|exception/i.test(l));
  writeFileSync(join(outDir, 'console.log'), consoleLines.join('\n'));
  console.log(`console lines: ${consoleLines.length}, errors: ${errors.length}`);
  for (const line of errors.slice(0, 20)) {
    console.log('  ', line);
  }
  ws.close();
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => {
    browser.kill();
    setTimeout(() => {
      try {
        rmSync(profile, { recursive: true, force: true });
      } catch {
        // profile still locked; harmless temp dir
      }
    }, 800);
  });
