/**
 * Nova Service
 * Handles all interactions with Amazon Nova AI models
 */

// Types
interface Intent {
  action: string;
  target?: string;
  data?: Record<string, string>;
  confidence: number;
}


export class NovaService {
  private backendUrl: string;

  constructor() {
    // Use backend as proxy for Nova API calls
    this.backendUrl = import.meta.env?.VITE_BACKEND_URL || 'http://localhost:8000';
  }

  /**
   * Parse user intent from voice command using Nova Lite
   */
  async parseIntent(command: string): Promise<Intent> {
    const response = await fetch(`${this.backendUrl}/api/nova/parse-intent`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ command }),
    });

    if (!response.ok) {
      throw new Error('Failed to parse intent');
    }

    return response.json();
  }

  /**
   * Describe an image/screenshot using Nova Multimodal
   */
  async describeImage(imageBase64: string): Promise<string> {
    const response = await fetch(`${this.backendUrl}/api/nova/describe-image`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        image: imageBase64,
        prompt: 'Describe this webpage for a visually impaired user. Include the main content, navigation elements, and any important buttons or links.',
      }),
    });

    if (!response.ok) {
      throw new Error('Failed to describe image');
    }

    const data = await response.json();
    return data.description;
  }

  /**
   * Extract main content from a page screenshot
   */
  async extractContent(imageBase64: string): Promise<string> {
    const response = await fetch(`${this.backendUrl}/api/nova/extract-content`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        image: imageBase64,
        prompt: 'Extract and read the main text content from this webpage. Focus on articles, paragraphs, and important information. Skip navigation and ads.',
      }),
    });

    if (!response.ok) {
      throw new Error('Failed to extract content');
    }

    const data = await response.json();
    return data.content;
  }

  /**
   * Get interactive elements from a page screenshot
   */
  async getInteractiveElements(imageBase64: string): Promise<any[]> {
    const response = await fetch(`${this.backendUrl}/api/nova/get-elements`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        image: imageBase64,
        prompt: 'Identify all interactive elements on this page: buttons, links, form fields, and other clickable items. Return their labels and approximate positions.',
      }),
    });

    if (!response.ok) {
      throw new Error('Failed to get elements');
    }

    const data = await response.json();
    return data.elements;
  }

  /**
   * Convert text to speech using Nova Sonic
   */
  async textToSpeech(text: string): Promise<ArrayBuffer> {
    const response = await fetch(`${this.backendUrl}/api/nova/tts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text }),
    });

    if (!response.ok) {
      throw new Error('Failed to convert text to speech');
    }

    return response.arrayBuffer();
  }

  /**
   * Convert speech to text using Nova Sonic
   */
  async speechToText(audioBlob: Blob): Promise<string> {
    const formData = new FormData();
    formData.append('audio', audioBlob);

    const response = await fetch(`${this.backendUrl}/api/nova/stt`, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      throw new Error('Failed to convert speech to text');
    }

    const data = await response.json();
    return data.transcript;
  }

  /**
   * Plan a multi-step task using Nova Lite
   */
  async planTask(task: string, pageContext: any): Promise<any[]> {
    const response = await fetch(`${this.backendUrl}/api/nova/plan-task`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        task,
        pageContext,
      }),
    });

    if (!response.ok) {
      throw new Error('Failed to plan task');
    }

    const data = await response.json();
    return data.steps;
  }

  /**
   * Execute UI automation using Nova Act
   */
  async executeAction(action: any, pageContext: any): Promise<any> {
    const response = await fetch(`${this.backendUrl}/api/nova/execute-action`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        action,
        pageContext,
      }),
    });

    if (!response.ok) {
      throw new Error('Failed to execute action');
    }

    return response.json();
  }
}
