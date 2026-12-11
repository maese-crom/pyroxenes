import { useEffect, useSyncExternalStore } from 'react'
import { mediaKey, updateMediaMeta } from './db'
import { getMediaBlob } from './mediaStore'

/**
 * Reproductor único de notas de voz (como en WhatsApp: al empezar una se para
 * la anterior y al acabar pasa a la siguiente nota de voz seguida).
 * Si el navegador no reproduce Ogg Opus (Safari antiguo), se decodifica con
 * WebAssembly y se reproduce como WAV.
 */

export interface PlayerState {
  key: string | null
  playing: boolean
  loading: boolean
  pos: number
  dur: number
  rate: number
}

type NextFn = () => { chatId: string; name: string } | null

const audio = typeof Audio !== 'undefined' ? new Audio() : (null as unknown as HTMLAudioElement)
let state: PlayerState = { key: null, playing: false, loading: false, pos: 0, dur: 0, rate: 1 }
let currentUrl: string | null = null
let current: { chatId: string; name: string; next?: NextFn; triedWav: boolean } | null = null
const listeners = new Set<() => void>()
let raf = 0

function set(patch: Partial<PlayerState>) {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function usePlayer(): PlayerState {
  return useSyncExternalStore(subscribe, () => state)
}

const nativeOpus = () => !!audio && audio.canPlayType('audio/ogg; codecs="opus"') !== ''

function tick() {
  set({ pos: audio.currentTime, dur: isFinite(audio.duration) ? audio.duration : state.dur })
  if (!audio.paused) raf = requestAnimationFrame(tick)
}

if (audio) {
  audio.preload = 'auto'
  audio.addEventListener('play', () => {
    set({ playing: true, loading: false })
    cancelAnimationFrame(raf)
    raf = requestAnimationFrame(tick)
  })
  audio.addEventListener('pause', () => {
    cancelAnimationFrame(raf)
    set({ playing: false, pos: audio.currentTime })
  })
  audio.addEventListener('loadedmetadata', () => {
    if (isFinite(audio.duration)) set({ dur: audio.duration })
  })
  audio.addEventListener('ended', () => {
    cancelAnimationFrame(raf)
    const next = current?.next?.()
    set({ playing: false, pos: 0 })
    if (next) void play(next.chatId, next.name, current?.next)
    else stop()
  })
  audio.addEventListener('error', () => {
    // El navegador dijo que sabía reproducirlo pero no: probamos con WAV.
    if (current && !current.triedWav) {
      current.triedWav = true
      void loadSource(true)
    } else set({ playing: false, loading: false })
  })
}

async function loadSource(forceWav: boolean) {
  if (!current) return
  const { chatId, name } = current
  const key = mediaKey(chatId, name)
  const blob = await getMediaBlob(chatId, name)
  if (!blob || state.key !== key) return
  let src: Blob = blob
  if (forceWav || (blob.type === 'audio/ogg' && !nativeOpus())) {
    const pcm = await decodePcm(blob)
    if (state.key !== key) return
    src = toWav(pcm.data, pcm.sampleRate)
  }
  if (currentUrl) URL.revokeObjectURL(currentUrl)
  currentUrl = URL.createObjectURL(src)
  audio.src = currentUrl
  audio.playbackRate = state.rate
  try {
    await audio.play()
  } catch {
    set({ playing: false, loading: false })
  }
}

export async function play(chatId: string, name: string, next?: NextFn, startFrac = 0) {
  const key = mediaKey(chatId, name)
  audio.pause()
  current = { chatId, name, next, triedWav: false }
  set({ key, playing: false, loading: true, pos: 0, dur: 0 })
  await loadSource(false)
  if (startFrac > 0 && isFinite(audio.duration)) audio.currentTime = startFrac * audio.duration
}

export function toggle(chatId: string, name: string, next?: NextFn) {
  const key = mediaKey(chatId, name)
  if (state.key === key && !state.loading) {
    if (audio.paused) void audio.play()
    else audio.pause()
    return
  }
  void play(chatId, name, next)
}

export function seek(chatId: string, name: string, frac: number, next?: NextFn) {
  const key = mediaKey(chatId, name)
  if (state.key === key && isFinite(audio.duration)) {
    audio.currentTime = Math.max(0, Math.min(1, frac)) * audio.duration
    set({ pos: audio.currentTime })
  } else {
    void play(chatId, name, next, frac)
  }
}

export function cycleRate() {
  const rate = state.rate === 1 ? 1.5 : state.rate === 1.5 ? 2 : 1
  audio.playbackRate = rate
  set({ rate })
}

export function stop() {
  audio.pause()
  current = null
  set({ key: null, playing: false, loading: false, pos: 0 })
}

// ---------- Decodificación y forma de onda ----------

interface Pcm {
  data: Float32Array
  sampleRate: number
}

async function decodePcm(blob: Blob): Promise<Pcm> {
  const buf = await blob.arrayBuffer()
  try {
    const ctx = new OfflineAudioContext(1, 1, 48000)
    const ab = await ctx.decodeAudioData(buf.slice(0))
    return { data: ab.getChannelData(0), sampleRate: ab.sampleRate }
  } catch {
    const { OggOpusDecoder } = await import('ogg-opus-decoder')
    const dec = new OggOpusDecoder()
    await dec.ready
    try {
      const r = await dec.decodeFile(new Uint8Array(buf))
      return { data: r.channelData[0], sampleRate: r.sampleRate }
    } finally {
      dec.free()
    }
  }
}

function toWav(data: Float32Array, sampleRate: number): Blob {
  const out = new DataView(new ArrayBuffer(44 + data.length * 2))
  const w = (o: number, s: string) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)))
  w(0, 'RIFF')
  out.setUint32(4, 36 + data.length * 2, true)
  w(8, 'WAVE')
  w(12, 'fmt ')
  out.setUint32(16, 16, true)
  out.setUint16(20, 1, true)
  out.setUint16(22, 1, true)
  out.setUint32(24, sampleRate, true)
  out.setUint32(28, sampleRate * 2, true)
  out.setUint16(32, 2, true)
  out.setUint16(34, 16, true)
  w(36, 'data')
  out.setUint32(40, data.length * 2, true)
  for (let i = 0; i < data.length; i++) {
    const s = Math.max(-1, Math.min(1, data[i]))
    out.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true)
  }
  return new Blob([out.buffer], { type: 'audio/wav' })
}

