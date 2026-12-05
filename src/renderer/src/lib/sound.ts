type SoundKind = 'click' | 'card' | 'win' | 'error'

let audio: AudioContext | null = null

function getAudio(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  if (!audio) audio = new Ctor()
  if (audio.state === 'suspended') void audio.resume()
  return audio
}

const NOTES: Record<SoundKind, number[]> = {
  click: [660],
  card: [320],
  win: [523.25, 659.25, 783.99, 1046.5],
  error: [196]
}

/** Tiny synthesized UI sound — no external assets required. */
export function playSound(kind: SoundKind): void {
  try {
    const ctx = getAudio()
    if (!ctx) return
    const notes = NOTES[kind]
    const now = ctx.currentTime
    notes.forEach((frequency, index) => {
      const start = now + index * 0.085
      const duration = kind === 'win' ? 0.3 : 0.09
      const oscillator = ctx.createOscillator()
      const gain = ctx.createGain()
      oscillator.type = kind === 'error' ? 'triangle' : 'sine'
      oscillator.frequency.setValueAtTime(frequency, start)
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(kind === 'card' ? 0.035 : 0.06, start + 0.012)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
      oscillator.connect(gain).connect(ctx.destination)
      oscillator.start(start)
      oscillator.stop(start + duration + 0.02)
    })
  } catch {
    // Audio is a nicety; never break the game over it.
  }
}
