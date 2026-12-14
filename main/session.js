// The developer token only works for apple.com origins (root_https_origin), so requests to Apple
// leave with Origin music.apple.com, and the CORS answer is pointed back at our app:// origin.
// Scoped to the app's own session: the sign-in window (default session) is left untouched.
const APPLE = { urls: ['https://*.apple.com/*'] };

function withoutKeys(obj, re) {
  const out = {};
  for (const [k, v] of Object.entries(obj || {})) if (!re.test(k)) out[k] = v;
  return out;
}

export function setupAppleHeaders(ses, appOrigin) {
  ses.webRequest.onBeforeSendHeaders(APPLE, (d, cb) => {
    const h = withoutKeys(d.requestHeaders, /^(origin|referer)$/i);
    h.Origin = 'https://music.apple.com';
    h.Referer = 'https://music.apple.com/';
    cb({ requestHeaders: h });
  });
  ses.webRequest.onHeadersReceived(APPLE, (d, cb) => {
    const h = withoutKeys(d.responseHeaders, /^access-control-allow-(origin|credentials)$/i);
    h['Access-Control-Allow-Origin'] = [appOrigin];
    h['Access-Control-Allow-Credentials'] = ['true'];
    cb({ responseHeaders: h });
  });
}
