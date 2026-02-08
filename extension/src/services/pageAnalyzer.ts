/**
 * Page Analyzer Service
 * Handles page screenshot capture and element detection
 */

interface InteractiveElement {
  type: 'button' | 'link' | 'input' | 'select' | 'textarea';
  text: string;
  ariaLabel?: string;
  id?: string;
  className?: string;
  rect: DOMRect;
  visible: boolean;
}

export class PageAnalyzer {
  /**
   * Capture screenshot of current viewport
   * Returns base64 encoded image
   */
  async captureScreenshot(): Promise<string> {
    return new Promise((resolve, reject) => {
      // Use chrome.tabs.captureVisibleTab from background script
      chrome.runtime.sendMessage(
        { type: 'CAPTURE_SCREENSHOT' },
        (response) => {
          if (response?.success) {
            resolve(response.screenshot);
          } else {
            // Fallback: use html2canvas if available
            reject(new Error('Screenshot capture not available'));
          }
        }
      );
    });
  }

  /**
   * Get all interactive elements on the page
   */
  async getInteractiveElements(): Promise<InteractiveElement[]> {
    const elements: InteractiveElement[] = [];

    // Buttons
    document.querySelectorAll('button, [role="button"]').forEach((el) => {
      const htmlEl = el as HTMLElement;
      if (this.isVisible(htmlEl)) {
        elements.push({
          type: 'button',
          text: this.getElementText(htmlEl),
          ariaLabel: htmlEl.getAttribute('aria-label') || undefined,
          id: htmlEl.id || undefined,
          className: htmlEl.className || undefined,
          rect: htmlEl.getBoundingClientRect(),
          visible: true,
        });
      }
    });

    // Links
    document.querySelectorAll('a[href]').forEach((el) => {
      const htmlEl = el as HTMLAnchorElement;
      if (this.isVisible(htmlEl)) {
        elements.push({
          type: 'link',
          text: this.getElementText(htmlEl),
          ariaLabel: htmlEl.getAttribute('aria-label') || undefined,
          id: htmlEl.id || undefined,
          className: htmlEl.className || undefined,
          rect: htmlEl.getBoundingClientRect(),
          visible: true,
        });
      }
    });

    // Input fields
    document.querySelectorAll('input, textarea, select').forEach((el) => {
      const htmlEl = el as HTMLInputElement;
      if (this.isVisible(htmlEl)) {
        const type = el.tagName.toLowerCase() as 'input' | 'textarea' | 'select';
        elements.push({
          type,
          text: htmlEl.placeholder || htmlEl.name || htmlEl.id || '',
          ariaLabel:
            htmlEl.getAttribute('aria-label') ||
            this.getAssociatedLabel(htmlEl) ||
            undefined,
          id: htmlEl.id || undefined,
          className: htmlEl.className || undefined,
          rect: htmlEl.getBoundingClientRect(),
          visible: true,
        });
      }
    });

    return elements;
  }

  /**
   * Find element by text content or aria-label
   */
  findElementByText(text: string): HTMLElement | null {
    const normalizedText = text.toLowerCase().trim();

    // Try buttons first
    const buttons = document.querySelectorAll('button, [role="button"]');
    for (const btn of buttons) {
      const btnText = this.getElementText(btn as HTMLElement).toLowerCase();
      const ariaLabel = btn.getAttribute('aria-label')?.toLowerCase() || '';

      if (btnText.includes(normalizedText) || ariaLabel.includes(normalizedText)) {
        return btn as HTMLElement;
      }
    }

    // Try links
    const links = document.querySelectorAll('a[href]');
    for (const link of links) {
      const linkText = this.getElementText(link as HTMLElement).toLowerCase();
      const ariaLabel = link.getAttribute('aria-label')?.toLowerCase() || '';

      if (linkText.includes(normalizedText) || ariaLabel.includes(normalizedText)) {
        return link as HTMLElement;
      }
    }

    // Try any clickable element
    const clickables = document.querySelectorAll('[onclick], [role="button"], [tabindex]');
    for (const el of clickables) {
      const elText = this.getElementText(el as HTMLElement).toLowerCase();
      if (elText.includes(normalizedText)) {
        return el as HTMLElement;
      }
    }

    return null;
  }

