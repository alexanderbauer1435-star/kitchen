"use strict";
/* ============================================================
   KIRA – Vorrat (Kühlschrank, Tiefkühler, Vorratsschrank)
   ============================================================ */

const PANTRY_LOC = { kuehlschrank: "🧊 Kühlschrank", tiefkuehler: "❄️ Tiefkühler", vorrat: "🥫 Vorratsschrank" };
let pantry = store.get("pantry", []);   // [{ id, name, qty, location, expires, staple, added }]

function pantrySave() { store.set("pantry", pantry); renderPantry(); renderSide(); renderDashPlan(); if (typeof markDirty === "function") markDirty("pantry"); }
function daysUntil(iso) { if (!iso) return Infinity; return Math.round((new Date(iso + "T12:00") - new Date(todayIso() + "T12:00")) / 864e5); }
function expiryText(iso) {
  const d = daysUntil(iso);
  if (d === Infinity) return "ohne Datum";
  if (d < 0) return "abgelaufen seit " + (-d === 1 ? "gestern" : -d + " Tagen");
  if (d === 0) return "heute"; if (d === 1) return "morgen";
  if (d < 7) return "in " + d + " Tagen";
  return "bis " + new Date(iso + "T12:00").toLocaleDateString("de-AT", { day: "numeric", month: "short" });
}
function pantryExpiring(days) { return pantry.filter(i => daysUntil(i.expires) <= days).sort((a, b) => daysUntil(a.expires) - daysUntil(b.expires)); }
function pantryFind(q) { const n = norm(q); return pantry.filter(i => { const t = norm(i.name); return t === n || t.includes(n) || (n.length > 3 && n.includes(t)); }); }
function normLoc(l) { const n = norm(l || ""); if (/tief|frost|gefrier/.test(n)) return "tiefkuehler"; if (/vorrat|speis|schrank|regal/.test(n)) return "vorrat"; return "kuehlschrank"; }
function normDate(x) { if (!x) return null; const s = String(x).trim(); if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s; const r = resolveDate(s); if (r) return r;
  const m = s.match(/^(\d{1,2})\.(\d{1,2})\.?(\d{2,4})?$/); if (m) { const y = m[3] ? (m[3].length === 2 ? "20" + m[3] : m[3]) : String(new Date().getFullYear()); return y + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0"); } return null; }

function pantryAdd(items) {
  const added = [];
  for (const it of items) {
    const name = String(it.name || "").trim(); if (!name) continue;
    pantry.push({ id: shopId(), name: name.charAt(0).toUpperCase() + name.slice(1), qty: String(it.quantity || it.qty || "").trim(), location: normLoc(it.location), expires: normDate(it.expires), staple: !!it.staple, added: Date.now() });
    added.push(name);
  }
  pantrySave();
  return added;
}
function pantryUse(item) {
  pantry = pantry.filter(i => i !== item);
  let toShop = false;
  if (item.staple && !shop.some(s => !s.done && norm(s.text).includes(norm(item.name)))) { shopAdd([item.name]); toShop = true; }
  pantrySave();
  return toShop;
}

function toolPantry(input) {
  const items = input.items || [];
  switch (input.action) {
    case "add": { const a = pantryAdd(items); return { eingetragen: a }; }
    case "use": case "remove": {
      const done = [], shopped = [];
      items.forEach(it => pantryFind(it.name).slice(0, 1).forEach(p => { if (pantryUse(p)) shopped.push(p.name); done.push(p.name); }));
      return { entfernt: done, auf_einkaufsliste: shopped, nicht_gefunden: items.map(i => i.name).filter(n => !done.some(d => norm(d).includes(norm(n)) || norm(n).includes(norm(d)))) };
    }
    case "expiring": {
      const list = pantryExpiring(Number(input.days) || 3);
      return { laeuft_ab: list.map(i => ({ name: i.name, menge: i.qty || undefined, wann: expiryText(i.expires), ort: PANTRY_LOC[i.location] })) };
    }
    default: return { vorrat: pantry.map(i => ({ name: i.name, menge: i.qty || undefined, ort: PANTRY_LOC[i.location], ablauf: i.expires ? expiryText(i.expires) : undefined, grundvorrat: i.staple || undefined })) };
  }
}

/* ---------------- Anzeige ---------------- */
function renderPantry() {
  const box = $("pantryList"); if (!box) return;
  box.innerHTML = "";
  for (const [loc, label] of Object.entries(PANTRY_LOC)) {
    const list = pantry.filter(i => i.location === loc).sort((a, b) => daysUntil(a.expires) - daysUntil(b.expires) || a.name.localeCompare(b.name));
    if (!list.length) continue;
    box.appendChild(el("h4", "pantry-h", label + " (" + list.length + ")"));
    const ul = el("ul", "plain-list");
    list.forEach(i => {
      const d = daysUntil(i.expires), li = el("li");
      const t = el("span", "t", i.name + (i.qty ? " · " + i.qty : ""));
      if (i.expires) t.appendChild(el("small", "exp " + (d <= 0 ? "bad" : d <= 2 ? "soon" : ""), "⏳ " + expiryText(i.expires)));
      const star = el("button", null, i.staple ? "★" : "☆"); star.title = "Grundvorrat: wenn verbraucht, automatisch auf die Einkaufsliste";
      star.addEventListener("click", () => { i.staple = !i.staple; pantrySave(); });
      const use = el("button", null, "✓"); use.title = "Verbraucht";
      use.addEventListener("click", () => { const s = pantryUse(i); setStatus(i.name + " verbraucht" + (s ? " – steht jetzt auf der Einkaufsliste." : ".")); });
      li.append(t, star, use); ul.appendChild(li);
    });
    box.appendChild(ul);
  }
  $("pantryEmpty").hidden = pantry.length > 0;
  const exp = pantryExpiring(2).length;
  $("pantryCook").textContent = exp ? "🍳 Was koche ich mit dem, was bald abläuft? (" + exp + ")" : "🍳 Was kann ich mit dem Vorrat kochen?";
}
$("pantryAdd").addEventListener("click", () => {
  const n = $("pantryName").value.trim(); if (!n) return;
  pantryAdd([{ name: n, quantity: $("pantryQty").value, location: $("pantryLoc").value, expires: $("pantryDate").value }]);
  $("pantryName").value = ""; $("pantryQty").value = ""; $("pantryName").focus();
});
$("pantryName").addEventListener("keydown", e => { if (e.key === "Enter") $("pantryAdd").click(); });
$("pantryCook").addEventListener("click", () => {
  $("pantry").classList.remove("open");
  handleInput(pantryExpiring(2).length ? "Was muss weg? Schlag mir 2–3 Gerichte vor, mit denen ich die bald ablaufenden Sachen aus dem Vorrat verwerte." : "Was kann ich mit dem kochen, was im Vorrat ist? Schlag 2–3 Gerichte vor.");
});
$("pantryPhoto").addEventListener("click", () => {
  $("pantry").classList.remove("open");
  pendingPhotoPrompt = "Trag die Lebensmittel auf diesem Foto in den Vorrat ein – mit Menge, passendem Ort und Ablaufdatum, wenn lesbar (sonst eine übliche Haltbarkeit schätzen). Sag danach kurz, was du eingetragen hast.";
  unlockAudio(); $("photoInput").click();
});
let pendingPhotoPrompt = null;
