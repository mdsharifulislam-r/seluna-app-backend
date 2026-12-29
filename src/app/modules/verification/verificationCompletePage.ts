/**
 * Shown in the phone's in-app browser when the user finishes the Veriff flow
 * (Veriff redirects to it as the session `callback`). The app closes the
 * browser by itself once the decision arrives; this page tells the user that
 * she can also close it.
 */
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
</style>
</head>
<body>
  <main class="card">
    <div class="moon" aria-hidden="true">🌙</div>
    <h1>Thank you!</h1>
    <p>Your verification has been submitted. We are checking it now, this usually takes a minute.</p>
    <p>Go back to the Seluna app. It will move on as soon as you are verified.</p>
    <p class="hint">You can close this page.</p>
  </main>
</body>
</html>`;
