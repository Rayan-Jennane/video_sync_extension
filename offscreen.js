// Gère la connexion directe (WebRTC via PeerJS) entre les deux partenaires.
// Tourne dans un document "offscreen" : pas soumis aux règles de sécurité (CSP) des sites de streaming.
let peer = null, conn = null, isHost = false, code = '';

const out = m => chrome.runtime.sendMessage({ target: 'bg', type: 'net-in', ...m }).catch(() => {});
const status = s => out({ kind: 'status', status: s, code, host: isHost });

function newCode() {
  const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 5 }, () => c[Math.floor(Math.random() * c.length)]).join('');
}

function leave() {
  try { if (conn) conn.close(); } catch (e) {}
  try { if (peer) peer.destroy(); } catch (e) {}
  peer = conn = null; code = ''; isHost = false;
}

function createRoom() {
  leave();
  isHost = true; code = newCode();
  peer = new Peer('syncduo-' + code);
  peer.on('open', () => status('waiting'));
  peer.on('connection', c => {
    if (conn && conn.open) { c.close(); return; }
    setupConn(c);
  });
  peer.on('error', e => {
    if (e.type === 'unavailable-id') { createRoom(); return; }
    out({ kind: 'error', text: 'Erreur réseau : ' + e.type });
  });
}

function joinRoom(c) {
  leave();
  isHost = false; code = String(c || '').toUpperCase().trim();
  if (code.length < 4) { out({ kind: 'error', text: 'Code invalide' }); return; }
  peer = new Peer();
  peer.on('open', () => setupConn(peer.connect('syncduo-' + code, { reliable: true })));
  peer.on('error', e => {
    out({ kind: 'error', text: e.type === 'peer-unavailable' ? 'Salle introuvable' : 'Erreur réseau : ' + e.type });
    status('closed');
  });
}

function setupConn(c) {
  conn = c;
  c.on('open', () => status('connected'));
  c.on('data', msg => out({ kind: 'data', msg }));
  c.on('close', () => {
    conn = null;
    status(isHost ? 'waiting' : 'closed');
  });
}

chrome.runtime.onMessage.addListener((m, _sender, sendResponse) => {
  if (!m || m.target !== 'offscreen') return;
  if (m.type === 'ping') {
    sendResponse({ ok: true });
    return;
  }
  if (m.type === 'create') createRoom();
  else if (m.type === 'join') joinRoom(m.code);
  else if (m.type === 'send') { if (conn && conn.open) conn.send(m.msg); }
  else if (m.type === 'leave') leave();
});
