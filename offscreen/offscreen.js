// Servis çalışanı getUserMedia/MediaRecorder kullanamaz; sekme videosu bu görünmez
// belgede kaydedilip doğrudan IndexedDB'ye (media deposu) yazılır.
import { saveMedia } from '../lib/db.js';

let rec = null;

async function start({ streamId, width, height }) {
  if (rec) throw new Error('Zaten bir video kaydı sürüyor.');
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: streamId, maxWidth: width, maxHeight: height, maxFrameRate: 60 } },
  });
  const mimeType = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 8_000_000 });
  const chunks = [];
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const started = new Promise((resolve) => (recorder.onstart = () => resolve(Date.now())));
  recorder.start(1000);
  const settings = stream.getVideoTracks()[0].getSettings();
  rec = { recorder, stream, chunks, mimeType, width: settings.width, height: settings.height, startedAtEpoch: await started };
  return { ok: true };
}

async function stop({ id }, keep = true) {
  if (!rec) return { ok: false, error: 'Süren bir video kaydı yok.' };
  const r = rec;
  rec = null;
  const stoppedAtEpoch = Date.now();
  const stopped = new Promise((resolve) => (r.recorder.onstop = resolve));
  r.recorder.stop();
  await stopped;
  for (const t of r.stream.getTracks()) t.stop();
  if (!keep) return { ok: true };
  const blob = new Blob(r.chunks, { type: r.mimeType });
  await saveMedia({ id, blob, mimeType: r.mimeType, bytes: blob.size });
  return {
    ok: true,
    video: { mediaId: id, mimeType: r.mimeType, bytes: blob.size, width: r.width, height: r.height, startedAtEpoch: r.startedAtEpoch, stoppedAtEpoch },
  };
}

const handlers = {
  'katman:video-start': start,
  'katman:video-stop': (msg) => stop(msg),
  'katman:video-abort': (msg) => stop(msg, false),
};

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.target !== 'offscreen' || !handlers[msg.type]) return;
  handlers[msg.type](msg).then(sendResponse, (err) => sendResponse({ ok: false, error: err.message }));
  return true;
});
