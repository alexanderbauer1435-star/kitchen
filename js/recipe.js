"use strict";
/* ============================================================
   KIRA – Koch-Modus (Schritt für Schritt, Mengen skalieren)
   ============================================================ */

let recipe = null;   // { title, baseServings, servings, ingredients, steps, step }

const NUMWORDS = { ein: 1, eine: 1, einen: 1, eins: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, fuenf: 5, funf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12, zwoelf: 12, zwolf: 12,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 };

function recipeIsOpen() { return !!recipe && $("recipe").classList.contains("open"); }

function toolRecipe(input) {
  const steps = (input.steps || []).map(s => typeof s === "string" ? { text: s } : s).filter(s => s && s.text);
  if (!steps.length) return { fehler: "Keine Schritte angegeben" };
  recipe = {
    title: String(input.title || "Rezept"),
    baseServings: Math.max(1, Number(input.servings) || 4),
    ingredients: (input.ingredients || []).map(i => typeof i === "string" ? { name: i } : i),
    steps, step: 0
  };
  recipe.servings = recipe.baseServings;
  recipe.speakFirst = true;
  $("recipeWrap").hidden = false;
  recipeOpen();
  return { geoeffnet: true, schritte: steps.length, hinweis: "Der Koch-Modus ist offen und liest Schritt 1 gleich selbst vor. Sag nur kurz, dass es losgeht – den Schritt nicht wiederholen." };
}

function recipeOpen() {
  if (!recipe) return;
  $("recipe").classList.add("open");
  renderRecipe();
}
function recipeMinimize() { $("recipe").classList.remove("open"); }
function recipeClose() { recipe = null; $("recipe").classList.remove("open"); $("recipeWrap").hidden = true; }

function fmtAmount(x) {
  if (x == null || isNaN(x)) return "";
  const r = Math.round(x * 100) / 100;
  const frac = { 0.25: "¼", 0.5: "½", 0.75: "¾", 0.33: "⅓", 0.67: "⅔" };
  const whole = Math.floor(r), rest = Math.round((r - whole) * 100) / 100;
  if (frac[rest] && r < 10) return (whole ? whole : "") + frac[rest];
  if (r >= 100) return String(Math.round(r / 5) * 5);
  if (r >= 10) return String(Math.round(r));
  return String(Math.round(r * 10) / 10).replace(".", ",");
}
function scaledIngredients() {
  const f = recipe.servings / recipe.baseServings;
  return recipe.ingredients.map(i => {
    const amt = (i.amount != null && i.amount !== "") ? fmtAmount(Number(i.amount) * f) : "";
    return { qty: [amt, i.unit || ""].join(" ").trim(), name: i.name || "" };
  });
}
function renderRecipe() {
  if (!recipe) return;
  $("rTitle").textContent = "👩‍🍳 " + recipe.title;
  $("rServ").textContent = recipe.servings + (recipe.servings === 1 ? " Portion" : " Portionen");
  const ul = $("rIng"); ul.innerHTML = "";
  scaledIngredients().forEach(i => { const li = el("li"); li.append(el("b", null, i.qty), el("span", null, i.name)); ul.appendChild(li); });
  const s = recipe.steps[recipe.step];
  $("rCount").textContent = "SCHRITT " + (recipe.step + 1) + " VON " + recipe.steps.length;
  $("rText").textContent = s.text;
  $("rProg").style.width = Math.round((recipe.step + 1) / recipe.steps.length * 100) + "%";
  const nx = recipe.steps[recipe.step + 1];
  $("rNextPrev").textContent = nx ? "Als Nächstes: " + nx.text : "🎉 Letzter Schritt – danach: Guten Appetit!";
  $("rPrev").disabled = recipe.step === 0;
  $("rNext").textContent = recipe.step === recipe.steps.length - 1 ? "Fertig ✓" : "Weiter ▶";
  const tb = $("rTimer");
  if (s.timer_minutes > 0) { tb.hidden = false; tb.textContent = "⏲ Timer " + fmtAmount(s.timer_minutes) + " Min. starten"; }
  else tb.hidden = true;
  renderRecipeStar();
}
function sayStep() {
  if (!recipe) return Promise.resolve();
  const s = recipe.steps[recipe.step];
  return speak("Schritt " + (recipe.step + 1) + ". " + s.text + (s.timer_minutes > 0 ? " Sag Timer, wenn ich die Zeit stoppen soll." : ""));
}
function recipeNext() {
  if (!recipe) return;
  if (!recipeIsOpen()) recipeOpen();
  if (recipe.step >= recipe.steps.length - 1) { speak("Fertig! Guten Appetit."); recipeClose(); return; }
  recipe.step++; renderRecipe(); sayStep();
}
function recipePrev() { if (!recipe || recipe.step === 0) return; if (!recipeIsOpen()) recipeOpen(); recipe.step--; renderRecipe(); sayStep(); }
function recipeServings(n) {
  if (!recipe) return;
  recipe.servings = Math.max(1, Math.min(50, n)); renderRecipe();
}
function recipeTimer() {
  const s = recipe && recipe.steps[recipe.step];
  if (!s || !(s.timer_minutes > 0)) { speak("Für diesen Schritt ist keine Zeit angegeben. Sag zum Beispiel: Timer zehn Minuten."); return false; }
  addTimer(s.timer_minutes, recipe.title.slice(0, 18) + " · Schritt " + (recipe.step + 1));
  speak("Timer läuft, " + fmtAmount(s.timer_minutes).replace("½", " einhalb") + " Minuten.");
  return true;
}
function readIngredients() {
  const list = scaledIngredients().map(i => (i.qty ? i.qty + " " : "") + i.name).join(", ");
  speak("Für " + recipe.servings + " Portionen brauchst du: " + list + ".");
}

