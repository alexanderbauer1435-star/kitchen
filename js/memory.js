"use strict";
/* ============================================================
   KIRA – Familiengedächtnis
   „Merk dir, Lena hat dienstags Turnen“ – KIRA nutzt das Wissen in
   späteren Gesprächen. Wird wie die Listen über den eigenen Server mit
   den Handys abgeglichen. Private Einträge sehen nur Erwachsene.
   ============================================================ */

let memory = store.get("memory", []);   // { id, text, about ("familie" | Personen-ID), private, by, ts }
function memSave() {
  memory = memory.slice(-300);
  store.set("memory", memory); renderMemory();
  if (typeof markDirty === "function") markDirty("memory");
}
function memAboutName(a) { if (!a || a === "familie") return "Familie"; const m = memberById(a); return m ? m.name : a; }
function memVisible(p) { p = p || profile(); return memory.filter(m => !(m.private && p.kid)); }

/* Für den System-Prompt (ändert sich selten → bleibt im Prompt-Cache) */
function memoryPromptBlock(p) {
  const list = memVisible(p).slice(-80);
  if (!list.length) return "";
  return "\n\nFamiliengedächtnis (hat dir die Familie zum Merken gesagt – nutze es, wenn es zur Frage passt, ohne es ständig zu erwähnen):\n" +
    list.map(m => "- " + (m.about && m.about !== "familie" ? memAboutName(m.about) + ": " : "") + m.text + (m.private ? " (privat)" : "")).join("\n");
}

const T_MEMORY = { name: "memory",
  description: "Familiengedächtnis. save: bei „Merk dir …“ – text = die Information kurz und eindeutig in eigenen Worten (z. B. „Lena hat dienstags um 15 Uhr Turnen“), about = Name der Person oder 'familie', private = true nur wenn ausdrücklich geheim/nur für Erwachsene. forget: bei „Vergiss …“ – text = Teil des Eintrags oder id. list: „Was weißt du über …?“ (about optional). Nicht für Termine (calendar/reminder), Einkauf oder Rezepte.",
  input_schema: { type: "object", properties: {
    action: { type: "string", enum: ["save", "forget", "list"] }, text: { type: "string" }, about: { type: "string" }, private: { type: "boolean" }, id: { type: "string" } },
    required: ["action"] } };

function toolMemory(input) {
  const p = profile(), sp = speakerInfo(), by = sp.known ? (memberById(sp.id) || {}).name : "";
  const a = input.action;
  if (a === "save") {
    const text = String(input.text || "").trim().slice(0, 300);
    if (!text) return { fehler: "text fehlt" };
    const m = input.about && norm(input.about) !== "familie" ? findMemberByName(input.about) : null;
    const about = m ? m.id : "familie";
    const dup = memory.find(x => norm(x.text) === norm(text));
    if (dup) { dup.ts = Date.now(); memSave(); return { ok: true, schon_bekannt: true }; }
    memory.push({ id: shopId(), text, about, private: !!input.private && !p.kid, by, ts: Date.now() });
    memSave();
    return { ok: true, gemerkt: text, zu: memAboutName(about) };
  }
  if (a === "forget") {
    const q = norm(input.text || "");
    const hits = memory.filter(x => x.id === input.id || (q && norm(x.text).includes(q)));
    if (!hits.length) return { fehler: "Nichts Passendes gefunden", eintraege: memVisible(p).slice(-20).map(x => ({ id: x.id, text: x.text })) };
    // Kinder dürfen nur eigene Einträge oder solche über sich löschen
    const allowed = hits.filter(x => !p.kid || (!x.private && (x.about === p.id || (by && x.by === by))));
    if (!allowed.length) return { fehler: "Das dürfen nur Erwachsene löschen." };
    memory = memory.filter(x => !allowed.includes(x)); memSave();
    return { ok: true, vergessen: allowed.map(x => x.text) };
  }
  const about = input.about ? findMemberByName(input.about) : null;
  const list = memVisible(p).filter(x => !about || x.about === about.id);
  return { eintraege: list.slice(-40).map(x => ({ id: x.id, zu: memAboutName(x.about), text: x.text, privat: x.private || undefined })), anzahl: list.length };
}

/* ---------------- Einstellungen: Gedächtnis ansehen und bearbeiten ---------------- */
function renderMemory() {
  const box = $("memoryList"); if (!box) return;
  box.innerHTML = "";
  if (!memory.length) { box.appendChild(el("p", "note", "Noch nichts gemerkt. Sag z. B. „Kira, merk dir: Max mag keine Pilze“.")); return; }
  const groups = {};
  memory.forEach(m => (groups[m.about || "familie"] = groups[m.about || "familie"] || []).push(m));
  Object.keys(groups).sort((a, b) => (a === "familie" ? -1 : b === "familie" ? 1 : memAboutName(a).localeCompare(memAboutName(b)))).forEach(k => {
    box.appendChild(el("h4", null, memAboutName(k)));
    groups[k].forEach(m => {
      const r = el("div", "mem-item");
      r.append(el("span", "t", (m.private ? "🔒 " : "") + m.text + (m.by ? " · von " + m.by : "")));
      const x = el("button", "mini", "✕"); x.title = "Vergessen";
      x.addEventListener("click", () => { memory = memory.filter(q => q !== m); memSave(); });
      r.appendChild(x); box.appendChild(r);
    });
  });
}
function fillMemoryAbout() {
  const sel = $("memAbout"); if (!sel) return;
  sel.innerHTML = "";
  [["familie", "👨‍👩‍👧 Familie"]].concat(members().map(m => [m.id, m.emoji + " " + m.name])).forEach(([v, t]) => { const o = el("option", null, t); o.value = v; sel.appendChild(o); });
}
$("memAdd").addEventListener("click", () => {
  const t = $("memText").value.trim(); if (!t) return;
  memory.push({ id: shopId(), text: t.slice(0, 300), about: $("memAbout").value || "familie", private: $("memPrivate").checked, by: "", ts: Date.now() });
  $("memText").value = ""; $("memPrivate").checked = false; memSave();
});
