
import { float32ToInt16 } from '../utils/datatransfer.ts';
import { ContinuousBinaryWriter } from '../utils/binaryFile.ts';
import { AudioInputEvent, AudioInputCallback } from '../types/types.ts';

export class AudioInput {
    private sampleRate: number;
    private channels: number;
    private mediaStream: MediaStream | null = null;
    private audioContext: AudioContext | null = null;
    private audioSourceNode: MediaStreamAudioSourceNode | null = null;
    private audioDstNode: MediaStreamAudioDestinationNode | null = null;
    private aProcessor: MediaStreamTrackProcessor | null = null;
    private aGenerator: MediaStreamTrackGenerator | null = null;
    private aTransformer: TransformStream<Uint8Array, Uint8Array> | null = null;
    private binaryWriter: ContinuousBinaryWriter = new ContinuousBinaryWriter();
    private writerStartMs: number = 0;
    private writerEndMs: number = 0;
    private recordEnabled: boolean = false;
    private eventCallbacks: Map<AudioInputEvent, AudioInputCallback> = new Map();

    constructor(sampleRate: number = 16000, channels: number = 1) {
        this.sampleRate = sampleRate;
        this.channels = channels;
        this.eventCallbacks.set('pcmData', null);

        console.log(`AudioInput initialized with sampleRate: ${this.sampleRate}, channels: ${this.channels}`);
    }

    async Run(): Promise<void> {
        const constraints = {
            audio: {
                sampleRate: this.sampleRate,
                channelCount: this.channels,
                echoCancellation: true,  // 启用回声消除
                noiseSuppression: true,  // 启用噪声抑制
                autoGainControl: true,   // 启用自动增益控制
            },
            video: false,
        };
        console.log('Requesting audio input with constraints:', constraints);
        try {
            this.mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
            const audioTracks = this.mediaStream.getAudioTracks();
            if (audioTracks.length > 0) {
                console.log(`Using audio device: ${audioTracks[0].label}`);
            } else {
                console.error('No audio tracks available.');
            }
            console.log('Audio input stream obtained:', this.mediaStream);

            this.audioContext = new AudioContext({
                latencyHint: 'interactive',
                sampleRate: this.sampleRate,
            });
            this.audioSourceNode = this.audioContext.createMediaStreamSource(this.mediaStream);
            this.audioDstNode = this.audioContext.createMediaStreamDestination();
            this.audioSourceNode.connect(this.audioDstNode);

            this.aProcessor = new MediaStreamTrackProcessor(this.audioDstNode.stream.getAudioTracks()[0]);
            this.aGenerator = new MediaStreamTrackGenerator('audio');
            const asource = this.aProcessor.readable;
            const asink = this.aGenerator.writable;

            this.aTransformer = new TransformStream({ transform: this.audioTransform() });
            asource.pipeThrough(this.aTransformer).pipeTo(asink);  
            console.log('Audio input processing pipeline set up successfully.');
        } catch (error) {
            console.error('Error accessing audio devices:', error);
        }
    }
    Stop(): void {
        if (this.mediaStream) {
            this.mediaStream.getTracks().forEach(track => track.stop());
            console.log('Audio input stream stopped.');
        }
        if (this.audioContext) {
            this.audioContext.close();
            console.log('Audio context closed.');
        }
        this.binaryWriter.clear();
        console.log('Binary writer cleared.');
    }

    audioTransform(frame: any, controller: any) {
        return (frame, controller) => {
            try {
                const audioBuffer = new ArrayBuffer(frame.numberOfFrames * this.channels * 4); // 16000 samples, 16-bit PCM
                const float32Array: Float32Array = new Float32Array(audioBuffer);

                frame.copyTo(audioBuffer, { planeIndex: 1 });
                
                const int16Array = float32ToInt16(float32Array);

                if (this.recordEnabled) {
                    if (this.writerStartMs === 0) {
                        console.log('Starting audio write at:', Date.now());
                        this.writerStartMs = Date.now();
                    }
                    if (this.writerEndMs === 0) {
                        this.binaryWriter.write(int16Array);
                    }
                    if (Date.now() - this.writerStartMs > 10*1000 && this.writerEndMs === 0) {
                        console.log('Ending audio write at:', Date.now());
                        this.writerEndMs = Date.now();
                        const fileName = `audio_${this.writerEndMs}_${this.writerStartMs}.pcm`;
                        this.binaryWriter.finish(fileName);
                    }
                }
                
                this.emit('pcmData', int16Array);
                controller.enqueue(frame);
            } catch (error) {
                console.log("audio encode exception:", error);
            }
        }
    }

    on(event: AudioInputEvent, callback: AudioInputCallback): void {
        if (this.eventCallbacks.has(event)) {
            this.eventCallbacks.set(event, callback);
        } else {
            console.warn(`Event ${event} is not supported.`);
        }
    }
    off(event: AudioInputEvent): void {
        if (this.eventCallbacks.has(event)) {
            this.eventCallbacks.set(event, null);
        } else {
            console.warn(`Event ${event} is not supported.`);
        }
    }
    emit(event: AudioInputEvent, data: Int16Array): void {
        const callback = this.eventCallbacks.get(event);
        if (callback) {
            callback(data);
        } else {
            console.warn(`No callback registered for event ${event}.`);
        }
    }
}