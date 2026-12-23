let context: AudioContext | null = null
let enabled = true
export const setSound = (on: boolean) => { enabled = on }

/** Browsers only allow audio that starts inside a tap, so the context is opened there and used after the reply arrives. */
export function wakeSound() {
  if (!enabled) return
  context ??= new AudioContext()
  if (context.state === 'suspended') void context.resume()
}

export function plink(delay: number, step: number) {
  if (!enabled || !context) return
  const at = context.currentTime + delay
  const tone = context.createOscillator()
  const volume = context.createGain()
  tone.type = 'sine'
  tone.frequency.setValueAtTime(1180 * 2 ** (step / 12), at)
  volume.gain.setValueAtTime(0, at)
  volume.gain.linearRampToValueAtTime(0.09, at + 0.004)
  volume.gain.exponentialRampToValueAtTime(0.0005, at + 0.16)
  tone.connect(volume).connect(context.destination)
  tone.start(at)
  tone.stop(at + 0.18)
}
