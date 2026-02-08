/**
 * Voice Capture Service
 * Handles microphone input and speech recognition
 */

interface VoiceCaptureOptions {
  onResult: (transcript: string) => void;
  onError: (error: string) => void;
  onListeningChange: (listening: boolean) => void;
  language?: string;
}

export class VoiceCapture {
  private recognition: SpeechRecognition | null = null;
  private options: VoiceCaptureOptions;
  private isListening = false;

  constructor(options: VoiceCaptureOptions) {
    this.options = options;
    this.initRecognition();
  }

  private initRecognition() {
    // Check for browser support
    const SpeechRecognitionClass =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognition; webkitSpeechRecognition?: new () => SpeechRecognition }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognition }).webkitSpeechRecognition;

    if (!SpeechRecognitionClass) {
      console.error('Speech recognition not supported');
      return;
    }

    const recognition = new SpeechRecognitionClass();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = this.options.language || 'en-US';

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      const transcript = event.results[0][0].transcript;
      console.log('Speech recognized:', transcript);
      this.options.onResult(transcript);
    };

    recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      console.error('Speech recognition error:', event.error);

      let errorMessage = 'Speech recognition error';
      switch (event.error) {
        case 'not-allowed':
          errorMessage = 'Microphone access denied';
          break;
        case 'no-speech':
          errorMessage = 'No speech detected';
          break;
        case 'network':
          errorMessage = 'Network error';
          break;
        case 'audio-capture':
          errorMessage = 'No microphone found';
          break;
      }

      this.options.onError(errorMessage);
      this.isListening = false;
      this.options.onListeningChange(false);
    };

    recognition.onend = () => {
      this.isListening = false;
      this.options.onListeningChange(false);
    };

    recognition.onstart = () => {
      this.isListening = true;
      this.options.onListeningChange(true);
    };

    this.recognition = recognition;
  }

  async start(): Promise<void> {
    if (!this.recognition) {
      this.options.onError('Speech recognition not supported');
      return;
    }

    if (this.isListening) {
      return;
    }

    try {
      // Request microphone permission
      await navigator.mediaDevices.getUserMedia({ audio: true });
      this.recognition.start();
    } catch (error) {
      console.error('Failed to start recognition:', error);
      this.options.onError('Failed to access microphone');
    }
  }

  stop(): void {
    if (this.recognition && this.isListening) {
      this.recognition.stop();
    }
  }

  toggle(): void {
    if (this.isListening) {
      this.stop();
    } else {
      this.start();
    }
  }

  getIsListening(): boolean {
    return this.isListening;
  }
}

/**
 * Audio Recorder for capturing raw audio to send to Nova Sonic
 * Used as alternative to Web Speech API for better accuracy
 */
export class AudioRecorder {
  private mediaRecorder: MediaRecorder | null = null;
  private audioChunks: Blob[] = [];
  private stream: MediaStream | null = null;

  async start(): Promise<void> {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.mediaRecorder = new MediaRecorder(this.stream, {
        mimeType: 'audio/webm;codecs=opus',
      });

      this.audioChunks = [];

      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          this.audioChunks.push(event.data);
        }
      };

      this.mediaRecorder.start();
    } catch (error) {
      console.error('Failed to start recording:', error);
      throw error;
    }
  }

  stop(): Promise<Blob> {
    return new Promise((resolve, reject) => {
      if (!this.mediaRecorder) {
        reject(new Error('No recording in progress'));
        return;
      }

      this.mediaRecorder.onstop = () => {
        const audioBlob = new Blob(this.audioChunks, { type: 'audio/webm' });
        this.cleanup();
        resolve(audioBlob);
      };

      this.mediaRecorder.stop();
    });
  }

  private cleanup() {
    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop());
      this.stream = null;
    }
    this.mediaRecorder = null;
    this.audioChunks = [];
  }
}
