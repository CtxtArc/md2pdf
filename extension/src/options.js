// md2pdf browser extension — options page
const api = globalThis.browser ?? globalThis.chrome;
const HOST = "io.github.ctxtarc.md2pdf";
const KEYS = ["theme", "paper", "toc", "number_sections", "cover"];
const $ = id => document.getElementById(id);
const isFirefox = typeof browser !== "undefined" && navigator.userAgent.includes("Firefox");

async function load() {
  const { defaults = {}, open_after = false } = await api.storage.sync.get({ defaults: {}, open_after: false });
  for (const k of KEYS) {
    const el = $(k);
    if (el.type === "checkbox") el.checked = !!defaults[k]; else if (defaults[k]) el.value = defaults[k];
    el.onchange = save;
  }
  $("open_after").checked = !!open_after;
  $("open_after").onchange = save;
}

async function save() {
  const defaults = {};
  for (const k of KEYS) { const el = $(k); defaults[k] = el.type === "checkbox" ? el.checked : el.value; }
  await api.storage.sync.set({ defaults, open_after: $("open_after").checked });
  $("saved").textContent = "Saved. Reload open Markdown tabs to apply.";
}

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function line(id, ok, html) { $(id).innerHTML = (ok ? '<span class="ok">✓</span> ' : '<span class="warn">!</span> ') + html; }

async function access() {
  // local files
  if (api.extension && api.extension.isAllowedFileSchemeAccess) {
    const ok = await api.extension.isAllowedFileSchemeAccess();
    line("st-file", ok, ok ? "Local files: allowed."
      : `Local files: not allowed yet. Open <code>chrome://extensions</code>, md2pdf's <b>Details</b>, and turn on <b>Allow access to file URLs</b>.`);
  } else if (isFirefox) {
    line("st-file", true, `Local files: allowed. If Firefox offers to download <code>.md</code> files instead of showing them,
      add <code>text/plain md markdown</code> to <code>~/.mime.types</code> and restart Firefox.`);
  }
  // web pages (Firefox asks for host permissions separately in Manifest V3)
  const origins = ["*://*/*", "file:///*"];
  const has = await api.permissions.contains({ origins });
  if (has) line("st-hosts", true, "Web pages: raw <code>.md</code> URLs served as text (raw.githubusercontent.com, gists…) are rendered.");
  else {
    line("st-hosts", false, 'Web pages: not allowed yet. <button id="grant">Allow</button>');
    $("grant").onclick = async () => { await api.permissions.request({ origins }); access(); };
  }
}

async function native() {
  try {
    const r = await api.runtime.sendNativeMessage(HOST, { cmd: "ping" });
    if (r && r.ok) line("st-native", true, `Found <b>${esc(r.version)}</b> (themes: ${esc((r.themes || []).join(", "))}).`);
    else throw new Error((r && r.error) || "no answer");
  } catch (e) {
    line("st-native", false, "md2pdf's browser helper isn't installed (or md2pdf is older than 1.2): the Export button stays off.");
  }
}

load(); access(); native();
