/**
 * Whether this browser can share a tab's audio. Chromium-based desktop browsers can; Firefox and
 * Safari share video only, and mobile browsers have no screen sharing at all. The same test runs
 * before first paint in the root layout to show or hide the toggle without moving anything.
 */
export const TAB_AUDIO_TEST =
  'var m=navigator.mediaDevices;if(m&&typeof m.getDisplayMedia=="function"&&typeof m.getSupportedConstraints=="function"' +
  '&&"suppressLocalAudioPlayback" in m.getSupportedConstraints())document.documentElement.classList.add("tab-audio")';

export function canCaptureTabAudio() {
  const devices = typeof navigator === "undefined" ? undefined : navigator.mediaDevices;
  return (
    typeof devices?.getDisplayMedia === "function" &&
    typeof devices.getSupportedConstraints === "function" &&
    "suppressLocalAudioPlayback" in devices.getSupportedConstraints()
  );
}
