// Local, offline Arabic TTS engine (Piper / VITS + ONNX Runtime Web).
// All engine binaries, phonemizer data, and the Arabic voice model are loaded
// from this folder on the site itself. No server or external network is used.
import * as ort from './ort.wasm.min.js';
import { createPiperPhonemize } from './piper_phonemize.js';

const BASE = new URL('./', import.meta.url);
const MODEL_NAME = 'ar_JO-kareem-medium';
// Faster, still clear speech: lower Piper's length scale (duration per phoneme).
const LENGTH_SCALE_FACTOR = 0.85;
const MODEL_URL = new URL(`./models/${MODEL_NAME}.onnx`, BASE).href;
const CONFIG_URL = new URL(`./models/${MODEL_NAME}.onnx.json`, BASE).href;

let cfgPromise = null;
let sessionPromise = null;
let phonemizerPromise = null;

let phonemizeResolve = null;
let phonemizeChain = Promise.resolve();

const synthCache = new Map();
const CACHE_MAX_ITEMS = 16;
const CACHE_MAX_BYTES = 40 * 1024 * 1024;
let cacheBytes = 0;

export function isSupported() {
  return typeof WebAssembly === 'object' && typeof fetch === 'function';
}

async function loadCfg() {
  if (!cfgPromise) {
    cfgPromise = fetch(CONFIG_URL).then(async (res) => {
      if (!res.ok) throw new Error('تعذر تحميل إعدادات الصوت: ' + res.status);
      return res.json();
    }).catch((e) => {
      cfgPromise = null;
      throw e;
    });
  }
  return cfgPromise;
}

function getPhonemizer() {
  if (!phonemizerPromise) {
    phonemizerPromise = createPiperPhonemize({
      print: (line) => {
        const resolve = phonemizeResolve;
        phonemizeResolve = null;
        if (!resolve) return;
        try {
          resolve(JSON.parse(line));
        } catch (e) {
          resolve(null);
        }
      },
      printErr: (line) => {
        console.warn('[tts-phonemize]', line);
      },
      locateFile: (file) => new URL('./' + file, BASE).href,
    }).catch((e) => {
      phonemizerPromise = null;
      throw e;
    });
  }
  return phonemizerPromise;
}

function phonemize(text, cfg) {
  const task = async () => {
    const module = await getPhonemizer();
    return await new Promise((resolve, reject) => {
      let settled = false;
      const finish = (fn, value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        phonemizeResolve = null;
        fn(value);
      };
      const timer = setTimeout(() => finish(reject, new Error('انتهت مهلة تحويل النص إلى أصوات')), 45000);
      phonemizeResolve = (data) => {
        if (!data || !Array.isArray(data.phoneme_ids)) {
          finish(reject, new Error('تعذر تحويل النص إلى أصوات'));
          return;
        }
        finish(resolve, data);
      };
      try {
        module.callMain([
          '-l', cfg.espeak.voice,
          '--input', JSON.stringify([{ text }]),
          '--espeak_data', '/espeak-ng-data'
        ]);
      } catch (e) {
        finish(reject, e);
      }
    });
  };
  phonemizeChain = phonemizeChain.then(task, task);
  return phonemizeChain;
}

async function getSession(cfg) {
  if (!sessionPromise) {
    sessionPromise = (async () => {
      ort.env.wasm.wasmPaths = new URL('./', BASE).href;
      ort.env.wasm.numThreads = 1;
      const res = await fetch(MODEL_URL);
      if (!res.ok) throw new Error('تعذر تحميل صوت الموقع: ' + res.status);
      const modelBuffer = await res.arrayBuffer();
      return await ort.InferenceSession.create(modelBuffer);
    })().catch((e) => {
      sessionPromise = null;
      throw e;
    });
  }
  return sessionPromise;
}

export async function preload() {
  const cfg = await loadCfg();
  await Promise.all([getPhonemizer(cfg), getSession(cfg)]);
  return { voice: MODEL_NAME, sampleRate: cfg.audio.sample_rate };
}