/* Lokale Sprachbefehle im Koch-Modus – kosten nichts */
function recipeCommand(text) {
  if (!recipe) return false;
  const t = norm(text);
  if (/^(ok |okay |und )?(weiter|nachster|naechster|next|und dann|was jetzt|weiter bitte|nachster schritt)\b/.test(t)) { recipeNext(); return true; }
  if (/^(zuruck|zurueck|vorher|voriger|vorheriger|back)\b/.test(t)) { recipePrev(); return true; }
  if (/^(nochmal|noch mal|wiederhol|wie bitte|was war|repeat)/.test(t)) { sayStep(); return true; }
  const m = t.match(/(?:fur|fuer|auf|for)\s+(\d+|[a-zß]+)\s+(personen|portionen|leute|people|servings)/);
  if (m) { const n = parseInt(m[1], 10) || NUMWORDS[m[1]]; if (n) { recipeServings(n); speak("Alles klar, für " + n + " Portionen."); return true; } }
  if (/^(zutaten|was brauche ich|was brauch ich|ingredients)/.test(t)) { readIngredients(); return true; }
  if (/^(timer|starte den timer|timer starten|stopp die zeit)$/.test(t)) { recipeTimer(); return true; }
  if (/^(rezept )?(beenden|schliessen|schließen|ende|stopp kochen|koch ?modus beenden)$/.test(t)) { recipeClose(); speak("Koch-Modus beendet."); return true; }
  return false;
}

/* Kontext für Claude, wenn während des Kochens gefragt wird */
function recipeContext() {
  if (!recipe) return "";
  const s = recipe.steps[recipe.step];
  return "\nGerade läuft der Koch-Modus für „" + recipe.title + "“ (" + recipe.servings + " Portionen), Schritt " + (recipe.step + 1) + " von " + recipe.steps.length + ": " + s.text;
}

/* Bedienung */
$("rNext").addEventListener("click", () => { activity(); recipeNext(); });
$("rPrev").addEventListener("click", () => { activity(); recipePrev(); });
$("rRepeat").addEventListener("click", () => { activity(); sayStep(); });
$("rLess").addEventListener("click", () => { activity(); recipe && recipeServings(recipe.servings - 1); });
$("rMore").addEventListener("click", () => { activity(); recipe && recipeServings(recipe.servings + 1); });
$("rTimer").addEventListener("click", () => { activity(); unlockAudio(); recipeTimer(); });
$("rMin").addEventListener("click", recipeMinimize);
$("rMic").addEventListener("click", () => { unlockAudio(); activity(); if (listening || micPending) stopListening(); else if (wakeCapture) armCapture(10); else startListening(); });
$("rClose").addEventListener("click", async () => { if (await confirmDialog("Koch-Modus beenden?", "Das Rezept wird geschlossen.", "Beenden")) recipeClose(); });
$("recipeBtn").addEventListener("click", recipeOpen);
$("rToShop").addEventListener("click", () => {
  if (!recipe) return;
  const items = scaledIngredients().map(i => (i.qty ? i.qty + " " : "") + i.name);
  shopAdd(items);
  setStatus(items.length + " Zutaten auf die Einkaufsliste gesetzt.");
  speak(items.length + " Zutaten stehen jetzt auf der Einkaufsliste.");
});
