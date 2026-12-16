// A recording is sent as one byte for each of 16,000 moments a second, the way telephones do it: small, and enough for speech.
export const rate = 16_000;

function toByte(sample: number) {
  const size = Math.min(32_635, Math.round(Math.abs(sample) * 32_768)) + 132;
  const step = 31 - Math.clz32(size) - 7;
  return ~((sample < 0 ? 128 : 0) | step << 4 | size >> step + 3 & 15) & 255;
}

// Takes sound at the microphone's own rate. Each new moment is the average of the old ones it covers.
export function encoder() {
  let sum = 0, count = 0, place = 0;
  return (samples: Float32Array, from: number) => {
    const bytes: number[] = [], share = rate / from;
    for (const sample of samples) {
      sum += sample; count++; place += share;
      while (place >= 1) { bytes.push(toByte(count ? sum / count : sample)); place--; sum = count = 0; }
    }
    return bytes;
  };
}

export function base64(bytes: number[]) {
  let text = '';
  for (let start = 0; start < bytes.length; start += 8192) text += String.fromCharCode(...bytes.slice(start, start + 8192));
  return btoa(text);
}
