// Measures the sound that goes by as ITU-R BS.1770 has it: each channel through two filters that weigh it roughly
// as an ear does, and then the mean square of the last 400 ms of both together, every 100 ms. The highest sample
// goes along. The filters are described by what they are in analog terms, so that they can be made for any sample
// rate, with the numbers libebur128 (MIT) has for those.
const biquad = (b0, b1, b2, a1, a2) => {
  let s1 = 0, s2 = 0;
  return (x) => { const y = b0 * x + s1; s1 = b1 * x - a1 * y + s2; s2 = b2 * x - a2 * y; return y; };
};
// a shelf that lifts what is high, as a head does
function shelf(rate) {
  const K = Math.tan((Math.PI * 1681.974450955533) / rate), Q = 0.7071752369554196, high = 10 ** (3.999843853973347 / 20), band = high ** 0.4996667741545416, a0 = 1 + K / Q + K * K;
  return biquad((high + (band * K) / Q + K * K) / a0, (2 * (K * K - high)) / a0, (high - (band * K) / Q + K * K) / a0, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0);
}
// and what is very low left out
function highpass(rate) {
  const K = Math.tan((Math.PI * 38.13547087602444) / rate), Q = 0.5003270373238773, a0 = 1 + K / Q + K * K;
  return biquad(1, -2, 1, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0);
}

registerProcessor('meter', class extends AudioWorkletProcessor {
  #hop = Math.round(sampleRate / 10); #n = 0; #sum = 0; #peak = 0; #hops = []; #over = false;
  #filters = [0, 1].map(() => [shelf(sampleRate), highpass(sampleRate)]);
  constructor() { super(); this.port.onmessage = () => { this.#over = true; }; }
  process([channels]) {
    if (this.#over) return false;
    if (!channels?.length) return true;
    for (let i = 0; i < channels[0].length; i++) {
      for (let c = 0; c < channels.length && c < 2; c++) {
        const x = channels[c][i], [a, b] = this.#filters[c], y = b(a(x));
        this.#sum += y * y; this.#peak = Math.max(this.#peak, Math.abs(x));
      }
      if (++this.#n < this.#hop) continue;
      if (this.#hops.push(this.#sum / this.#hop) > 4) this.#hops.shift();
      // when this was, the mean square of the 400 ms up to then (once there are that many), and the highest sample of these 100
      this.port.postMessage([currentTime + (i + 1) / sampleRate, this.#hops.length < 4 ? 0 : this.#hops.reduce((s, v) => s + v) / 4, this.#peak]);
      this.#n = this.#sum = this.#peak = 0;
    }
    return true;
  }
});
