"use strict";
/* ============================================================
   KIRA – Bewegungsmelder über die Frontkamera
   Vergleicht nur winzige Graustufenbilder (32×24) auf dem Tablet.
   Nichts wird gespeichert oder gesendet.
   ============================================================ */

let motionLast = 0;
const motion = { stream: null, video: null, ctx: null, prev: null, iv: null, starting: false };

async function motionStart() {
  if (!S.motion || motion.stream || motion.starting || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
  motion.starting = true;
  try {
    const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 160 }, height: { ideal: 120 }, frameRate: { ideal: 5 } }, audio: false });
    if (!dashIsOpen()) { st.getTracks().forEach(t => t.stop()); return; }
    motion.stream = st;
    motion.video = Object.assign(document.createElement("video"), { muted: true, playsInline: true });
    motion.video.srcObject = st;
    await motion.video.play();
    const c = document.createElement("canvas"); c.width = 32; c.height = 24;
    motion.ctx = c.getContext("2d", { willReadFrequently: true });
    motion.prev = null;
    motion.iv = setInterval(motionTick, 500);
  } catch (e) {
    setStatus("Bewegungsmelder: Kamera nicht verfügbar (" + (e.name === "NotAllowedError" ? "Zugriff verweigert" : e.message) + ").");
  } finally { motion.starting = false; }
}
function motionStop() {
  clearInterval(motion.iv); motion.iv = null;
  if (motion.stream) motion.stream.getTracks().forEach(t => t.stop());
  motion.stream = null; motion.video = null; motion.prev = null;
}
function motionTick() {
  if (!motion.video || motion.video.readyState < 2) return;
  motion.ctx.drawImage(motion.video, 0, 0, 32, 24);
  const d = motion.ctx.getImageData(0, 0, 32, 24).data, n = 32 * 24, cur = new Uint8Array(n);
  let sum = 0;
  for (let i = 0; i < n; i++) { cur[i] = (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 3; sum += cur[i]; }
  if (motion.prev) {
    // Gesamthelligkeit ausgleichen (Licht ein/aus, Belichtung), dann Pixel vergleichen
    let psum = 0; for (let i = 0; i < n; i++) psum += motion.prev[i];
    const shift = (sum - psum) / n;
    let changed = 0;
    for (let i = 0; i < n; i++) if (Math.abs(cur[i] - motion.prev[i] - shift) > 22) changed++;
    if (changed > n * 0.06 || Math.abs(shift) > 40) onMotion();
  }
  motion.prev = cur;
}
function onMotion() {
  motionLast = Date.now();
  if ($("dash").classList.contains("sleeping")) dashWake();
}
