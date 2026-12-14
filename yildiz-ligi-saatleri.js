(() => {
  'use strict';
  // The Derslik shell already announces the same message for its same-origin test/league iframe.
  try {
    if (window.parent !== window && /\/derslik\.html$/.test(window.parent.location.pathname) &&
        window.parent.document.querySelector('script[src*="yildiz-ligi-saatleri.js"]')) return;
  } catch { /* Keep the banner for independently embedded or cross-origin pages. */ }
  const endpoint = 'https://zhmkyfouskthqgrhvhqp.supabase.co/rest/v1/rpc/league_window_status_v1';
  const key = 'sb_publishable_YcqB4BO9knYzHk4KKLye3A_ilBb6I9u';
  const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const bar = document.createElement('aside');
  bar.id = 'league-hours-notice';
  bar.setAttribute('role', 'status');
  bar.hidden = true;
  bar.textContent = '🌙 22.30–07.00 arasında Yıldız Ligi puanı verilmez. İstersen alıştırma olarak devam edebilirsin.';
  bar.style.cssText = 'position:fixed;z-index:2147483646;top:max(8px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);max-width:min(88vw,34rem);width:max-content;box-sizing:border-box;padding:9px 13px;border-radius:12px;border:1px solid #f0bc55;background:#fff2d8;color:#372413;box-shadow:0 4px 18px #0004;font:700 14px/1.35 system-ui;text-align:center;pointer-events:none';
  document.body.append(bar);
  let reference = null, loading = false;
  function paint() {
    if (!reference?.enabled) { bar.hidden = true; return; }
    const at = new Date(reference.at + performance.now() - reference.since);
    const tokens = fmt.formatToParts(at);
    const mins = +tokens.find(t => t.type === 'hour').value * 60 + +tokens.find(t => t.type === 'minute').value;
    bar.hidden = mins >= 420 && mins < 1350;
  }
  async function sync() {
    if (loading) return;
    loading = true;
    try {
      const response = await fetch(endpoint, { headers: { apikey: key }, cache: 'no-store' });
      if (!response.ok) return;
      const data = await response.json();
      const at = Date.parse(data.server_now);
      if (typeof data.enabled !== 'boolean' || !Number.isFinite(at)) return;
      reference = { enabled: data.enabled, at, since: performance.now() };
      paint();
    } catch {} finally { loading = false; }
  }
  addEventListener('pageshow', sync);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { paint(); void sync(); } });
  setInterval(paint, 5000);
  setInterval(sync, 180000);
  void sync();
})();

// Check non-time-related practice eligibility independently of the night banner.
if (/\/(?:buyuk-harf-balonu|pizza-ustasi|tehlike-radari|saglik-kalkani|yuvarlama-koprusu|kelime-galaksisi(?:-15)?|noktalama-okculuk|renkli-saat-kasifleri|maden-kasifleri|fosil-avcilari|roma-arenasinda-yeniceri|helikopter-operasyonu|sebep-sonuc-ekspresi|metin-postanesi|kronometre-sampiyonu|madde-avi|trafik-kasifleri|okuma-anlama(?:-serce|-fosil)?)\.html$/.test(location.pathname))
 import('./yildiz-ligi-tekrar.js?v=1').then(m=>m.checkLaunch()).catch(()=>{});
