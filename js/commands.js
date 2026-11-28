"use strict";
/* ============================================================
   KIRA – Schnellbefehle ohne KI (sofort, kostenlos)
   ============================================================ */

const NUMS = { ein: 1, eine: 1, einen: 1, einer: 1, eins: 1, zwei: 2, drei: 3, vier: 4, funf: 5, fuenf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10,
  elf: 11, zwolf: 12, zwoelf: 12, dreizehn: 13, vierzehn: 14, funfzehn: 15, fuenfzehn: 15, zwanzig: 20, funfundzwanzig: 25, dreissig: 30, dreißig: 30,
  vierzig: 40, funfzig: 50, sechzig: 60, neunzig: 90 };
function numOf(w) { if (w == null) return NaN; const n = parseFloat(String(w).replace(",", ".")); return isNaN(n) ? (NUMS[w] != null ? NUMS[w] : NaN) : n; }

/* Dauer aus einem normalisierten Satz lesen → Minuten */
function parseDuration(t) {
  if (/\bdreiviertel ?stunde\b/.test(t)) return 45;
  if (/\bviertel ?stunde\b/.test(t)) return 15;
  if (/\b(eine )?halbe stunde\b/.test(t)) return 30;
  if (/\banderthalb stunden?\b/.test(t)) return 90;
  let total = 0, found = false;
  const re = /(\d+(?:[.,]\d+)?|[a-zß]+)(?: (und )?(ein)?halb)? (stunden?|std|minuten?|min|sekunden?|sek)\b/g;
  let m;
  while ((m = re.exec(t))) {
    let n = numOf(m[1]); if (isNaN(n)) continue;
    if (m[3] || m[2]) n += 0.5;
    const u = m[4];
    total += u.startsWith("st") ? n * 60 : u.startsWith("se") ? n / 60 : n;
    found = true;
  }
  return found ? total : null;
}

function localReply(userText, answer, extraNode) {
  newGroup();
  add("user", userText);
  if (extraNode) addEl(extraNode);
  if (answer) add("assistant", answer);
  addEl(el("div", "meta", "⚡ Schnellbefehl · ohne KI · $0"));
  recordLocal();
  return speak(answer).then(() => setStatus(idleStatus()));
}

