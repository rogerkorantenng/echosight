/**
 * Event Logger Service
 * Logs all events to the backend for analytics
 */

interface EventData {
  type: 'command' | 'error' | 'pageview' | 'action';
  command?: string;
  intent?: string;
  success?: boolean;
  error?: string;
  duration?: number;
  url?: string;
  metadata?: Record<string, any>;
}

interface QueuedEvent extends EventData {
  timestamp: string;
  sessionId: string;
}

export class EventLogger {
  private backendUrl: string;
  private sessionId: string;
  private queue: QueuedEvent[] = [];
  private isProcessing = false;
  private batchSize = 10;
  private flushInterval = 5000; // 5 seconds

  constructor() {
    this.backendUrl = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_BACKEND_URL) || 'http://localhost:8000';
    this.sessionId = this.getOrCreateSessionId();

    // Set up periodic flush
    setInterval(() => this.flush(), this.flushInterval);

    // Flush on page unload
    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', () => this.flushSync());
    }
  }

  /**
   * Log an event
   */
  async log(event: EventData): Promise<void> {
    const queuedEvent: QueuedEvent = {
      ...event,
      timestamp: new Date().toISOString(),
      sessionId: this.sessionId,
    };

    this.queue.push(queuedEvent);

    // Flush if queue is full
    if (this.queue.length >= this.batchSize) {
      await this.flush();
    }
  }

  /**
   * Flush queued events to backend
   */
  private async flush(): Promise<void> {
    if (this.isProcessing || this.queue.length === 0) {
      return;
    }

    this.isProcessing = true;
    const events = [...this.queue];
    this.queue = [];

    try {
      const response = await fetch(`${this.backendUrl}/api/events`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: this.getAuthToken(),
        },
        body: JSON.stringify({ events }),
      });

      if (!response.ok) {
        // Put events back in queue for retry
        this.queue.unshift(...events);
        console.error('Failed to flush events:', response.statusText);
      }
    } catch (error) {
      // Put events back in queue for retry
      this.queue.unshift(...events);
      console.error('Failed to flush events:', error);
    } finally {
      this.isProcessing = false;
    }
  }

  /**
   * Synchronous flush for page unload
   */
  private flushSync(): void {
    if (this.queue.length === 0) {
      return;
    }

    const events = [...this.queue];

    // Use sendBeacon for reliable delivery on page unload
    if (navigator.sendBeacon) {
      const data = JSON.stringify({ events });
      navigator.sendBeacon(`${this.backendUrl}/api/events`, data);
    }
  }

  /**
   * Get or create a session ID
   */
  private getOrCreateSessionId(): string {
    const storageKey = 'echosight_session_id';
    let sessionId = sessionStorage.getItem(storageKey);

    if (!sessionId) {
      sessionId = this.generateUUID();
      sessionStorage.setItem(storageKey, sessionId);
    }

    return sessionId;
  }

  /**
   * Get auth token from storage
   */
  private getAuthToken(): string {
    const token = localStorage.getItem('echosight_auth_token');
    return token ? `Bearer ${token}` : '';
  }

  /**
   * Generate a UUID
   */
  private generateUUID(): string {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }
}
