// Hands over what the microphone hears, a twentieth of a second at a time.
registerProcessor('ear', class extends AudioWorkletProcessor {
  #heard = new Float32Array(2048); #n = 0;
  process([[sound]]) {
    if (!sound) return true;
    this.#heard.set(sound, this.#n);
    if ((this.#n += sound.length) >= this.#heard.length) { this.port.postMessage(this.#heard.slice()); this.#n = 0; }
    return true;
  }
});
