/**
 * 支持流媒体的 PCM 音频播放器类
 * 需先调用 start() 初始化资源，再通过 insertPcmData() 持续输入 PCM 数据
 */
export class PCMAudioPlayer {
  private audioContext: AudioContext | null = null;
  private scriptProcessor: ScriptProcessorNode | null = null; // 用于动态处理音频流
  private sampleRate: number;
  private channels: number;
  private isPlaying: boolean = false;
  private audioBuffer: Float32Array[] = []; // 缓存多声道的音频数据

  /**
   * 初始化播放器
   * @param sampleRate 采样率（如 44100）
   * @param channels 声道数（1 或 2）
   * @param bufferSize 音频缓冲区大小（影响延迟，可选值：256, 512, 1024, 2048, 4096, 8192, 16384）
   */
  constructor(
    sampleRate: number = 16000,
    channels: number = 1,
    private bufferSize: number = 4096 * 2
  ) {
    this.sampleRate = sampleRate;
    this.channels = channels;
    // 初始化多声道缓存
    for (let i = 0; i < channels; i++) {
      this.audioBuffer.push(new Float32Array(0));
    }
  }

  /**
   * 1. 创建播放资源（初始化音频上下文和处理器）
   * 需在用户交互后调用（如点击按钮）
   */
  async start(): Promise<boolean> {
    if (this.isPlaying) return true;

    try {
      // 1. 初始化 AudioContext（需用户交互后创建）
      this.audioContext = new (window.AudioContext || (window as any).webkitAudioContext)({
        sampleRate: this.sampleRate
      });
      await this.audioContext.resume(); // 确保上下文处于运行状态

      // 2. 创建 ScriptProcessorNode（用于动态填充音频数据）
      // 注意：部分浏览器已废弃，可替换为 AudioWorklet，此处为兼容性保留
      this.scriptProcessor = this.audioContext.createScriptProcessor(
        this.bufferSize,
        0, // 输入声道数（0 表示不接收输入）
        this.channels // 输出声道数
      );

      // 3. 绑定音频处理回调（核心：从缓存中取数据播放）
      this.scriptProcessor.onaudioprocess = (event) => {
        this.processAudio(event);
      };

      // 4. 连接到扬声器
      this.scriptProcessor.connect(this.audioContext.destination);

      this.isPlaying = true;
      console.log('播放器已启动，等待输入 PCM 数据...');
      return true;
    } catch (error) {
      console.error('播放器启动失败:', error);
      this.isPlaying = false;
      return false;
    }
  }

  /**
   * 2. 持续输入流媒体 PCM 数据（Int16Array）
   * @param pcmData 单声道/立体声的 PCM16 数据
   */
  insertPcmData(pcmData: Int16Array): void {
    if (!this.isPlaying || !this.audioContext) {
      console.warn('播放器未启动，无法输入数据');
      return;
    }

    // 1. 将 Int16 转换为 Float32（归一化到 [-1, 1]）
    const float32Data = new Float32Array(pcmData.length);
    for (let i = 0; i < pcmData.length; i++) {
      float32Data[i] = pcmData[i] / 32768;
    }

    // 2. 根据声道数拆分数据并加入缓存
    if (this.channels === 1) {
      // 单声道：直接追加到缓存
      this.audioBuffer[0] = this.concatFloat32Arrays(this.audioBuffer[0], float32Data);
    } else if (this.channels === 2) {
      // 立体声：按 interleaved 格式（左、右、左、右...）拆分
      const left = new Float32Array(Math.ceil(float32Data.length / 2));
      const right = new Float32Array(Math.floor(float32Data.length / 2));

      for (let i = 0; i < float32Data.length; i++) {
        if (i % 2 === 0) {
          left[i / 2] = float32Data[i]; // 左声道（偶数索引）
        } else {
          right[(i - 1) / 2] = float32Data[i]; // 右声道（奇数索引）
        }
      }

      // 追加到缓存
      this.audioBuffer[0] = this.concatFloat32Arrays(this.audioBuffer[0], left);
      this.audioBuffer[1] = this.concatFloat32Arrays(this.audioBuffer[1], right);
    }
  }

  /**
   * 停止播放并释放资源
   */
  stop(): void {
    if (!this.isPlaying) return;

    // 1. 断开处理器连接
    if (this.scriptProcessor) {
      this.scriptProcessor.disconnect();
      this.scriptProcessor.onaudioprocess = null;
      this.scriptProcessor = null;
    }

    // 2. 关闭音频上下文
    if (this.audioContext) {
      this.audioContext.close().catch(err => console.error('关闭 AudioContext 失败:', err));
      this.audioContext = null;
    }

    // 3. 清空缓存和状态
    this.audioBuffer = this.channels === 1 ? [new Float32Array(0)] : [new Float32Array(0), new Float32Array(0)];
    this.isPlaying = false;
    console.log('播放器已停止');
  }

  /**
   * 音频处理回调（从缓存中取数据填充播放缓冲区）
   */
  private processAudio(event: AudioProcessingEvent): void {
    const outputBuffers = event.outputBuffer; // 播放缓冲区（由浏览器定期请求数据）

    // 为每个声道填充数据
    for (let channel = 0; channel < this.channels; channel++) {
      const outputData = outputBuffers.getChannelData(channel); // 本次需要播放的数据
      const inputData = this.audioBuffer[channel]; // 缓存的待播放数据

      // 1. 填充数据（取缓存中的数据，或用 0 填充）
      const copyLength = Math.min(inputData.length, outputData.length);
      outputData.set(inputData.subarray(0, copyLength));

      // 2. 剩余部分用 0 填充（避免爆音）
      for (let i = copyLength; i < outputData.length; i++) {
        outputData[i] = 0;
      }

      // 3. 移除已播放的缓存数据
      this.audioBuffer[channel] = inputData.subarray(copyLength);
    }
  }

  /**
   * 工具函数：合并两个 Float32Array
   */
  private concatFloat32Arrays(a: Float32Array, b: Float32Array): Float32Array {
    const result = new Float32Array(a.length + b.length);
    result.set(a, 0);
    result.set(b, a.length);
    return result;
  }

  /**
   * 获取当前播放状态
   */
  getIsPlaying(): boolean {
    return this.isPlaying;
  }
}