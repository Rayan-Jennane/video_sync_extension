// SyncDuo – content script (tourne dans chaque frame de la page).
// - Toutes les frames : repèrent la vidéo principale et la synchronisent.
// - Frame principale uniquement : affiche le panneau (salle, chat, réactions).
(() => {
  if (window.__syncduo) return;
  window.__syncduo = true;

  const TOP = window === window.top;
  let connected = false, isHost = false, roomCode = '';
  let suppressUntil = 0;

  const bg = (m, cb) => {
    try {
      chrome.runtime.sendMessage({ target: 'bg', ...m }, res => {
        if (chrome.runtime.lastError) {
          if (cb) cb({ ok: false, error: chrome.runtime.lastError.message });
          return;
        }
        if (cb) cb(res);
      });
    } catch (e) {
      if (cb) cb({ ok: false, error: e?.message || 'Erreur extension' });
    }
  };
  const net = msg => bg({ type: 'net-out', msg });
  const suppress = (ms = 1000) => { suppressUntil = Date.now() + ms; };
  const isSup = () => Date.now() < suppressUntil;

  /* ================= VIDÉO ================= */
  function mainVideo() {
    let best = null, area = 0;
    document.querySelectorAll('video').forEach(v => {
      const r = v.getBoundingClientRect();
      const a = r.width * r.height;
      if (r.width > 250 && r.height > 140 && a > area) { best = v; area = a; }
    });
    return best;
  }

  ['play', 'pause', 'seeked'].forEach(ev =>
    document.addEventListener(ev, e => {
      const v = e.target;
      if (!(v instanceof HTMLVideoElement) || !connected || isSup() || v !== mainVideo()) return;
      if (ev === 'play') net({ t: 'play', time: v.currentTime });
      else if (ev === 'pause') net({ t: 'pause', time: v.currentTime });
      else net({ t: 'seek', time: v.currentTime });
    }, true)
  );

  function applyRemote(m) {
    const v = mainVideo();
    if (!v) return;
    suppress(1200);
    const far = Math.abs(v.currentTime - m.time) > 0.6;
    if (m.t === 'play') { if (far) v.currentTime = m.time; v.play().catch(() => {}); }
    else if (m.t === 'pause') { v.pause(); if (far) v.currentTime = m.time; }
    else if (m.t === 'seek') v.currentTime = m.time;
    else if (m.t === 'state') {
      v.currentTime = m.time;
      m.playing ? v.play().catch(() => {}) : v.pause();
    }
  }

  function sendState() {
    const v = mainVideo();
    if (v) net({ t: 'state', time: v.currentTime, playing: !v.paused });
  }

  /* ================= PANNEAU (frame principale) ================= */
  let ui = null;

  function buildUI() {
    const host = document.createElement('div');
    host.style.cssText = 'all:initial;position:fixed;z-index:2147483647;right:16px;bottom:16px;';
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `
<style>
  *{box-sizing:border-box;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
  .box{width:300px;background:#17121f;color:#f3ecfa;border:1px solid #302442;border-radius:14px;box-shadow:0 8px 30px #000b;overflow:hidden}
  .top{display:flex;align-items:center;gap:8px;padding:9px 12px;background:#0f0b15;font-weight:700;border-bottom:1px solid #261c36}
  .top span{flex:1;font-size:14px;color:#f3ecfa}
  .x{background:#241b33;border:1px solid #3c2d54;border-radius:7px;color:#e9d5ff;font-size:15px;cursor:pointer;padding:2px 7px;line-height:1.2;transition:background .15s}
  .x:hover{background:#3b2957;color:#fff}
  .pad{padding:12px}
  button.b{background:#a855f7;color:#ffffff;border:0;border-radius:9px;padding:9px 12px;font-weight:600;font-size:14px;cursor:pointer;transition:background .15s}
  button.b:hover{background:#9333ea}
  button.g{background:#251c33;color:#f3ecfa;border:1px solid #3c2d54}
  button.g:hover{background:#332647}
  input{background:#0f0b15;color:#f3ecfa;border:1px solid #302442;border-radius:9px;padding:9px 10px;font-size:14px;min-width:0;width:100%}
  input:focus{outline:none;border-color:#a855f7}
  .row{display:flex;gap:6px;margin-top:8px}
  .mut{color:#a99bb8;font-size:12px}
  .err{color:#ff6b8b;font-size:12px;min-height:16px;margin-top:6px}
  b.code{letter-spacing:3px;color:#c084fc;font-size:16px}
  #msgs{height:150px;overflow:auto;display:flex;flex-direction:column;gap:5px;padding:4px 0}
  .m{max-width:88%;padding:6px 9px;border-radius:11px;font-size:13px;word-break:break-word}
  .me{align-self:flex-end;background:#a855f7;color:#ffffff}
  .them{align-self:flex-start;background:#251c33;color:#f3ecfa}
  .sys{align-self:center;color:#a99bb8;font-size:11px;background:none}
  .react{position:fixed;right:60px;bottom:120px;font-size:54px;pointer-events:none;animation:up 2s ease-out forwards}
  @keyframes up{from{opacity:1;transform:translateY(0) scale(.6)}to{opacity:0;transform:translateY(-220px) scale(1.4)}}
  .mini{
    width:36px;height:36px;border-radius:999px;
    background:rgba(23,18,31,.88);color:#e9d5ff;
    border:1.5px solid #a855f7;
    box-shadow:0 4px 14px rgba(0,0,0,.55);
    display:flex;align-items:center;justify-content:center;
    font-size:16px;cursor:pointer;opacity:.82;
    transition:opacity .2s,transform .2s,background .2s;
    position:relative;padding:0;
  }
  .mini:hover{opacity:1;background:#251c33;transform:scale(1.08)}
  .mini .dot{
    position:absolute;top:2px;right:2px;width:8px;height:8px;
    border-radius:50%;background:#c084fc;display:none;
  }
  .mini.unread{opacity:1}
  .mini.unread .dot{display:block}
  [hidden]{display:none!important}
</style>
<div class="box" id="panel">
  <div class="top">
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style="flex-shrink:0">
      <circle cx="12" cy="12" r="10" stroke="#a855f7" stroke-width="2"/>
      <path d="M10 8.5L16 12L10 15.5V8.5Z" fill="#c084fc"/>
    </svg>
    <span>SyncDuo</span>
    <button class="x" id="fold" title="Réduire">▾</button>
    <button class="x" id="close" title="Fermer">✕</button>
  </div>

  <div class="pad" id="home">
    <button class="b" id="create" style="width:100%">Créer une salle</button>
    <div class="row"><input id="code" placeholder="Code de la salle" maxlength="5"><button class="b g" id="join">Rejoindre</button></div>
    <div class="err" id="err"></div>
    <div class="mut">Ouvrez la même vidéo chacun de votre côté pour démarrer.</div>
  </div>

  <div class="pad" id="room" hidden>
    <div style="display:flex;align-items:center;gap:8px">
      <span class="mut">Salle</span><b class="code" id="rc"></b>
      <button class="b g" id="copy" style="padding:5px 8px;font-size:12px">Copier</button>
      <button class="b g" id="leave" style="padding:5px 8px;font-size:12px;margin-left:auto">Quitter</button>
    </div>
    <div class="mut" id="status" style="margin-top:4px"></div>
    <div id="msgs"></div>
    <div class="row" style="margin-top:2px">
      <input id="chatIn" placeholder="Message…" autocomplete="off">
      <button class="b" id="send">➤</button>
      <button class="b" id="ping" title="Envoyer un coucou">👋</button>
    </div>
    <div class="err" id="err2"></div>
  </div>
</div>
<button class="mini" id="unfold" title="Déplier SyncDuo" hidden>▴<span class="dot"></span></button>`;

    const $ = id => root.getElementById(id);
    root.querySelectorAll('input').forEach(i =>
      ['keydown', 'keyup', 'keypress'].forEach(k => i.addEventListener(k, e => e.stopPropagation())));

    const api = {
      host, root, $,
      folded: false,
      fold() {
        api.folded = true;
        $('panel').hidden = true;
        $('unfold').hidden = false;
      },
      unfold() {
        api.folded = false;
        $('panel').hidden = false;
        $('unfold').hidden = true;
        $('unfold').classList.remove('unread');
      },
      addMsg(text, cls) {
        const d = document.createElement('div');
        d.className = 'm ' + cls; d.textContent = text;
        $('msgs').appendChild(d); $('msgs').scrollTop = 1e9;
        if (api.folded && cls === 'them') $('unfold').classList.add('unread');
      },
      react() {
        const h = document.createElement('div');
        h.className = 'react'; h.textContent = '👋';
        root.appendChild(h); setTimeout(() => h.remove(), 2000);
      },
      showRoom(code) {
        roomCode = code || roomCode;
        $('home').hidden = true; $('room').hidden = false; $('rc').textContent = roomCode;
      },
      showHome() { $('home').hidden = false; $('room').hidden = true; },
      setStatus(s) {
        $('status').textContent =
          s === 'connected' ? 'Connecté ✅' :
          s === 'waiting' ? 'En attente de ton/ta partenaire…' :
          s === 'closed' ? 'Partenaire déconnecté(e)' : 'Connexion…';
      }
    };

    $('fold').addEventListener('pointerdown', e => { e.stopPropagation(); api.fold(); }, true);
    $('unfold').addEventListener('pointerdown', e => { e.stopPropagation(); api.unfold(); }, true);
    $('close').addEventListener('pointerdown', e => { e.stopPropagation(); host.style.display = 'none'; }, true);
    $('create').addEventListener('pointerdown', e => {
      e.stopPropagation();
      $('err').textContent = 'Création...';
      bg({ type: 'create' }, res => {
        if (res && res.ok === false) $('err').textContent = 'Erreur : ' + (res.error || 'création impossible');
      });
    }, true);
    $('join').addEventListener('pointerdown', e => {
      e.stopPropagation();
      $('err').textContent = 'Connexion...';
      bg({ type: 'join', code: $('code').value }, res => {
        if (res && res.ok === false) $('err').textContent = 'Erreur : ' + (res.error || 'connexion impossible');
      });
    }, true);
    $('code').addEventListener('keydown', e => { if (e.key === 'Enter') $('join').dispatchEvent(new Event('pointerdown')); });
    $('copy').addEventListener('pointerdown', e => {
      e.stopPropagation();
      navigator.clipboard.writeText(roomCode).then(() => { $('copy').textContent = 'Copié ✓'; setTimeout(() => $('copy').textContent = 'Copier', 1500); }).catch(() => {});
    }, true);
    $('leave').addEventListener('pointerdown', e => { e.stopPropagation(); bg({ type: 'leave' }); connected = false; api.showHome(); }, true);
    $('ping').addEventListener('pointerdown', e => { e.stopPropagation(); api.react(); net({ t: 'ping' }); }, true);
    const sendChat = () => {
      const v = $('chatIn').value.trim();
      if (!v) return;
      api.addMsg(v, 'me'); net({ t: 'chat', text: v }); $('chatIn').value = '';
    };
    $('send').addEventListener('pointerdown', e => { e.stopPropagation(); sendChat(); }, true);
    $('chatIn').addEventListener('keydown', e => { if (e.key === 'Enter') sendChat(); });

    document.documentElement.appendChild(host);
    return api;
  }

  function ensureUI() {
    if (!TOP) return null;
    if (!ui) ui = buildUI();
    ui.host.style.display = '';
    return ui;
  }

  document.addEventListener('fullscreenchange', () => {
    if (!ui) return;
    (document.fullscreenElement || document.documentElement).appendChild(ui.host);
  });

  chrome.runtime.onMessage.addListener(m => {
    if (m.target !== 'content') return;

    if (m.type === 'toggle') {
      if (!TOP) return;
      if (ui && ui.host.style.display !== 'none' && !ui.folded) ui.host.style.display = 'none';
      else { ensureUI().unfold(); }
      return;
    }
    if (m.type !== 'net-in') return;

    if (m.kind === 'status') {
      connected = m.status === 'connected';
      isHost = !!m.host;
      roomCode = m.code || roomCode;
      if (connected && isHost) sendState();
      const u = ensureUI();
      if (u) {
        u.showRoom(m.code);
        u.setStatus(m.status);
        if (connected) u.addMsg('Ton/ta partenaire a rejoint la salle', 'sys');
        else if (m.status === 'closed') u.addMsg('Partenaire déconnecté(e)', 'sys');
      }
    } else if (m.kind === 'error') {
      const u = ensureUI();
      if (u) { u.$('err').textContent = m.text; u.$('err2').textContent = m.text; }
    } else if (m.kind === 'data') {
      const d = m.msg || {};
      if (d.t === 'chat') { if (ui) ui.addMsg(String(d.text), 'them'); }
      else if (d.t === 'ping') { if (ui) { ui.react(); ui.addMsg('👋 Ton/ta partenaire te fait un coucou !', 'sys'); } }
      else applyRemote(d);
    }
  });

  if (TOP) ensureUI();

  try {
    chrome.runtime.sendMessage({ target: 'bg', type: 'hello' }).then(st => {
      if (!st || !st.code) return;
      connected = st.status === 'connected';
      isHost = !!st.host;
      roomCode = st.code;
      if (TOP) {
        const u = ensureUI();
        u.showRoom(st.code); u.setStatus(st.status);
      }
    }).catch(() => {});
  } catch (e) {}
})();