function splitForTts(text, maxLen = 260) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (!t) return [];
  if (t.length <= maxLen) return [t];
  const parts = t.match(/[^.!?؟…]+[.!?؟…]*/g) || [t];
  const chunks = [];
  let cur = '';
  const pushLong = (part) => {
    let rest = part.trim();
    while (rest.length > maxLen) {
      let cut = rest.lastIndexOf(' ', maxLen);
      if (cut < maxLen * 0.45) cut = rest.lastIndexOf('،', maxLen);
      if (cut < maxLen * 0.45) cut = maxLen;
      chunks.push(rest.slice(0, cut + 1).trim());
      rest = rest.slice(cut + 1).trim();
    }
    return rest;
  };
  for (let part of parts) {
    part = part.trim();
    if (!part) continue;
    if (cur && (cur + ' ' + part).length <= maxLen) {
      cur = (cur + ' ' + part).trim();
    } else if (part.length <= maxLen) {
      if (cur) chunks.push(cur);
      cur = part;
    } else {
      if (cur) { chunks.push(cur); cur = ''; }
      cur = pushLong(part);
    }
  }
  if (cur) chunks.push(cur);
  return chunks.filter(Boolean);
}

function makeWav(pcmSegments, sampleRate, gapSamples = 0) {
  let total = 0;
  pcmSegments.forEach((seg, i) => {
    total += seg.length;
    if (i < pcmSegments.length - 1) total += gapSamples;
  });
  const buffer = new ArrayBuffer(44 + total * 2);
  const view = new DataView(buffer);
  const writeStr = (off, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + total * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, total * 2, true);

  let offset = 44;
  pcmSegments.forEach((seg, i) => {
    for (let j = 0; j < seg.length; j++) {
      let v = seg[j];
      if (v >= 1) v = 1;
      else if (v <= -1) v = -1;
      view.setInt16(offset, v < 0 ? v * 0x8000 : v * 0x7fff, true);
      offset += 2;
    }
    if (i < pcmSegments.length - 1) {
      offset += gapSamples * 2;
    }
  });
  return { buffer, duration: total / sampleRate };
}

function cacheGet(key) {
  if (!synthCache.has(key)) return null;
  const entry = synthCache.get(key);
  synthCache.delete(key);
  synthCache.set(key, entry);
  return entry;
}

function cachePut(key, blob) {
  if (!blob || !blob.size) return;
  if (synthCache.has(key)) {
    cacheBytes -= synthCache.get(key).blob.size;
    synthCache.delete(key);
  }
  synthCache.set(key, { blob });
  cacheBytes += blob.size;
  while (synthCache.size > CACHE_MAX_ITEMS || cacheBytes > CACHE_MAX_BYTES) {
    const oldestKey = synthCache.keys().next().value;
    if (oldestKey === undefined) break;
    const old = synthCache.get(oldestKey);
    cacheBytes -= old.blob.size;
    synthCache.delete(oldestKey);
  }
}

export async function synthesize(text, opts = {}) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) throw new Error('النص فارغ');
  const cached = cacheGet(clean);
  if (cached) {
    if (opts.onProgress) opts.onProgress(1, 1);
    return cached.blob;
  }

  const cfg = await loadCfg();
  const chunks = splitForTts(clean);
  const segments = [];
  const session = await getSession(cfg);
  for (let i = 0; i < chunks.length; i++) {
    if (opts.onProgress) opts.onProgress(i, chunks.length);
    const phonemeData = await phonemize(chunks[i], cfg);
    const ids = phonemeData.phoneme_ids;
    const feeds = {
      input: new ort.Tensor('int64', BigInt64Array.from(ids.map((x) => BigInt(x))), [1, ids.length]),
      input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(ids.length)])),
      scales: new ort.Tensor('float32', [
        cfg.inference.noise_scale,
        cfg.inference.length_scale * LENGTH_SCALE_FACTOR,
        cfg.inference.noise_w,
      ]),
    };
    const result = await session.run(feeds);
    const pcm = result.output.data;
    segments.push(new Float32Array(pcm));
  }
  if (opts.onProgress) opts.onProgress(chunks.length, chunks.length);

  const sampleRate = cfg.audio.sample_rate;
  const gapSamples = segments.length > 1 ? Math.round(sampleRate * 0.14) : 0;
  const { buffer } = makeWav(segments, sampleRate, gapSamples);
  const blob = new Blob([buffer], { type: 'audio/wav' });
  cachePut(clean, blob);
  return blob;
}

export function clearCache() {
  synthCache.clear();
  cacheBytes = 0;
}
