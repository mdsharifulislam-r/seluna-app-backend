/**
 * Shown in the phone's in-app browser when the user finishes the Veriff flow
 * (Veriff redirects to it as the session `callback`). It opens the app at
 * once through the seluna:// link (the app registers that scheme), which
 * closes the browser on Android. The button is the fallback when a browser
 * blocks opening an app without a tap.
 */
export const APP_RETURN_URL = 'seluna://verification-complete';
// Chrome (Android) opens apps more reliably through an intent:// link
const ANDROID_RETURN_URL = 'intent://verification-complete#Intent;scheme=seluna;end';

export const verificationCompletePage = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Verification submitted · Seluna</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body {
    margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center;
    padding: 24px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    background: radial-gradient(circle at 30% 0%, #3b2a5c 0%, #1a1430 55%, #120e22 100%); color: #f4effa;
  }
  .card {
    width: 100%; max-width: 380px; text-align: center; padding: 32px 24px; border-radius: 24px;
    background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.12);
  }
  .moon { font-size: 40px; line-height: 1; }
  h1 { font-size: 22px; margin: 16px 0 8px; }
  p { font-size: 15px; line-height: 1.5; color: #cfc6e0; margin: 0 0 12px; }
  .hint { font-size: 13px; color: #9d93b3; margin-top: 20px; }
  .btn {
    display: inline-block; margin-top: 12px; padding: 14px 28px; border-radius: 999px;
    background: linear-gradient(135deg, #b48cf0, #8a5cd6); color: #fff; font-weight: 600;
    font-size: 15px; text-decoration: none;
  }
</style>
</head>
<body>
  <main class="card">
    <div class="moon" aria-hidden="true">🌙</div>
    <h1>Thank you!</h1>
    <p>Your verification has been submitted. Taking you back to Seluna&hellip;</p>
    <a class="btn" id="open-app" href="${APP_RETURN_URL}">Open Seluna</a>
    <p class="hint">The app moves on as soon as you are verified. You can close this page.</p>
  </main>
  <script>
    (function () {
      var android = /android/i.test(navigator.userAgent);
      var target = android ? '${ANDROID_RETURN_URL}' : '${APP_RETURN_URL}';
      document.getElementById('open-app').setAttribute('href', target);
      // open the app straight away, no tap needed
      window.location.replace(target);
    })();
  </script>
</body>
</html>`;
