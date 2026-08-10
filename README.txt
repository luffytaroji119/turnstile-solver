TOKEN SOLVER — Cloudflare Turnstile
=====================================
@MrInsightX


WHAT YOU NEED TO INSTALL FIRST
--------------------------------

1. Node.js
   Download from: https://nodejs.org
   Pick the "LTS" version. Install it, all default settings.

2. Python
   Download from: https://www.python.org/downloads
   During install, CHECK the box that says "Add Python to PATH".

3. Git (optional, only if you don't already have the files)
   Download from: https://git-scm.com


SETUP (do this once)
---------------------

Open a Command Prompt (press Windows key, type "cmd", hit Enter).

Step 1 — Install Python dependencies:

   pip install patchright
   patchright install chromium

   This downloads a patched browser. May take a few minutes.

Step 2 — Go to the folder where x.js is:

   cd "C:\path\to\turnstile"

   (Replace the path with wherever you actually put the folder)

Step 3 — Install Node.js dependencies:

   npm install


HOW TO RUN
-----------

In the same folder, run:

   node Turnstile_Solver.js

You'll see something like:

   token solver  |  @MrInsightX
   GET http://localhost:6767/solve?url=<site>&sitekey=<key>

A browser window will also open in the background — that's normal, don't close it.


HOW TO USE
-----------

Option A — Web UI:
   Open your browser and go to:   http://localhost:6767
   Fill in the Target URL and Site Key, click Run.
   Optional: enter a Proxy and/or Cookies before clicking Run.

Option B — API (for use in your own scripts/tools):
   GET http://localhost:6767/solve?url=<TARGET_URL>&sitekey=<SITE_KEY>
   Optional params:
     &proxy=<PROXY>          e.g. http://user:pass@host:port  (or just host:port)
     &cookies=<COOKIES>      e.g. name1=val1; name2=val2
                             (or a JSON array in Playwright cookie format for
                              full control of domain/path/secure etc.)
     &cdata=<CDATA>          developer-defined challenge data string (passed
                             via the widget's data-cdata attribute; Cloudflare
                             bakes it into the token and echoes it back in
                             siteverify - e.g. 29g28124yn)
     &storageState=<PATH>   path to a Playwright storageState JSON file
     &timeout=<SECONDS>      override the default 30s solve timeout

   Example:
   http://localhost:6767/solve?url=https://dashboard.proxyscrape.com/v2/login/&sitekey=0x4AAAAAAAByvC31sFG0MSlp

   Example with proxy + cookies + cData:
   http://localhost:6767/solve?url=https://example.com/&sitekey=0x4AAAAAAA...&proxy=http://user:pass@1.2.3.4:8080&cookies=cf_clearance=abc123&cdata=29g28124yn

   Response (success):
   {
     "success": true,
     "token": "0.xxxxxx...",
     "time": 3.2,
     "by": "@MrInsightX"
   }

   Response (fail):
   {
     "success": false,
     "err": "timeout"
   }


PROXY & COOKIES NOTES
---------------------
   - Default proxy: set the PROXY environment variable before starting the
     server and it applies to all pooled contexts:
        set PROXY=http://user:pass@host:port
        node Turnstile_Solver.js
   - A per-request &proxy= overrides the default for that single solve. Such
     requests spin up a fresh context (not from the pool) and close it after.
   - Cookies in "name=val; name2=val2" format are attached to the target URL's
     hostname. To scope cookies to a different domain (e.g. to send a
     cf_clearance cookie to challenges.cloudflare.com), pass a JSON array:
     [{"name":"cf_clearance","value":"...","domain":".challenges.cloudflare.com","path":"/"}]
   - &storageState= loads a full Playwright storageState file (cookies +
     localStorage) at context creation; it also uses a fresh context.


TROUBLESHOOTING
----------------

"pip is not recognized"
   Python wasn't added to PATH. Uninstall Python and reinstall it,
   making sure to check "Add Python to PATH" during setup.

"node is not recognized"
   Node.js isn't installed. Download and install it from nodejs.org.

"patchright install chromium" fails
   Make sure pip install patchright completed without errors first.
   Try running the command prompt as Administrator.

Browser opens but nothing solves / always fails
   Make sure you're using the correct sitekey for that site.
   Some sites rotate sitekeys, so grab a fresh one.

Port 6767 already in use
   Another instance is already running. Close it first, or change
   PORT = 6767 to a different number at the top of x.js.


DEPLOY ON RAILWAY
-----------------
   The Dockerfile + railway.json in this folder make it deploy-and-go.

   1. Push this folder to a GitHub repo (e.g. luffytaroji118/turnstile-solver).
   2. Go to https://railway.app -> New Project -> Deploy from GitHub repo.
   3. Pick the repo. Railway auto-detects the Dockerfile and builds it.
   4. Set the PORT variable to 6767 (or any port you want exposed):
        Railway dashboard -> Variables -> Add PORT = 6767
   5. Optional variables:
        POOL_SIZE=3            number of warm browser contexts (lower = less RAM)
        HEADLESS=0             keep 0 for Xvfb-rendered headless (recommended)
                               set 1 to use true headless (lower solve rate)
        PROXY=http://user:pass@host:port   default proxy for all pooled contexts
   6. Railway gives you a public URL like
        https://<your-app>.up.railway.app
      Call it the same way:
        https://<your-app>.up.railway.app/solve?url=<URL>&sitekey=<KEY>&cdata=<CDATA>

   IMPORTANT - read this before expecting it to work on Railway:
   - Railway runs on DATACENTER IPs. Cloudflare scores datacenter IPs as
     high-risk. The native Turnstile challenge will often refuse to issue a
     token without a clean residential/mobile IP.
   - You almost certainly need to pass &proxy=<residential_proxy> on every
     solve request (or set the PROXY env var globally). Without a good
     proxy, expect a low solve rate.
   - The container uses Xvfb to fake a display so headless:false still works
     (true headless is detected more aggressively by Turnstile).
