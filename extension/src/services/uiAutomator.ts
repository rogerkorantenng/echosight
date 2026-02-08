/**
 * UI Automator Service
 * Handles DOM interactions and automation
 */

import { PageAnalyzer } from './pageAnalyzer';

interface FormData {
  [key: string]: string;
}

export class UIAutomator {
  private pageAnalyzer: PageAnalyzer;

  constructor() {
    this.pageAnalyzer = new PageAnalyzer();
  }

  /**
   * Click an element by text content
   */
  async clickElement(target: string): Promise<void> {
    const element = this.pageAnalyzer.findElementByText(target);

    if (!element) {
      throw new Error(`Could not find element: ${target}`);
    }

    // Highlight element briefly
    this.highlightElement(element);

    // Scroll into view
    element.scrollIntoView({ behavior: 'smooth', block: 'center' });

    // Wait for scroll
    await this.delay(300);

    // Simulate click
    element.focus();
    element.click();

    // Remove highlight
    setTimeout(() => this.removeHighlight(element), 1000);
  }

  /**
   * Fill form fields with provided data
   */
  async fillForm(data: FormData): Promise<void> {
    for (const [label, value] of Object.entries(data)) {
      const field = this.pageAnalyzer.findFormField(label);

      if (!field) {
        console.warn(`Could not find field: ${label}`);
        continue;
      }

      // Highlight field
      this.highlightElement(field);

      // Scroll into view
      field.scrollIntoView({ behavior: 'smooth', block: 'center' });
      await this.delay(200);

      // Focus and fill
      field.focus();

      if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
        // Clear existing value
        field.value = '';

        // Type each character with slight delay for natural feel
        for (const char of value) {
          field.value += char;
          field.dispatchEvent(new Event('input', { bubbles: true }));
          await this.delay(30);
        }

        // Trigger change event
        field.dispatchEvent(new Event('change', { bubbles: true }));
      }

      // Remove highlight
      setTimeout(() => this.removeHighlight(field), 500);
      await this.delay(200);
    }
  }

  /**
   * Navigate to a section or link on the page
   */
  async navigate(target: string): Promise<void> {
    const normalizedTarget = target.toLowerCase().trim();

    // Try to find a link first
    const links = document.querySelectorAll('a[href]');
    for (const link of links) {
      const linkText = link.textContent?.toLowerCase() || '';
      const ariaLabel = link.getAttribute('aria-label')?.toLowerCase() || '';
      const href = (link as HTMLAnchorElement).href.toLowerCase();

      if (
        linkText.includes(normalizedTarget) ||
        ariaLabel.includes(normalizedTarget) ||
        href.includes(normalizedTarget)
      ) {
        this.highlightElement(link as HTMLElement);
        (link as HTMLAnchorElement).click();
        return;
      }
    }

    // Try to find a section/heading
    const headings = document.querySelectorAll('h1, h2, h3, h4, h5, h6');
    for (const heading of headings) {
      if (heading.textContent?.toLowerCase().includes(normalizedTarget)) {
        heading.scrollIntoView({ behavior: 'smooth', block: 'start' });
        this.highlightElement(heading as HTMLElement);
        setTimeout(() => this.removeHighlight(heading as HTMLElement), 2000);
        return;
      }
    }

    throw new Error(`Could not find navigation target: ${target}`);
  }

  /**
   * Scroll the page
   */
  async scroll(direction: 'up' | 'down' | 'top' | 'bottom'): Promise<void> {
    const scrollAmount = window.innerHeight * 0.8;

    switch (direction) {
      case 'up':
        window.scrollBy({ top: -scrollAmount, behavior: 'smooth' });
        break;
      case 'down':
        window.scrollBy({ top: scrollAmount, behavior: 'smooth' });
        break;
      case 'top':
        window.scrollTo({ top: 0, behavior: 'smooth' });
        break;
      case 'bottom':
        window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
        break;
    }
  }

  /**
   * Type text into the currently focused element
   */
  async type(text: string): Promise<void> {
    const activeElement = document.activeElement;

    if (
      !(activeElement instanceof HTMLInputElement) &&
      !(activeElement instanceof HTMLTextAreaElement)
    ) {
      throw new Error('No text input is currently focused');
    }

    for (const char of text) {
      activeElement.value += char;
      activeElement.dispatchEvent(new Event('input', { bubbles: true }));
      await this.delay(30);
    }

    activeElement.dispatchEvent(new Event('change', { bubbles: true }));
  }

  /**
   * Press a key
   */
  async pressKey(key: string): Promise<void> {
    const keyMap: { [key: string]: string } = {
      enter: 'Enter',
      tab: 'Tab',
      escape: 'Escape',
      space: ' ',
      backspace: 'Backspace',
      delete: 'Delete',
      up: 'ArrowUp',
      down: 'ArrowDown',
      left: 'ArrowLeft',
      right: 'ArrowRight',
    };

    const keyCode = keyMap[key.toLowerCase()] || key;
    const activeElement = document.activeElement || document.body;

    activeElement.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: keyCode,
        bubbles: true,
        cancelable: true,
      })
    );

    activeElement.dispatchEvent(
      new KeyboardEvent('keyup', {
        key: keyCode,
        bubbles: true,
        cancelable: true,
      })
    );
  }

  /**
   * Select an option from a dropdown
   */
  async selectOption(selector: string, optionText: string): Promise<void> {
    const field = this.pageAnalyzer.findFormField(selector);

    if (!(field instanceof HTMLSelectElement)) {
      throw new Error(`Could not find select element: ${selector}`);
    }

    const normalizedOption = optionText.toLowerCase().trim();
    let found = false;

    for (const option of field.options) {
      if (option.text.toLowerCase().includes(normalizedOption)) {
        field.value = option.value;
        field.dispatchEvent(new Event('change', { bubbles: true }));
        found = true;
        break;
      }
    }

    if (!found) {
      throw new Error(`Could not find option: ${optionText}`);
    }
  }

  /**
   * Highlight an element to show user what's being interacted with
   */
  private highlightElement(element: HTMLElement): void {
    element.classList.add('echosight-highlight');
  }

  /**
   * Remove highlight from element
   */
  private removeHighlight(element: HTMLElement): void {
    element.classList.remove('echosight-highlight');
  }

  /**
   * Delay helper
   */
  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
