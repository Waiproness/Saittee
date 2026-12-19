let ctx: AudioContext | null = null;
let muted = typeof localStorage !== 'undefined' && localStorage.getItem('saittee:mute') === '1';

export function isMuted() {
  return muted;
}

export function toggleMute(): boolean {
  muted = !muted;
  try {
    localStorage.setItem('saittee:mute', muted ? '1' : '0');
  } catch {}
  return muted;
}

function tone(freq: number, duration: number, type: OscillatorType = 'triangle', delay = 0, gainVal = 0.12) {
  if (muted || typeof window === 'undefined') return;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;
  try {
    ctx ??= new AudioCtx();
    if (ctx.state === 'suspended') void ctx.resume();
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  } catch {}
}

export type SfxKind = 'dice' | 'cash' | 'pay' | 'build' | 'bad' | 'win';

export function playSfx(kind: SfxKind) {
  switch (kind) {
    case 'dice':
      tone(320, 0.06, 'square', 0, 0.08);
      tone(460, 0.06, 'square', 0.06, 0.08);
      tone(620, 0.09, 'triangle', 0.12, 0.11);
      break;
    case 'cash':
      tone(660, 0.09, 'sine', 0, 0.12);
      tone(880, 0.16, 'sine', 0.08, 0.14);
      break;
    case 'pay':
      tone(390, 0.11, 'sawtooth', 0, 0.09);
      tone(260, 0.18, 'sawtooth', 0.1, 0.1);
      break;
    case 'build':
      tone(440, 0.08, 'triangle', 0, 0.11);
      tone(554, 0.08, 'triangle', 0.07, 0.11);
      tone(659, 0.14, 'triangle', 0.14, 0.13);
      break;
    case 'bad':
      tone(300, 0.14, 'sawtooth', 0, 0.1);
      tone(210, 0.24, 'sawtooth', 0.12, 0.1);
      break;
    case 'win':
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'triangle', i * 0.09, 0.14));
      break;
  }
}

export function sfxForLog(entry?: string) {
  if (!entry) return;
  if (entry.includes('🎲')) playSfx('dice');
  else if (entry.includes('💸') || entry.includes('ติดเกาะ') || entry.includes('ทายผิด')) playSfx('pay');
  else if (entry.includes('ซื้อ') || entry.includes('อัปเกรด') || entry.includes('เทศกาล')) playSfx('build');
  else if (entry.includes('+฿') || entry.includes('การ์ดนางฟ้า') || entry.includes('ถูกต้อง')) playSfx('cash');
}
