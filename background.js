// Relais entre l'onglet (content.js) et le document offscreen (réseau).

let creatingOffscreen = null;

async function ensureOffscreen() {
  const ctx = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
  if (ctx.length === 0) {
    if (!creatingOffscreen) {
      creatingOffscreen = chrome.offscreen.createDocument({
        url: 'offscreen.html',
        reasons: ['WEB_RTC'],
        justification: 'Connexion directe entre les deux partenaires pour synchroniser la vidéo.'
      }).finally(() => {
        creatingOffscreen = null;
      });
    }
    await creatingOffscreen;
  }

  for (let i = 0; i < 40; i++) {
    try {
      const pong = await chrome.runtime.sendMessage({ target: 'offscreen', type: 'ping' });
      if (pong && pong.ok) return;
    } catch (_) {}
    await new Promise(r => setTimeout(r, 50));
  }
}

const getState = async () => (await chrome.storage.session.get('syncduo')).syncduo || {};
const setState = async patch => chrome.storage.session.set({ syncduo: { ...(await getState()), ...patch } });
const toTab = (tabId, msg) => chrome.tabs.sendMessage(tabId, { ...msg, target: 'content' }).catch(() => {});

chrome.runtime.onMessage.addListener((m, sender, sendResponse) => {
  if (!m || m.target !== 'bg') return;

  if (m.type === 'hello') {
    getState()
      .then(st => sendResponse(sender.tab && st.tabId === sender.tab.id ? st : null))
      .catch(() => sendResponse(null));
    return true;
  }

  if (m.type === 'create' || m.type === 'join') {
    const tabId = sender.tab && sender.tab.id;
    if (!tabId) {
      sendResponse({ ok: false, error: 'Onglet introuvable' });
      return true;
    }

    (async () => {
      try {
        await chrome.storage.session.set({ syncduo: { tabId } });
        await ensureOffscreen();
        chrome.runtime.sendMessage({ ...m, target: 'offscreen' }).catch(() => {});
        sendResponse({ ok: true });
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || 'Erreur offscreen' });
      }
    })();
    return true;
  }

  (async () => {
    try {
      if (m.type === 'leave') {
        chrome.runtime.sendMessage({ target: 'offscreen', type: 'leave' }).catch(() => {});
        await chrome.storage.session.set({ syncduo: {} });
      } else if (m.type === 'net-out') {
        chrome.runtime.sendMessage({ target: 'offscreen', type: 'send', msg: m.msg }).catch(() => {});
      } else if (m.type === 'net-in') {
        if (m.kind === 'status') await setState({ status: m.status, code: m.code, host: m.host });
        const st = await getState();
        if (st.tabId) toTab(st.tabId, m);
      } else if (m.type === 'local' && sender.tab && sender.tab.id) {
        toTab(sender.tab.id, m);
      }
    } catch (_) {}
  })();
});

chrome.action.onClicked.addListener(tab => {
  if (tab && tab.id) toTab(tab.id, { type: 'toggle' });
});

chrome.tabs.onRemoved.addListener(async tabId => {
  const st = await getState();
  if (st.tabId === tabId) {
    chrome.runtime.sendMessage({ target: 'offscreen', type: 'leave' }).catch(() => {});
    await chrome.storage.session.set({ syncduo: {} });
  }
});
