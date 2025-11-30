// js/SoundManager.js

/**
 * Manages procedural sound effects using the Web Audio API.
 * @class
 */
class SoundManager {
    /**
     * Creates an instance of SoundManager.
     */
    constructor() {
        // Use the vendor-prefixed version if necessary
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        
        /**
         * The primary Web Audio API context.
         * @type {AudioContext}
         */
        this.audioContext = new AudioContext();

        /**
         * Global gain node for volume control (default to 0.1 gain).
         * @type {GainNode}
         */
        this.globalGain = this.audioContext.createGain();
        this.globalGain.gain.setValueAtTime(0.1, this.audioContext.currentTime);
        this.globalGain.connect(this.audioContext.destination);

        // State to track if the context has been resumed
        this.isContextResumed = this.audioContext.state === 'running';

        // Bind the resume context method
        this.resumeContext = this.resumeContext.bind(this);
    }

    /**
     * Resumes the AudioContext if it is suspended, typically required
     * after the first user interaction in modern browsers.
     */
    resumeContext() {
        if (this.audioContext.state === 'suspended') {
            this.audioContext.resume().then(() => {
                this.isContextResumed = true;
                console.log('AudioContext resumed.');
            });
        } else if (this.audioContext.state === 'running') {
            this.isContextResumed = true;
        }
    }

    /**
     * Generates white noise with a low-pass filter sweep for a 'dig' or 'thud' sound.
     */
    playDig() {
        if (!this.isContextResumed) return;

        const context = this.audioContext;
        const now = context.currentTime;
        const duration = 0.1;
        const startGain = 0.5;

        // 1. Noise generation
        const bufferSize = context.sampleRate * duration;
        const buffer = context.createBuffer(1, bufferSize, context.sampleRate);
        const output = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            output[i] = Math.random() * 2 - 1;
        }
        const noise = context.createBufferSource();
        noise.buffer = buffer;
        noise.start(now);
        noise.stop(now + duration);

        // 2. LowPass Filter
        const filter = context.createBiquadFilter();
        filter.type = 'lowpass';

        // Random starting frequency for slight variation
        const startFreq = 800 + Math.random() * 400; // 800Hz to 1200Hz
        filter.frequency.setValueAtTime(startFreq, now);
        // Ramp frequency down quickly
        filter.frequency.exponentialRampToValueAtTime(10, now + duration); 

        // 3. Gain envelope (VCA)
        const gainNode = context.createGain();
        gainNode.gain.setValueAtTime(startGain, now);
        // Exponential decay
        gainNode.gain.exponentialRampToValueAtTime(0.001, now + duration); 

        // Connections: Noise -> Filter -> Gain -> GlobalGain
        noise.connect(filter);
        filter.connect(gainNode);
        gainNode.connect(this.globalGain);
    }

    /**
     * Generates a sine wave that ramps up in frequency for a 'spawn' sound.
     */
    playSpawn() {
        if (!this.isContextResumed) return;

        const context = this.audioContext;
        const now = context.currentTime;
        const duration = 0.2;
        
        // 1. Oscillator (Sine)
        const osc = context.createOscillator();
        osc.type = 'sine';
        
        // Frequency sweep: 400Hz up to 800Hz
        osc.frequency.setValueAtTime(400, now);
        osc.frequency.linearRampToValueAtTime(800, now + duration);

        // 2. Gain envelope (VCA)
        const gainNode = context.createGain();
        gainNode.gain.setValueAtTime(0.4, now);
        // Volume ramps down to 0
        gainNode.gain.linearRampToValueAtTime(0.0001, now + duration); 

        // Connections and start/stop
        osc.connect(gainNode);
        gainNode.connect(this.globalGain);

        osc.start(now);
        osc.stop(now + duration);
    }

    /**
     * Generates a square wave with short decay for a 'hit' sound.
     */
    playHit() {
        if (!this.isContextResumed) return;

        const context = this.audioContext;
        const now = context.currentTime;
        const duration = 0.1;

        // 1. Oscillator (Square)
        const osc = context.createOscillator();
        osc.type = 'square';
        
        // High pitch with slight randomness
        const pitch = 800 + Math.random() * 400; // 800Hz to 1200Hz
        osc.frequency.setValueAtTime(pitch, now);
        
        // 2. Gain envelope (VCA)
        const gainNode = context.createGain();
        gainNode.gain.setValueAtTime(0.3, now);
        // Short decay
        gainNode.gain.exponentialRampToValueAtTime(0.001, now + duration); 

        // Connections and start/stop
        osc.connect(gainNode);
        gainNode.connect(this.globalGain);

        osc.start(now);
        osc.stop(now + duration);
    }
}