async function tryLocalCommand(text) {
  if (!S.localCommands) return false;
  const t = norm(text).replace(/^(hey |hallo |ok |okay )?(kira |bitte )?/, "").replace(/\s+bitte$/, "").trim();

  /* --- Timer --- */
  if (/\b(timer|eieruhr|kurzzeitwecker)\b/.test(t)) {
    if (/\b(stopp|stop|aus|beenden|beende|losch|losche|abbrechen|weg|stoppen)\b/.test(t) && !parseDuration(t)) {
      const m = t.match(/(?:fur|fuer|von) (?:die |den |das )?([a-zß ]+?)(?: timer)?$/);
      const r = toolTimer({ action: "cancel", label: m ? m[1] : "" });
      localReply(text, r.beendet ? (r.beendet === 1 ? "Timer beendet." : r.beendet + " Timer beendet.") : "Es läuft gerade kein passender Timer.");
      return true;
    }
    if (/\bwie (lange|viel zeit)\b/.test(t)) {
      const list = [...timers.values()].filter(x => !x.done);
      localReply(text, list.length ? list.map(x => x.label + ": noch " + spokenTime(Math.ceil((x.end - Date.now()) / 1000))).join(". ") + "." : "Es läuft gerade kein Timer.");
      return true;
    }
    const min = parseDuration(t);
    if (min && min > 0 && min <= 24 * 60) {
      const lm = text.match(/\b(?:für|fuer|fur)\s+(?:die|den|das)?\s*([\p{L} -]+?)[.!?]?$/u);
      let label = lm ? lm[1].trim() : "Timer";
      if (/^\d|minute|stunde|sekunde/i.test(label)) label = "Timer";
      label = label.charAt(0).toUpperCase() + label.slice(1);
      addTimer(min, label);
      localReply(text, "Timer " + (label !== "Timer" ? "für " + label + " " : "") + "läuft: " + spokenTime(Math.round(min * 60)) + ".");
      return true;
    }
  }

  /* --- Einkaufsliste --- */
  if (/(einkaufsliste|einkaufszettel|\bliste\b)/.test(t)) {
    if (/^(was steht auf|lies|lies mir|was ist auf|zeig|zeige|was mussen wir|was brauchen wir)/.test(t)) {
      const open = shop.filter(i => !i.done).map(i => i.text);
      openDrawer("shop");
      localReply(text, open.length ? "Auf der Einkaufsliste stehen " + open.length + " Sachen: " + open.join(", ") + "." : "Die Einkaufsliste ist leer.");
      return true;
    }
    const m = text.trim().match(/^(?:hey |ok |okay )?(?:kira,? )?(?:bitte )?(?:setz|setze|schreib|schreibe|füg|füge|fueg|pack|packe|tu|notier|notiere|nimm|gib)\s+(.+?)\s+(?:auf|zur|in|zu)\s+(?:die|der|den|meine|unsere|unserer)?\s*(?:einkaufsliste|einkaufszettel|liste)(?:\s+(?:hinzu|dazu|drauf))?(?:\s+bitte)?[.!]?$/i)
         || text.trim().match(/^(?:hey |ok )?(?:kira,? )?(.+?)\s+(?:auf|zur)\s+(?:die\s+)?(?:einkaufsliste|einkaufszettel)(?:\s+bitte)?[.!]?$/i);
    if (m && !/zutaten|alles|alle |wochenplan|rezept|was wir|für |fuer /i.test(m[1])) {
      const items = m[1].replace(/^(noch|bitte|mal)\s+/i, "").split(/\s*,\s*|\s+und\s+|\s+sowie\s+/i).map(x => x.trim()).filter(Boolean)
        .map(x => x.charAt(0).toUpperCase() + x.slice(1));
      if (items.length && items.every(x => x.split(/\s+/).length <= 5)) {
        const added = shopAdd(items);
        localReply(text, added.length ? (added.length === 1 ? added[0] + " steht" : added.join(", ") + " stehen") + " jetzt auf der Einkaufsliste." : "Das steht schon auf der Liste.");
        return true;
      }
    }
  }

  /* --- Wetter --- */
  const w = t.match(/^(?:wie (?:ist|wird) das wetter|wetter|wie warm (?:ist|wird) es|wie kalt (?:ist|wird) es|regnet es|wird es regnen)(?: (heute|morgen|ubermorgen|uebermorgen|jetzt|gerade|draussen))?(?: (?:in|fur) ([a-z .-]+?))?(?: (heute|morgen|ubermorgen|uebermorgen))?$/);
  if (w) {
    const when = w[1] || w[3] || "heute";
    const placeM = text.match(/\b(?:in|für)\s+([\p{L} .-]+?)\s*(?:heute|morgen|übermorgen)?[?!.]?$/u);
    const place = placeM ? placeM[1].trim() : "";
    setStatus("Hole das Wetter …");
    let data;
    try { data = await fetchWeather(place || S.location, 4); } catch (e) { return false; }
    const di = when.startsWith("morgen") ? 1 : /uber|ueber/.test(when) ? 2 : 0;
    const node = weatherCard(data);
    const [, descNow] = wmo(data.current.weather_code);
    const [, descDay] = wmo(data.daily.weather_code[di]);
    const max = Math.round(data.daily.temperature_2m_max[di]), min = Math.round(data.daily.temperature_2m_min[di]);
    const rp = data.daily.precipitation_probability_max ? data.daily.precipitation_probability_max[di] : null;
    let ans;
    if (di === 0) ans = "Jetzt in " + data.shortName + " " + Math.round(data.current.temperature_2m) + " Grad, " + descNow + ". Heute zwischen " + min + " und " + max + " Grad" + (rp != null ? ", Regenwahrscheinlichkeit " + rp + " Prozent." : ".");
    else ans = (di === 1 ? "Morgen" : "Übermorgen") + " in " + data.shortName + ": " + descDay + ", zwischen " + min + " und " + max + " Grad" + (rp != null ? ", Regenwahrscheinlichkeit " + rp + " Prozent." : ".");
    localReply(text, ans, node);
    return true;
  }

  /* --- Radio --- */
  if (/^(radio|musik) (aus|stopp|stop|beenden|ausschalten|ausmachen)$|^(stopp|stop|beende) (das |die )?(radio|musik)$|^mach (das radio|die musik) aus$/.test(t)) {
    radioStop(); localReply(text, "Radio ist aus."); return true;
  }
  if (radioNow && /^(radio |musik |mach |etwas |ein bisschen |bitte )*(lauter|leiser)( bitte)?$/.test(t)) {
    const v = radioVolume(/lauter/.test(t) ? 0.15 : -0.15); localReply(text, "Lautstärke " + v + " Prozent."); return true;
  }
  const rm = t.match(/^(?:spiel|spiele|mach|starte|schalt|schalte|dreh)(?: mir)?(?: (?:das|den|die))? ?(?:radio|sender|musik)?(?: (.+?))?(?: (?:an|ein|auf))?$/);
  if (rm && (/(radio|sender)/.test(t) || (rm[1] && findPreset(rm[1])))) {
    const r = await radioPlay(rm[1] || "");
    localReply(text, r.ok ? r.sender + " läuft." : r.fehler); return true;
  }
  if (/^(radio|radio an|radio ein|musik an)$/.test(t)) { const r = await radioPlay(""); localReply(text, r.ok ? r.sender + " läuft." : r.fehler); return true; }

  /* --- Briefing --- */
  if (/^(guten morgen|morgen|briefing|morgenbriefing|tagesuberblick|tagesubersicht|was steht heute an|was gibts heute|was gibt es heute)$/.test(t)) {
    runBriefing("manual"); recordLocal(); return true;
  }

  /* --- Familienkalender --- */
  const cm = t.match(/^(?:was steht|welche termine (?:haben wir|habe ich|hab ich|gibt es|gibts)|termine)\s*(heute|morgen|ubermorgen)?\s*(?:im kalender\s*)?(an|los|vor)?$/);
  if (calReady() && cm && (cm[1] || /^termine/.test(t) || /kalender/.test(t))) {
    const day = cm[1] || "heute", iso = resolveDate(day);
    await calLoad(Date.now() - calEvents.at > 120000);
    const c = calSpoken(iso);
    localReply(text, c ? (day === "heute" ? "Heute" : day === "morgen" ? "Morgen" : "Übermorgen") + ": " + c + "." : "Für " + day + " steht nichts im Familienkalender.");
    return true;
  }

  /* --- Pinnwand --- */
  if (/^(was steht auf der pinnwand|pinnwand( vorlesen)?|gibt es (neue )?nachrichten|neue nachrichten|habe ich nachrichten|hab ich nachrichten)$/.test(t)) {
    const on = openNotes();
    localReply(text, on.length ? on.slice(0, 5).map(n => (n.from ? "Von " + n.from : "") + (n.to && n.to !== "alle" ? (n.from ? " an " : "An ") + n.to : "") + (n.from || (n.to && n.to !== "alle") ? ": " : "") + n.text).join(". ") + "." : "Auf der Pinnwand ist nichts Neues.");
    return true;
  }

  /* --- Uhrzeit & Datum --- */
  if (/^(wie spat ist es|wie viel uhr ist es|wieviel uhr ist es|uhrzeit)$/.test(t)) {
    localReply(text, "Es ist " + new Date().toLocaleTimeString("de-AT", { hour: "2-digit", minute: "2-digit" }) + " Uhr."); return true;
  }
  if (/^(welcher tag ist heute|welches datum (ist|haben wir) heute|der wievielte ist heute|welchen tag haben wir)$/.test(t)) {
    localReply(text, "Heute ist " + new Date().toLocaleDateString("de-AT", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) + "."); return true;
  }

  /* --- Rezeptbuch öffnen --- */
  const r = t.match(/^(?:offne|oeffne|zeig|zeige|starte|koch(?:en wir)?|mach) (?:mir )?(?:das |mein |unser )?(?:rezept|lieblingsrezept) (?:fur |fuer |von )?(.+)$/);
  if (r) { const fav = bookFind(r[1]); if (fav) { bookOpen(fav); localReply(text, "Ich öffne " + fav.title + ".").then(sayStep); return true; } }

  return false;
}

function spokenTime(sec) {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60, parts = [];
  if (h) parts.push(h + (h === 1 ? " Stunde" : " Stunden"));
  if (m) parts.push(m + (m === 1 ? " Minute" : " Minuten"));
  if (s && !h) parts.push(s + (s === 1 ? " Sekunde" : " Sekunden"));
  return parts.join(" und ") || "0 Sekunden";
}
