import { flushSync } from "svelte";

/** Trigger some common browser events. */
export const user_events = {
  /** Blur the element. */
  blur(el: HTMLElement): void {
    el.dispatchEvent(new FocusEvent("blur"));
    flushSync();
  },
  /** Click the element. */
  click(el: HTMLElement | SVGElement): boolean {
    const event = new MouseEvent("click", { bubbles: true, cancelable: true });
    const not_prevented = el.dispatchEvent(event);
    flushSync();
    return not_prevented;
  },
  /** Trigger a dragenter event. */
  dragenter(el: HTMLElement): void {
    const event = new MouseEvent("dragenter", {
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(event, "dataTransfer", {
      value: { types: ["Files"] },
    });
    el.dispatchEvent(event);
  },
  /** Focus the element. */
  focus(input: HTMLInputElement): void {
    input.dispatchEvent(new FocusEvent("focus"));
    flushSync();
  },
  /** Trigger a keydown event. */
  keydown(
    input: HTMLInputElement,
    key: string,
    eventInitDict: KeyboardEventInit = {},
  ): boolean {
    const event = new KeyboardEvent("keydown", {
      key,
      bubbles: true,
      cancelable: true,
      ...eventInitDict,
    });
    const not_prevented = input.dispatchEvent(event);
    flushSync();
    return not_prevented;
  },
  /** Trigger a mousedown event. */
  mousedown(el: HTMLElement, eventInitDict: MouseEventInit = {}): void {
    el.dispatchEvent(
      new MouseEvent("mousedown", { bubbles: true, ...eventInitDict }),
    );
    flushSync();
  },
  /** Trigger a pointerdown event. */
  pointerdown(
    el: HTMLElement | SVGElement,
    eventInitDict: PointerEventInit = {},
  ): void {
    el.dispatchEvent(
      new PointerEvent("pointerdown", { bubbles: true, ...eventInitDict }),
    );
    flushSync();
  },
  /** Trigger a pointermove event. */
  pointermove(
    el: HTMLElement | SVGElement,
    eventInitDict: PointerEventInit = {},
  ): void {
    el.dispatchEvent(
      new PointerEvent("pointermove", { bubbles: true, ...eventInitDict }),
    );
    flushSync();
  },
  /** Type a value into the input, as a user would. */
  type(input: HTMLInputElement, value: string): void {
    input.value = value;
    input.dispatchEvent(new InputEvent("input", { bubbles: true }));
    flushSync();
  },
};
