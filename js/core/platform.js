/** What this device can do, plus the small sensory touches (haptics, sound). */
const ua = navigator.userAgent;
export const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isAndroid = /Android/i.test(ua);
export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export const can = {
  badge: 'setAppBadge' in navigator,
  notify: 'Notification' in window && 'serviceWorker' in navigator,
  share: typeof navigator.share === 'function',
  viewTransition: typeof document.startViewTransition === 'function',
  compress: typeof CompressionStream === 'function',
};

/* Haptics. Android: the Vibration API. iPhone (iOS 18+): toggling a native switch
   input produces the system "tick", so a hidden one is clicked inside the tap. */
let switchLabel = null;
export function haptic(kind = 'light') {
  try {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(kind === 'success' ? [10, 50, 16] : 8);
      return;
    }
    if (!isIOS) return;
    if (!switchLabel) {
      switchLabel = document.createElement('label');
      switchLabel.setAttribute('aria-hidden', 'true');
      switchLabel.style.display = 'none';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.setAttribute('switch', '');
      input.tabIndex = -1;
      switchLabel.append(input);
      document.body.append(switchLabel);
    }
    switchLabel.click();
  } catch { /* purely decorative */ }
}

/* A soft two-note chime, synthesised so there is no audio file to load.
   Plays as "ambient" audio where supported, so it respects the silent switch
   and never interrupts the person's music. */
let audio = null;
export function chime() {
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'ambient';
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    const t = audio.currentTime + 0.01;
    [[784, 0], [1175, 0.1]].forEach(([freq, delay]) => {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t + delay);
      gain.gain.exponentialRampToValueAtTime(0.14, t + delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + delay + 0.6);
      osc.connect(gain).connect(audio.destination);
      osc.start(t + delay);
      osc.stop(t + delay + 0.65);
    });
  } catch { /* purely decorative */ }
}
