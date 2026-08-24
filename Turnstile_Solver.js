const express = require('express');
const { chromium } = require('@playwright/test');
const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const PORT = process.env.PORT || 6767;
const POOL_SIZE = parseInt(process.env.POOL_SIZE || '5', 10);
const TIMEOUT = 30;
const HEADLESS = process.env.HEADLESS === '1' || process.env.HEADLESS === 'true';
const DEFAULT_UA = process.env.DEFAULT_UA || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:154.0) Gecko/20100101 Firefox/154.0';

let _reqSeq = 0;
function logReq(reqId, msg, extra) {
    const ts = new Date().toISOString().split('T')[1].replace('Z', '');
    const line = `[${ts}] #${reqId} ${msg}`;
    if (extra !== undefined) console.log(line, extra);
    else console.log(line);
}

const HTML_UI = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Turnstile Solver</title>
    <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;700&display=swap" rel="stylesheet">
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }

        body {
            font-family: "JetBrains Mono", monospace;
            background: #0d0d0d;
            min-height: 100vh;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            padding: 20px;
        }

        .wrap {
            background: #111;
            border: 1px solid #1e1e1e;
            border-radius: 8px;
            padding: 34px;
            width: 100%;
            max-width: 460px;
        }

        .hdr {
            border-bottom: 1px solid #1a1a1a;
            padding-bottom: 18px;
            margin-bottom: 24px;
        }

        .hdr h1 {
            color: #c084fc;
            font-size: 18px;
            font-weight: 700;
            letter-spacing: -0.3px;
        }

        .hdr p {
            color: #383838;
            font-size: 11px;
            margin-top: 4px;
        }

        .field { margin-bottom: 14px; }

        .field label {
            display: block;
            color: #444;
            font-size: 10px;
            text-transform: uppercase;
            letter-spacing: 1px;
            margin-bottom: 6px;
        }

        .field input {
            width: 100%;
            padding: 11px 13px;
            background: #0a0a0a;
            border: 1px solid #1e1e1e;
            border-radius: 5px;
            color: #ddd;
            font-size: 12px;
            font-family: "JetBrains Mono", monospace;
            outline: none;
            transition: border-color 0.15s;
        }

        .field input:focus { border-color: #7c3aed; }
        .field input::placeholder { color: #2a2a2a; }

        .go-btn {
            width: 100%;
            padding: 12px;
            background: #7c3aed;
            border: none;
            border-radius: 5px;
            color: #fff;
            font-size: 12px;
            font-weight: 700;
            font-family: "JetBrains Mono", monospace;
            cursor: pointer;
            letter-spacing: 1px;
            text-transform: uppercase;
            transition: background 0.15s;
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 8px;
        }

        .go-btn:hover { background: #6d28d9; }
        .go-btn:disabled { opacity: 0.35; cursor: not-allowed; }

        .go-btn .sp {
            width: 13px;
            height: 13px;
            border: 2px solid rgba(255,255,255,0.25);
            border-top-color: #fff;
            border-radius: 50%;
            animation: spin 0.65s linear infinite;
            display: none;
        }

        .go-btn.busy .sp { display: block; }
        .go-btn.busy .lbl { display: none; }

        @keyframes spin { to { transform: rotate(360deg); } }

        .out {
            margin-top: 18px;
            padding: 14px;
            background: #0a0a0a;
            border: 1px solid #1a1a1a;
            border-radius: 6px;
            display: none;
        }

        .out.show { display: block; }

        .out-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            margin-bottom: 10px;
        }

        .badge {
            font-size: 10px;
            font-weight: 700;
            padding: 2px 7px;
            border-radius: 3px;
            text-transform: uppercase;
            letter-spacing: 0.8px;
        }

        .badge.ok { background: rgba(134,239,172,0.08); color: #86efac; }
        .badge.fail { background: rgba(252,165,165,0.08); color: #fca5a5; }

        .el { color: #333; font-size: 11px; }

        .tok {
            background: #0d0d0d;
            border-radius: 4px;
            padding: 9px;
            position: relative;
        }

        .tok code {
            color: #a78bfa;
            font-size: 10px;
            font-family: "JetBrains Mono", monospace;
            word-break: break-all;
            display: block;
            max-height: 65px;
            overflow-y: auto;
        }

        .cp {
            position: absolute;
            top: 5px;
            right: 5px;
            padding: 3px 9px;
            background: #1a1a1a;
            border: none;
            border-radius: 3px;
            color: #555;
            font-size: 10px;
            font-family: "JetBrains Mono", monospace;
            cursor: pointer;
            transition: color 0.15s, background 0.15s;
        }

        .cp:hover { color: #ddd; background: #252525; }

        .err-txt { color: #fca5a5; font-size: 11px; }

        .metrics {
            display: flex;
            gap: 1px;
            margin-top: 18px;
            background: #181818;
            border-radius: 6px;
            overflow: hidden;
        }

        .m {
            flex: 1;
            padding: 11px;
            background: #111;
            text-align: center;
        }

        .m-val {
            color: #c084fc;
            font-size: 18px;
            font-weight: 700;
        }

        .m-lbl {
            color: #2e2e2e;
            font-size: 9px;
            text-transform: uppercase;
            letter-spacing: 1px;
            margin-top: 3px;
        }

        .ep {
            margin-top: 14px;
            padding: 11px 13px;
            background: #0a0a0a;
            border: 1px solid #181818;
            border-radius: 5px;
        }

        .ep span {
            color: #3a3a3a;
            font-size: 10px;
            display: block;
        }
    </style>
</head>
<body>
    <div class="wrap">
        <div class="hdr">
            <h1>// turnstile solver</h1>
            <p>cloudflare turnstile bypass</p>
        </div>

        <form id="f">
            <div class="field">
                <label>Target URL</label>
                <input type="url" id="url" placeholder="https://target.com" required>
            </div>

            <div class="field">
                <label>Site Key</label>
                <input type="text" id="sk" placeholder="0x4AAAAAAA..." required>
            </div>

            <div class="field">
                <label>Proxy (optional)</label>
                <input type="text" id="pr" placeholder="http://user:pass@host:port">
            </div>

            <div class="field">
                <label>Cookies (optional)</label>
                <input type="text" id="ck" placeholder="name=val; name2=val2">
            </div>

            <div class="field">
                <label>cData (optional)</label>
                <input type="text" id="cd" placeholder="29g28124yn">
            </div>

            <button type="submit" class="go-btn" id="btn">
                <span class="sp"></span>
                <span class="lbl">run</span>
            </button>
        </form>

        <div class="out" id="out">
            <div class="out-row">
                <span class="badge" id="badge"></span>
                <span class="el" id="el"></span>
            </div>
            <div class="tok" id="tokBox">
                <code id="tok"></code>
                <button class="cp" onclick="cp()">copy</button>
            </div>
            <p class="err-txt" id="errTxt"></p>
        </div>

        <div class="metrics">
            <div class="m">
                <div class="m-val" id="cnt">0</div>
                <div class="m-lbl">solved</div>
            </div>
            <div class="m">
                <div class="m-val" id="avg">&#8212;</div>
                <div class="m-lbl">avg</div>
            </div>
            <div class="m">
                <div class="m-val" id="rate">&#8212;</div>
                <div class="m-lbl">rate</div>
            </div>
        </div>

        <div class="ep">
            <span>GET /solve?url=&lt;url&gt;&sitekey=&lt;key&gt;&proxy=&lt;proxy&gt;&cookies=&lt;cookies&gt;&cdata=&lt;cdata&gt;</span>
            <span>GET /challenge?url=&lt;url&gt;&amp;api=&lt;protected-path&gt;&amp;proxy=&lt;proxy&gt;&amp;cookies=&lt;cookies&gt;  &#8212; CF managed challenge (cf_clearance)</span>
        </div>
    </div>

    <script>
        let s = { ok: 0, fail: 0, t: 0 };

        document.getElementById("f").addEventListener("submit", async e => {
            e.preventDefault();
            const btn = document.getElementById("btn");
            const out = document.getElementById("out");
            btn.classList.add("busy");
            btn.disabled = true;
            out.classList.remove("show");

            try {
                const r = await fetch("/solve?url=" + encodeURIComponent(document.getElementById("url").value) + "&sitekey=" + encodeURIComponent(document.getElementById("sk").value) + "&proxy=" + encodeURIComponent(document.getElementById("pr").value) + "&cookies=" + encodeURIComponent(document.getElementById("ck").value) + "&cdata=" + encodeURIComponent(document.getElementById("cd").value));
                const d = await r.json();
                out.classList.add("show");

                if (d.success) {
                    document.getElementById("badge").textContent = "ok";
                    document.getElementById("badge").className = "badge ok";
                    document.getElementById("el").textContent = d.time + "s";
                    document.getElementById("tok").textContent = d.token;
                    document.getElementById("tokBox").style.display = "block";
                    document.getElementById("errTxt").style.display = "none";
                    s.ok++;
                    s.t += d.time;
                } else {
                    document.getElementById("badge").textContent = "fail";
                    document.getElementById("badge").className = "badge fail";
                    document.getElementById("el").textContent = "";
                    document.getElementById("tokBox").style.display = "none";
                    document.getElementById("errTxt").textContent = d.err;
                    document.getElementById("errTxt").style.display = "block";
                    s.fail++;
                }

                upd();
            } catch (ex) {
                out.classList.add("show");
                document.getElementById("badge").textContent = "fail";
                document.getElementById("badge").className = "badge fail";
                document.getElementById("tokBox").style.display = "none";
                document.getElementById("errTxt").textContent = ex.message;
                document.getElementById("errTxt").style.display = "block";
                s.fail++;
                upd();
            }

            btn.classList.remove("busy");
            btn.disabled = false;
        });

        function upd() {
            const total = s.ok + s.fail;
            document.getElementById("cnt").textContent = s.ok;
            document.getElementById("avg").textContent = s.ok > 0 ? (s.t / s.ok).toFixed(1) + "s" : "—";
            document.getElementById("rate").textContent = total > 0 ? Math.round(s.ok / total * 100) + "%" : "—";
        }

        function cp() {
            navigator.clipboard.writeText(document.getElementById("tok").textContent);
            event.target.textContent = "done";
            setTimeout(() => event.target.textContent = "copy", 1400);
        }
    </script>
</body>
</html>`;

function buildPage(siteKey, cData) {
    const cDataAttr = cData ? ` data-cdata="${cData.replace(/"/g, '&quot;')}"` : '';
    return `<!DOCTYPE html>
<html><head>
<script>
window.addEventListener("message",function(m){
if(m.origin!=="https://challenges.cloudflare.com"||!m.data)return;
if(m.data.event==="interactiveBegin")window.__ci=1;
});
</` + `script>
<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></` + `script>
</head>
<body><div class="cf-turnstile" data-sitekey="${siteKey}"${cDataAttr}></div></body>
</html>`;
}

let browser;
const ctxPool = [];

function parseProxy(s) {
    if (!s || typeof s !== 'string') return null;
    s = s.trim();
    if (!s) return null;
    let server = s, username, password;
    const m = s.match(/^(?:(\w+):\/\/)?([^:/@]+):([^@]+)@(.+)$/);
    if (m) {
        const proto = m[1] || 'http';
        username = m[2]; password = m[3];
        server = `${proto}://${m[4]}`;
    } else if (!/^\w+:\/\//.test(s)) {
        server = 'http://' + s;
    }
    const p = { server };
    if (username) { p.username = username; p.password = password; }
    return p;
}

function parseCookies(s, url) {
    if (!s || typeof s !== 'string') return [];
    s = s.trim();
    if (!s) return [];
    if (s.startsWith('[')) {
        try { return JSON.parse(s); } catch { return []; }
    }
    let domain;
    try { domain = new URL(url).hostname; } catch { domain = undefined; }
    return s.split(';').map(c => {
        const idx = c.indexOf('=');
        if (idx === -1) return null;
        const name = c.slice(0, idx).trim();
        const value = c.slice(idx + 1).trim();
        if (!name) return null;
        const cookie = { name, value, path: '/' };
        if (domain) cookie.domain = domain;
        return cookie;
    }).filter(Boolean);
}

const DEFAULT_PROXY = parseProxy(process.env.PROXY);

async function grabCtx(perProxy, storageState, fresh, userAgent) {
    const pooled = !fresh && !perProxy && !storageState && !userAgent;
    if (pooled && ctxPool.length > 0) return ctxPool.shift();
    const ctxOpts = { viewport: null };
    const proxy = perProxy || DEFAULT_PROXY;
    if (proxy) ctxOpts.proxy = proxy;
    if (storageState) ctxOpts.storageState = storageState;
    if (userAgent) ctxOpts.userAgent = userAgent;
    return await browser.newContext(ctxOpts);
}

async function dropCtx(ctx, perProxy, storageState, fresh) {
    const pooled = !fresh && !perProxy && !storageState;
    if (pooled && ctxPool.length < POOL_SIZE) {
        ctxPool.push(ctx);
    } else {
        await ctx.close();
    }
}

function findPatchrightExe() {
    const isWin = process.platform === 'win32';
    const exeName = isWin ? 'chrome.exe' : 'chrome';
    const chromeDir = isWin ? 'chrome-win' : 'chrome-linux';

    try {
        const out = execSync(
            'python -c "from patchright.sync_api import sync_playwright; p=sync_playwright().start(); print(p.chromium.executable_path); p.stop()"',
            { encoding: 'utf-8', timeout: 10000, stdio: ['pipe', 'pipe', 'pipe'] }
        ).trim();
        if (out && fs.existsSync(out)) return out;
    } catch {}

    const candidates = [];
    if (isWin) {
        candidates.push(path.join(process.env.LOCALAPPDATA || '', 'ms-playwright'));
    }
    candidates.push(path.join(process.env.HOME || '', '.cache', 'ms-playwright'));
    candidates.push('/root/.cache/ms-playwright');
    candidates.push('/ms-playwright');

    for (const base of candidates) {
        try {
            for (const d of fs.readdirSync(base)) {
                if (d.toLowerCase().includes('patchright')) {
                    const exe = path.join(base, d, chromeDir, exeName);
                    if (fs.existsSync(exe)) return exe;
                }
            }
        } catch {}
    }
    return null;
}

async function solve(siteUrl, siteKey, opts = {}) {
    const reqId = opts.reqId || (++_reqSeq);
    const { proxy, cookies, storageState, cData, timeout = TIMEOUT } = opts;
    if (!siteUrl.endsWith('/')) siteUrl += '/';
    const t0 = Date.now();
    logReq(reqId, `solve start  url=${siteUrl} sitekey=${siteKey} timeout=${timeout}s` + (cData ? ` cdata=${cData}` : '') + (proxy ? ` proxy=${proxy}` : ''));
    const perProxy = parseProxy(proxy);
    const pooled = !perProxy && !storageState;
    logReq(reqId, `context   ${pooled ? 'pooled' : 'fresh'}${perProxy ? ' +proxy' : ''}${storageState ? ' +storageState' : ''}`);
    const ctx = await grabCtx(perProxy, storageState);
    const pg = await ctx.newPage();
    let clicked = false;

    try {
        if (cookies) {
            const cookieArr = parseCookies(cookies, siteUrl);
            if (cookieArr.length) {
                await ctx.addCookies(cookieArr);
                logReq(reqId, `cookies   ${cookieArr.length} attached`);
            }
        }

        const html = buildPage(siteKey, cData);
        await pg.route(siteUrl, r => r.fulfill({ body: html, status: 200 }));
        logReq(reqId, `navigating ${siteUrl} (intercepted, serving widget html)`);
        await pg.goto(siteUrl, { timeout: 15000 });
        logReq(reqId, `page loaded`);

        while (Date.now() - t0 < timeout * 1000) {
            const [tok, ci] = await pg.evaluate(`[
                document.querySelector('[name=cf-turnstile-response]')?.value||null,
                window.__ci||0
            ]`);

            if (tok && tok.length > 50) {
                const elapsed = Math.round((Date.now() - t0) / 10) / 100;
                logReq(reqId, `solved    ${elapsed}s  token=${tok.slice(0,24)}...`);
                return { 'Solver By' : '@MrInsightX', time: elapsed, success: true, token: tok };
            }

            if (ci && !clicked) {
                clicked = true;
                logReq(reqId, `interactiveBegin detected -> scheduling click`);
                setTimeout(async () => {
                    try {
                        const box = await pg.locator('.cf-turnstile').boundingBox();
                        if (!box) { logReq(reqId, `click      no boundingBox, skipping`); return; }
                        const tx = box.x + 25, ty = box.y + box.height / 2;
                        await pg.mouse.move(tx + 55, ty + 18);
                        await new Promise(r => setTimeout(r, 100));
                        await pg.mouse.move(tx, ty, { steps: 5 });
                        await new Promise(r => setTimeout(r, 80));
                        await pg.mouse.click(tx, ty);
                        logReq(reqId, `click      done at (${tx},${ty})`);
                    } catch (e) {
                        logReq(reqId, `click      failed: ${e.message}`);
                    }
                }, 180);
            }

            await new Promise(r => setTimeout(r, 250));
        }

        logReq(reqId, `timeout   after ${timeout}s`);
        return { success: false, err: 'timeout' };
    } catch (e) {
        logReq(reqId, `error     ${e.message}`);
        return { success: false, err: e.message };
    } finally {
        const dur = ((Date.now() - t0) / 1000).toFixed(2);
        logReq(reqId, `done      ${dur}s`);
        await pg.close();
        await dropCtx(ctx, perProxy, storageState);
    }
}

const app = express();

app.get('/', (req, res) => res.send(HTML_UI));

async function solveManagedChallenge(siteUrl, opts = {}) {
    const reqId = opts.reqId || (++_reqSeq);
    const { proxy, cookies, storageState, apiPath, ua, timeout = TIMEOUT } = opts;
    const t0 = Date.now();
    logReq(reqId, `challenge start  url=${siteUrl} timeout=${timeout}s` + (apiPath ? ` api=${apiPath}` : '') + (ua ? ` ua=${ua.slice(0, 24)}...` : '') + (proxy ? ` proxy=${proxy}` : ''));
    const perProxy = parseProxy(proxy);
    const ctx = await grabCtx(perProxy, storageState, true, ua);
    const pg = await ctx.newPage();

    let cfClearance = null;
    let resolved = false;

    try {
        if (cookies) {
            const cookieArr = parseCookies(cookies, siteUrl);
            if (cookieArr.length) {
                await ctx.addCookies(cookieArr);
                logReq(reqId, `cookies   ${cookieArr.length} attached`);
            }
        }

        const u = new URL(siteUrl);
        const domain = u.hostname;
        const origin = u.origin + '/';

        const readClearance = async () => {
            if (resolved) return;
            try {
                const cc = (await ctx.cookies(origin)).find(x => x.name === 'cf_clearance');
                if (cc) { resolved = true; cfClearance = cc; }
            } catch {}
        };
        pg.on('response', () => { readClearance(); });

        await pg.goto(siteUrl, { timeout: 60000, waitUntil: 'domcontentloaded' }).catch(e => {
            logReq(reqId, `goto       ${e.message}`);
        });

        await readClearance();

        // If no cf_clearance yet, probe a protected endpoint to trigger Cloudflare.
        // api accepts "path" or "METHOD:path" (e.g. "POST:/search").
        if (!resolved) {
            let probe = apiPath || u.pathname + u.search || '/';
            let method = 'GET';
            const mm = probe.match(/^(GET|POST|PUT|HEAD):(.+)$/i);
            if (mm) { method = mm[1].toUpperCase(); probe = mm[2]; }
            try {
                const probeRes = await pg.evaluate(async ({ p, m }) => {
                    const opts = { method: m, credentials: 'include' };
                    if (m === 'POST') {
                        opts.headers = { 'Content-Type': 'application/json' };
                        opts.body = JSON.stringify({ q: '', generate: 'auto', loc: null });
                    }
                    const r = await fetch(p, opts);
                    return { status: r.status };
                }, { p: probe, m: method });
                logReq(reqId, `probe      ${method} ${probe} -> HTTP ${probeRes.status}`);
                if (probeRes.status >= 500) {
                    logReq(reqId, `probe      retrying via full navigation`);
                    await pg.goto(siteUrl, { timeout: 60000, waitUntil: 'domcontentloaded' }).catch(() => {});
                }
            } catch (e) {
                logReq(reqId, `probe      ${e.message}`);
            }
            await readClearance();
        }

        if (!resolved) {
            try {
                const hasChallenge = await pg.evaluate(() => !!document.querySelector('iframe[src*="challenges.cloudflare.com"], iframe[src*="challenge-platform"]'));
                if (hasChallenge) logReq(reqId, `challenge  present (waiting for cf_clearance...)`);
            } catch {}
        }

        const deadline = Date.now() + timeout * 1000;
        while (Date.now() < deadline && !resolved) {
            await readClearance();
            if (!resolved) await new Promise(r => setTimeout(r, 500));
        }

        const elapsed = Math.round((Date.now() - t0) / 10) / 100;
        if (cfClearance) {
            logReq(reqId, `cleared    ${elapsed}s  cf_clearance=${cfClearance.value.slice(0, 24)}...`);
            return {
                'Solver By': '@MrInsightX', time: elapsed, success: true,
                challenge: 'managed', cf_clearance: cfClearance.value,
                domain: cfClearance.domain,
                cookies: (await ctx.cookies(origin)).map(c => `${c.name}=${c.value}`)
            };
        }
        logReq(reqId, `timeout    no cf_clearance after ${timeout}s`);
        return { success: false, err: 'no cf_clearance issued', time: elapsed };
    } catch (e) {
        logReq(reqId, `error      ${e.message}`);
        return { success: false, err: e.message };
    } finally {
        await pg.close();
        await dropCtx(ctx, perProxy, storageState, true);
    }
}

app.get('/challenge', async (req, res) => {
    const reqId = (++_reqSeq);
    const { url, api, timeout, proxy, cookies, storageState, ua } = req.query;
    if (!url) return res.status(400).json({ success: false, err: 'missing url' });
    try {
        res.json(await solveManagedChallenge(url, {
            reqId, proxy, cookies, storageState, apiPath: api,
            ua: ua || DEFAULT_UA,
            timeout: timeout ? parseFloat(timeout) : TIMEOUT
        }));
    } catch (e) {
        logReq(reqId, `route error ${e.message}`);
        res.status(500).json({ success: false, err: e.message });
    }
});

app.get('/solve', async (req, res) => {
    const reqId = (++_reqSeq);
    const { url, sitekey, timeout, proxy, cookies, storageState, cdata } = req.query;
    if (!url) return res.status(400).json({ success: false, err: 'missing url' });
    if (!sitekey) return res.status(400).json({ success: false, err: 'missing sitekey' });
    try {
        res.json(await solve(url, sitekey, {
            reqId, proxy, cookies, storageState, cData: cdata,
            timeout: timeout ? parseFloat(timeout) : TIMEOUT
        }));
    } catch (e) {
        logReq(reqId, `route error ${e.message}`);
        res.status(500).json({ success: false, err: e.message });
    }
});

app.get('/health', (req, res) => res.json({ ok: true, pool: ctxPool.length }));

async function main() {
    const exePath = findPatchrightExe();

    browser = await chromium.launch({
        executablePath: exePath || undefined,
        headless: HEADLESS,
        args: [
            '--no-sandbox',
            '--disable-dev-shm-usage',
            '--disable-gpu',
            '--disable-extensions',
            '--disable-background-networking',
            '--disable-background-timer-throttling',
            '--disable-backgrounding-occluded-windows',
            '--disable-renderer-backgrounding',
            '--no-first-run',
            '--disable-blink-features=AutomationControlled',
        ]
    });

    for (let i = 0; i < POOL_SIZE; i++) {
        const ctxOpts = { viewport: null };
        if (DEFAULT_PROXY) ctxOpts.proxy = DEFAULT_PROXY;
        ctxPool.push(await browser.newContext(ctxOpts));
    }

    app.listen(PORT, '0.0.0.0', () => {
        console.log(`  Turnstile Solver  |  @MrInsightX`);
        console.log(`  GET http://localhost:${PORT}/solve?url=<site>&sitekey=<key>`);
    });
}

main().catch(() => process.exit(1));