  /**
   * Find form field by label or placeholder
   */
  findFormField(label: string): HTMLInputElement | HTMLTextAreaElement | null {
    const normalizedLabel = label.toLowerCase().trim();

    const inputs = document.querySelectorAll('input, textarea');
    for (const input of inputs) {
      const htmlInput = input as HTMLInputElement;

      // Check placeholder
      if (htmlInput.placeholder?.toLowerCase().includes(normalizedLabel)) {
        return htmlInput;
      }

      // Check associated label
      const associatedLabel = this.getAssociatedLabel(htmlInput);
      if (associatedLabel?.toLowerCase().includes(normalizedLabel)) {
        return htmlInput;
      }

      // Check aria-label
      const ariaLabel = htmlInput.getAttribute('aria-label');
      if (ariaLabel?.toLowerCase().includes(normalizedLabel)) {
        return htmlInput;
      }

      // Check name/id
      if (
        htmlInput.name?.toLowerCase().includes(normalizedLabel) ||
        htmlInput.id?.toLowerCase().includes(normalizedLabel)
      ) {
        return htmlInput;
      }
    }

    return null;
  }

  /**
   * Get the main content area of the page
   */
  getMainContent(): string {
    // Try to find main content area
    const mainSelectors = [
      'main',
      '[role="main"]',
      'article',
      '.content',
      '.main-content',
      '#content',
      '#main',
    ];

    for (const selector of mainSelectors) {
      const el = document.querySelector(selector);
      if (el) {
        return this.getTextContent(el as HTMLElement);
      }
    }

    // Fallback to body
    return this.getTextContent(document.body);
  }

  /**
   * Get clean text content from an element
   */
  private getTextContent(element: HTMLElement): string {
    // Clone element to avoid modifying DOM
    const clone = element.cloneNode(true) as HTMLElement;

    // Remove script, style, nav, header, footer elements
    const removeSelectors = [
      'script',
      'style',
      'nav',
      'header',
      'footer',
      'aside',
      '.ad',
      '.advertisement',
      '[role="navigation"]',
      '[role="banner"]',
      '[role="contentinfo"]',
    ];

    removeSelectors.forEach((selector) => {
      clone.querySelectorAll(selector).forEach((el) => el.remove());
    });

    // Get text content and clean it up
    let text = clone.textContent || '';
    text = text.replace(/\s+/g, ' ').trim();

    return text;
  }

  private isVisible(element: HTMLElement): boolean {
    const style = window.getComputedStyle(element);
    const rect = element.getBoundingClientRect();

    return (
      style.display !== 'none' &&
      style.visibility !== 'hidden' &&
      parseFloat(style.opacity) > 0 &&
      rect.width > 0 &&
      rect.height > 0
    );
  }

  private getElementText(element: HTMLElement): string {
    // Try aria-label first
    const ariaLabel = element.getAttribute('aria-label');
    if (ariaLabel) return ariaLabel;

    // Try inner text
    const text = element.textContent?.trim();
    if (text) return text;

    // Try title
    const title = element.getAttribute('title');
    if (title) return title;

    // Try value for inputs
    if (element instanceof HTMLInputElement) {
      return element.value || element.placeholder || '';
    }

    return '';
  }

  private getAssociatedLabel(input: HTMLInputElement | HTMLTextAreaElement): string | null {
    // Check for associated label element
    if (input.id) {
      const label = document.querySelector(`label[for="${input.id}"]`);
      if (label) return label.textContent?.trim() || null;
    }

    // Check for parent label
    const parentLabel = input.closest('label');
    if (parentLabel) {
      return parentLabel.textContent?.trim() || null;
    }

    return null;
  }
}
