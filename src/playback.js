// Call synchronously from the tap or key event, before any asynchronous work.
// On iOS, Web Audio otherwise uses the ambient session and can follow the mute switch.
export function resumePlayback(context) {
  try {
    if (navigator.audioSession && navigator.audioSession.type !== 'playback') {
      navigator.audioSession.type = 'playback';
    }
  } catch { /* Some browsers expose a read-only audio session. */ }
  if (context.state === 'running') return Promise.resolve();
  return context.resume();
}
