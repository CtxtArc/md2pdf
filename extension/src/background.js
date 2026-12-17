// md2pdf browser extension — background: talks to md2pdf's native messaging host for the content script.
const api = globalThis.browser ?? globalThis.chrome;
const HOST = "io.github.ctxtarc.md2pdf";

api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || msg.type !== "native" || !sender.tab) return false;
  api.runtime.sendNativeMessage(HOST, msg.payload).then(
    reply => sendResponse({ ok: true, reply }),
    err => sendResponse({ ok: false, error: String((err && err.message) || err) }),
  );
  return true;                                   // answer asynchronously
});

api.action.onClicked.addListener(() => api.runtime.openOptionsPage());
