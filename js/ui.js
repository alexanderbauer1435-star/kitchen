"use strict";
/* ============================================================
   KIRA – Oberflächen-Helfer
   ============================================================ */

const $ = id => document.getElementById(id);
const chatInner = $("chatInner"), chatBox = $("chat");

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
/* Jede Frage + Antwort bildet eine Gruppe – die Großanzeige zeigt nur die letzte */
let curGroup = null;
function newGroup() { document.body.classList.remove("at-home"); curGroup = el("div", "turn"); chatInner.appendChild(curGroup); return curGroup; }
function group() { if (!curGroup || !curGroup.isConnected) newGroup(); return curGroup; }
function add(type, text) { const d = el("div", "msg " + type, text); group().appendChild(d); scrollDown(); return d; }
function addEl(node) { group().appendChild(node); scrollDown(); return node; }
function addSystem(text) { newGroup(); return add("system", text); }
function scrollDown() {
  requestAnimationFrame(() => {
    const g = curGroup && curGroup.isConnected ? curGroup : null;
    if (document.body.classList.contains("bigview") && g && !g.classList.contains("home")) {
      // Anfang der aktuellen Antwort zeigen – Rest bleibt per Wischen erreichbar
      chatBox.scrollTop += g.getBoundingClientRect().top - chatBox.getBoundingClientRect().top - 12;
    } else chatBox.scrollTop = chatBox.scrollHeight;
  });
}
function setStatus(t) { $("status").textContent = t; }
function setPartial(t) { $("partial").textContent = t || ""; const r = $("rPartial"); if (r) r.textContent = t || ""; }
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* Letzte Bedienung (für den Ruhemodus) */
let lastActivity = Date.now();
function activity() { lastActivity = Date.now(); }

/* ---------------- Dialog ---------------- */
let dlgResolve = null;
function dialog(title, bodyNodes, buttons) {
  return new Promise(resolve => {
    if (dlgResolve) dlgResolve(null);
    dlgResolve = resolve;
    $("dlgTitle").textContent = title;
    const body = $("dlgBody"); body.innerHTML = "";
    (bodyNodes || []).forEach(n => body.appendChild(typeof n === "string" ? el("p", "note", n) : n));
    const bar = $("dlgButtons"); bar.innerHTML = "";
    buttons.forEach(b => {
      const btn = el("button", "btn" + (b.primary ? " primary" : "") + (b.danger ? " danger" : ""), b.label);
      btn.addEventListener("click", () => closeDialog(typeof b.value === "function" ? b.value() : b.value));
      bar.appendChild(btn);
    });
    $("dialog").classList.add("open");
    const inp = body.querySelector("input"); if (inp) setTimeout(() => inp.focus(), 50);
  });
}
function closeDialog(v) { $("dialog").classList.remove("open"); const r = dlgResolve; dlgResolve = null; if (r) r(v); }
$("dialog").addEventListener("click", e => { if (e.target.id === "dialog") closeDialog(null); });

function confirmDialog(title, text, okLabel) {
  return dialog(title, [text], [{ label: "Abbrechen", value: false }, { label: okLabel || "OK", value: true, primary: true }]);
}
function infoDialog(title, nodes) { return dialog(title, nodes, [{ label: "Schließen", value: true, primary: true }]); }

/* PIN-Abfrage: true wenn kein PIN gesetzt oder richtig eingegeben */
async function requirePin(reason) {
  if (!S.pin) return true;
  const inp = el("input", "pin-input"); inp.type = "password"; inp.inputMode = "numeric"; inp.maxLength = 8; inp.autocomplete = "off";
  const wrap = el("div", "field"); wrap.appendChild(inp);
  inp.addEventListener("keydown", e => { if (e.key === "Enter") closeDialog(inp.value); });
  const v = await dialog("🔒 Eltern-PIN", [reason || "Bitte PIN eingeben.", wrap], [{ label: "Abbrechen", value: null }, { label: "OK", value: () => inp.value, primary: true }]);
  if (v == null) return false;
  if (v === S.pin) return true;
  await infoDialog("Falsche PIN", ["Die PIN war nicht richtig."]);
  return false;
}

/* QR-Code (UTF-8) als SVG */
function qrNode(text) {
  const wrap = el("div");
  try {
    qrcode.stringToBytes = qrcode.stringToBytesFuncs["UTF-8"];
    const qr = qrcode(0, "M"); qr.addData(text); qr.make();
    wrap.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
  } catch (e) {
    wrap.appendChild(el("p", "note", "Die Liste ist zu lang für einen QR-Code. Bitte „Teilen“ verwenden."));
  }
  return wrap;
}

/* Gemeinsame lokale Datenbank (Fotos, Sprach-Cache) */
let kiraDbP = null;
function kiraDb() {
  if (!kiraDbP) kiraDbP = new Promise((res, rej) => {
    const r = indexedDB.open("kira", 2);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains("photos")) db.createObjectStore("photos", { autoIncrement: true });
      if (!db.objectStoreNames.contains("tts")) db.createObjectStore("tts", { keyPath: "k" });
    };
    r.onsuccess = () => res(r.result); r.onerror = () => { kiraDbP = null; rej(r.error); };
  });
  return kiraDbP;
}
function idbReq(storeName, mode, fn) {
  return kiraDb().then(db => new Promise((res, rej) => {
    const tx = db.transaction(storeName, mode), req = fn(tx.objectStore(storeName));
    tx.oncomplete = () => res(req && req.result !== undefined ? req.result : undefined);
    tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error);
  }));
}
/* Datei herunterladen (z. B. Sicherung) */
function downloadFile(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type: type || "application/json" }));
  const a = el("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
