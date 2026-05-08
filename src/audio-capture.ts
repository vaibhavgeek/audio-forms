const WORKLET_CODE = `
class PCMProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buffer = [];
  }

  process(inputs) {
    const input = inputs[0];
    if (input.length === 0) return true;

    const samples = input[0];
    for (let i = 0; i < samples.length; i++) {
      this.buffer.push(samples[i]);
    }

    // Send chunks of ~4096 samples at native rate, will be downsampled on send
    if (this.buffer.length >= 4096) {
      this.port.postMessage({ samples: new Float32Array(this.buffer) });
      this.buffer = [];
    }

    return true;
  }
}

registerProcessor('pcm-processor', PCMProcessor);
`;

export class AudioCapture {
  private stream: MediaStream | null = null;
  private audioContext: AudioContext | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private onData: ((base64: string) => void) | null = null;

  async start(onData: (base64: string) => void): Promise<void> {
    this.onData = onData;

    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, sampleRate: 16000 },
    });

    this.audioContext = new AudioContext({ sampleRate: 16000 });

    const blob = new Blob([WORKLET_CODE], { type: 'application/javascript' });
    const url = URL.createObjectURL(blob);
    await this.audioContext.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);

    this.workletNode = new AudioWorkletNode(this.audioContext, 'pcm-processor');
    this.workletNode.port.onmessage = (event) => {
      const { samples } = event.data as { samples: Float32Array };
      const pcm16 = this.float32ToPcm16(samples);
      const base64 = this.arrayBufferToBase64(pcm16.buffer);
      this.onData?.(base64);
    };

    const source = this.audioContext.createMediaStreamSource(this.stream);
    source.connect(this.workletNode);
  }

  stop(): void {
    this.workletNode?.disconnect();
    this.stream?.getTracks().forEach((t) => t.stop());
    this.audioContext?.close();
    this.workletNode = null;
    this.stream = null;
    this.audioContext = null;
  }

  private float32ToPcm16(float32: Float32Array): Int16Array {
    const pcm16 = new Int16Array(float32.length);
    for (let i = 0; i < float32.length; i++) {
      const s = Math.max(-1, Math.min(1, float32[i]));
      pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return pcm16;
  }

  private arrayBufferToBase64(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }
}
