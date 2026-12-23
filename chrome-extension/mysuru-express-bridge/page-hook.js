// page-hook.js (MAIN world, passive read-only network observer)
// Passively inspects Swiggy/Zomato Partner JSON API responses for incoming orders
// without altering requests, responses, or page behavior.

(function () {
  if (window.__mfcPageHookInstalled) return;
  window.__mfcPageHookInstalled = true;

  const IGNORED_URL_RE = /(analytics|telemetry|metrics|sentry|amplitude|mixpanel|pixel|fonts|static|assets|favicon|\.png|\.jpg|\.jpeg|\.svg|\.css|\.woff)/i;

  function detectPlatform() {
    const host = (window.location && window.location.hostname ? window.location.hostname : '').toLowerCase();
    if (host.includes('zomato.com')) return 'zomato';
    if (host.includes('swiggy.com')) return 'swiggy';
    return '';
  }

  function looksRelevantUrl(url) {
    const str = String(url || '');
    if (!str || IGNORED_URL_RE.test(str)) return false;
    return true;
  }

  function postPayload(url, data) {
    const platform = detectPlatform();
    if (!platform || !data || typeof data !== 'object') return;
    try {
      window.postMessage({
        source: 'mfc-delivery-page-hook',
        platform,
        url: String(url || ''),
        payload: data
      }, '*');
    } catch {
      // Ignore structured-clone or postMessage errors
    }
  }

  // Passive fetch wrapper
  if (typeof window.fetch === 'function') {
    const origFetch = window.fetch;
    window.fetch = function (...args) {
      const reqUrl = typeof args[0] === 'string' ? args[0] : (args[0] && args[0].url) || '';
      const promise = origFetch.apply(this, args);
      if (looksRelevantUrl(reqUrl)) {
        promise.then((res) => {
          try {
            if (!res || !res.ok) return;
            const ct = res.headers && res.headers.get ? (res.headers.get('content-type') || '') : '';
            if (!ct.includes('json')) return;
            res.clone().json().then((jsonData) => {
              postPayload(reqUrl, jsonData);
            }).catch(() => {});
          } catch {
            // Never affect host app
          }
        }).catch(() => {});
      }
      return promise;
    };
  }

  // Passive XMLHttpRequest wrapper
  if (window.XMLHttpRequest && window.XMLHttpRequest.prototype) {
    const origOpen = window.XMLHttpRequest.prototype.open;
    const origSend = window.XMLHttpRequest.prototype.send;

    window.XMLHttpRequest.prototype.open = function (method, url) {
      this.__mfcUrl = String(url || '');
      return origOpen.apply(this, arguments);
    };

    window.XMLHttpRequest.prototype.send = function () {
      const targetUrl = this.__mfcUrl || '';
      if (looksRelevantUrl(targetUrl)) {
        this.addEventListener('load', function () {
          try {
            if (this.status < 200 || this.status >= 300) return;
            const rt = this.responseType || '';
            if (rt === 'json' && this.response) {
              postPayload(targetUrl, this.response);
            } else if ((!rt || rt === 'text') && typeof this.responseText === 'string' && this.responseText.trim().startsWith('{')) {
              postPayload(targetUrl, JSON.parse(this.responseText));
            }
          } catch {
            // Never affect host app
          }
        });
      }
      return origSend.apply(this, arguments);
    };
  }

  // Passive WebSocket listener for real-time incoming Zomato/Swiggy order pushes
  if (typeof window.WebSocket === 'function') {
    const OrigWebSocket = window.WebSocket;
    window.WebSocket = function (...args) {
      const ws = new OrigWebSocket(...args);
      const wsUrl = String(args[0] || '');
      ws.addEventListener('message', (event) => {
        try {
          if (typeof event.data !== 'string') return;
          const trimmed = event.data.trim();
          const jsonStart = trimmed.indexOf('{');
          if (jsonStart < 0) return;
          const parsed = JSON.parse(trimmed.slice(jsonStart));
          postPayload(wsUrl, parsed);
        } catch {
          // Ignore non-JSON or socket.io heartbeat frames
        }
      });
      return ws;
    };
    window.WebSocket.prototype = OrigWebSocket.prototype;
    Object.keys(OrigWebSocket).forEach((k) => {
      try {
        window.WebSocket[k] = OrigWebSocket[k];
      } catch {
        // Ignore non-writable static properties
      }
    });
  }
})();