export const WAVE_BARS = 48

function computeWave(pcm: Pcm): number[] {
  const { data } = pcm
  const size = Math.max(1, Math.floor(data.length / WAVE_BARS))
  const rms: number[] = []
  for (let b = 0; b < WAVE_BARS; b++) {
    let sum = 0
    const start = b * size
    const end = Math.min(data.length, start + size)
    for (let i = start; i < end; i += 4) sum += data[i] * data[i]
    rms.push(Math.sqrt(sum / Math.max(1, (end - start) / 4)))
  }
  const max = Math.max(...rms, 1e-4)
  return rms.map((v) => Math.round(Math.max(0.06, Math.sqrt(v / max)) * 100))
}

const waves = new Map<string, number[]>()
const waveListeners = new Map<string, Set<() => void>>()
const queue: (() => Promise<void>)[] = []
let running = 0
const queued = new Set<string>()

function pump() {
  while (running < 2 && queue.length) {
    const job = queue.shift()!
    running++
    void job().finally(() => {
      running--
      pump()
    })
  }
}

export function seedWave(key: string, wave: number[] | undefined) {
  if (wave && !waves.has(key)) waves.set(key, wave)
}

function requestWave(chatId: string, name: string) {
  const key = mediaKey(chatId, name)
  if (waves.has(key) || queued.has(key)) return
  queued.add(key)
  queue.push(async () => {
    try {
      const blob = await getMediaBlob(chatId, name)
      if (!blob) return
      const pcm = await decodePcm(blob)
      const wave = computeWave(pcm)
      waves.set(key, wave)
      waveListeners.get(key)?.forEach((l) => l())
      await updateMediaMeta(key, { wave, duration: pcm.data.length / pcm.sampleRate })
    } catch {
      // Sin forma de onda real: se queda la de relleno.
    }
  })
  pump()
}

/** Forma de onda real (se calcula en segundo plano la primera vez que se ve). */
export function useWave(chatId: string, name: string): number[] | undefined {
  const key = mediaKey(chatId, name)
  const wave = useSyncExternalStore(
    (fn) => {
      if (!waveListeners.has(key)) waveListeners.set(key, new Set())
      waveListeners.get(key)!.add(fn)
      return () => waveListeners.get(key)?.delete(fn)
    },
    () => waves.get(key),
  )
  useEffect(() => {
    requestWave(chatId, name)
  }, [chatId, name])
  return wave
}

/** Onda de relleno estable mientras se calcula la real. */
export function placeholderWave(seed: string): number[] {
  let h = 2166136261
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return Array.from({ length: WAVE_BARS }, (_, i) => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) ^ i
    return 15 + (Math.abs(h) % 55)
  })
}
