import { afterEach, describe, expect, it, vi } from 'vitest';
import { flyToCaret } from './caret-flight';

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

function setup() {
  document.body.innerHTML = '<span id="dot"></span><textarea id="prompt"></textarea>';
  return {
    dot: document.getElementById('dot') as HTMLElement,
    prompt: document.getElementById('prompt') as HTMLTextAreaElement,
  };
}

describe('flyToCaret', () => {
  it('focuses the prompt immediately when animations are unavailable', async () => {
    const { dot, prompt } = setup();
    await flyToCaret(dot, prompt);
    expect(document.activeElement).toBe(prompt);
    expect(document.querySelector('[data-caret-flyer]')).toBeNull();
  });

  it('flies a copy of the point, then removes it and focuses the prompt', async () => {
    const { dot, prompt } = setup();
    let finish: () => void = () => {};
    const animate = vi.fn(() => ({
      finished: new Promise<void>((resolve) => {
        finish = resolve;
      }),
      cancel: vi.fn(),
    }));
    Object.defineProperty(HTMLElement.prototype, 'animate', { value: animate, configurable: true });
    const flight = flyToCaret(dot, prompt);
    expect(document.querySelector('[data-caret-flyer]')).not.toBeNull();
    expect(document.activeElement).not.toBe(prompt);
    finish();
    await flight;
    expect(animate).toHaveBeenCalledOnce();
    expect(document.querySelector('[data-caret-flyer]')).toBeNull();
    expect(document.activeElement).toBe(prompt);
    delete (HTMLElement.prototype as { animate?: unknown }).animate;
  });

  it.each([
    ['presses a key', () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }))],
    ['presses the pointer', () => document.dispatchEvent(new Event('pointerdown'))],
  ])('stops and leaves focus alone when the visitor %s mid-flight', async (_, interact) => {
    const { dot, prompt } = setup();
    let fail: (reason: unknown) => void = () => {};
    const cancel = vi.fn(() => fail(new DOMException('Cancelled', 'AbortError')));
    const animate = vi.fn(() => ({
      finished: new Promise<void>((_resolve, reject) => {
        fail = reject;
      }),
      cancel,
    }));
    Object.defineProperty(HTMLElement.prototype, 'animate', { value: animate, configurable: true });
    const flight = flyToCaret(dot, prompt);
    interact();
    await flight;
    expect(cancel).toHaveBeenCalledOnce();
    expect(document.querySelector('[data-caret-flyer]')).toBeNull();
    expect(document.activeElement).not.toBe(prompt);
    delete (HTMLElement.prototype as { animate?: unknown }).animate;
  });
});
