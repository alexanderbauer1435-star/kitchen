"use strict";
/* ============================================================
   KIRA – Schnellwahl-Leiste, Kinder-Modi, Ansicht
   ============================================================ */

let kidMode = null;
const KID_MODES = {
  homework: { label: "📚 Hausaufgaben",
    prompt: "Hausaufgaben-Modus: Hilf beim Verstehen, statt Lösungen vorzusagen. Frag nach, was das Kind schon weiß, erkläre Schritt für Schritt mit einfachen Beispielen und lass es selbst rechnen oder formulieren. Bestätige richtige Ansätze, korrigiere Fehler freundlich. Bei einem Foto: Aufgabe kurz in eigenen Worten wiedergeben und nur den ersten Schritt erklären.",
    intro: "Super, machen wir Hausaufgaben! Bei welcher Aufgabe soll ich helfen? Du kannst sie mir vorlesen oder mit dem Kamera-Knopf ein Foto schicken." },
  quiz: { label: "❓ Quiz",
    prompt: "Quiz-Modus: Stell genau eine kindgerechte Frage (Tiere, Natur, Länder, Rechnen, Wörter) mit drei Antwortmöglichkeiten A, B und C und warte dann auf die Antwort. Lob richtige Antworten, erkläre falsche kurz und freundlich, zähl die Punkte mit und stell dann die nächste Frage. Nach 5 Fragen den Punktestand verkünden und fragen, ob noch eine Runde gewünscht ist.",
    start: "Lass uns ein Quiz spielen!" },
  story: { label: "🌙 Geschichte",
    prompt: "Geschichten-Modus: Erzähle eine ruhige, warmherzige Gute-Nacht-Geschichte (etwa 350 bis 500 Wörter) mit einem kleinen, freundlichen Abenteuer und einem gemütlichen Ende. Nichts, was Angst macht. In diesem Modus darf die Antwort deutlich länger als 3 Sätze sein. Wenn das Kind Wünsche nennt (Tiere, Namen, Orte), bau sie ein.",
    start: "Erzähl mir bitte eine Gute-Nacht-Geschichte." }
};

function renderQuick() {
  const q = $("quick"); q.innerHTML = "";
  const p = profile();
  const chip = (label, fn, active) => { const b = el("button", active ? "active" : "", label); b.addEventListener("click", () => { unlockAudio(); activity(); fn(); }); q.appendChild(b); };
  if (p.kid) {
    for (const [k, m] of Object.entries(KID_MODES)) chip(m.label, () => setKidMode(k), kidMode === k);
    chip("🌤 Wetter", () => routeInput("Wie ist das Wetter?"));
    chip("📻 Radio", radioPicker);
  } else {
    chip("🌤 Wetter", () => routeInput("Wie ist das Wetter?"));
    chip("🗓 Wochenplan", () => openDrawer("plan"));
    chip("📖 Rezepte", () => openDrawer("book"));
    chip("🥫 Vorrat", () => openDrawer("pantry"));
    chip("📻 Radio", radioPicker);
    chip("🔔 Erinnerungen", () => openDrawer("remind"));
  }
}
function setKidMode(m) {
  kidMode = kidMode === m ? null : m;
  renderQuick();
  if (!kidMode) { addSystem("Modus beendet."); return; }
  const km = KID_MODES[m];
  if (km.intro) { newGroup(); add("assistant", km.intro); speak(km.intro); }
  else handleInput(km.start);
}

/* Ansicht */
function applyView() {
  document.body.classList.toggle("bigview", !!S.bigView);
  document.body.classList.toggle("split", !!S.splitView);
  $("viewBtn").textContent = S.bigView ? "📜 Verlauf" : "🔍 Groß";
  $("viewBtn").title = S.bigView ? "Ganzen Gesprächsverlauf zeigen" : "Nur die letzte Antwort groß zeigen";
  renderSide(); renderDashTimers(); scrollDown();
}
$("viewBtn").addEventListener("click", () => { S.bigView = !S.bigView; saveS(); applyView(); });
