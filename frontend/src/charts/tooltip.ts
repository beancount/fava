import type { Attachment } from "svelte/attachments";

/** Get the top of the visible area, considering all ancestors that cut off content. */
function get_clip_top(element: Element): number {
  let top = 0;
  let parent = element.parentElement;
  while (parent) {
    if (getComputedStyle(parent).overflowY !== "visible") {
      top = Math.max(top, parent.getBoundingClientRect().top);
    }
    parent = parent.parentElement;
  }
  return top;
}

/** A tooltip, a light wrapper around a `<div>` that's added to the `<body>` */
export class Tooltip {
  #div: HTMLDivElement;

  /** Whether the last press was a touch. */
  #touch = false;

  constructor() {
    this.#div = document.createElement("div");
    this.#div.className = "tooltip top";
    // On touch devices, the tooltip can contain a link, see `on_tap`.
    this.#div.addEventListener("click", this.hide);
  }

  /** Svelte attachment to add the tooltip to the given element. */
  init: Attachment = (node) => {
    node.appendChild(this.#div);

    const hide_on_pointerdown = (event: PointerEvent) => {
      this.#touch = event.pointerType === "touch";
      if (!this.#div.contains(event.target as Node | null)) {
        this.hide();
      }
    };

    document.addEventListener("pointerdown", hide_on_pointerdown);
    return () => {
      document.removeEventListener("pointerdown", hide_on_pointerdown);
    };
  };

  /** Set the tooltip content. */
  content(nodes: (Node | string)[]): void {
    this.#div.replaceChildren(...nodes);
  }

  /**
   * Position the tooltip.
   *
   * It is moved to stay within the width of the chart and shown below the given
   * position if there is not enough space above it.
   */
  position(left: number, top: number): void {
    const { offsetHeight, offsetParent, offsetWidth, style } = this.#div;
    style.visibility = "visible";
    const half = offsetWidth / 2;
    const max = (offsetParent?.clientWidth ?? 0) - half;
    const x = Math.round(Math.max(half, Math.min(left, max)));
    style.left = `${x.toString()}px`;
    style.top = `${Math.round(top).toString()}px`;
    style.setProperty("--arrow-offset", `${Math.round(left - x).toString()}px`);

    const space_above =
      top +
      (offsetParent?.getBoundingClientRect().top ?? 0) -
      get_clip_top(this.#div);
    this.#div.classList.toggle("below", space_above < offsetHeight + 10);
  }

  /** Hide the tooltip. */
  hide = (): void => {
    this.#div.style.visibility = "hidden";
  };

  /**
   * Svelte attachment to show a tooltip when tapping the element on touch devices.
   *
   * If the element is in or contains a link, the tap does not follow it but the
   * tooltip links to it instead.
   */
  on_tap(getter: () => (Node | string)[]): Attachment<SVGElement> {
    return (node) => {
      const click = (event: MouseEvent) => {
        if (!this.#touch) {
          return;
        }
        event.preventDefault();
        const href = (
          node.closest("a") ?? node.querySelector("a")
        )?.getAttribute("href");
        if (href != null) {
          const link = document.createElement("a");
          link.href = href;
          link.append(...getter());
          this.content([link]);
        } else {
          this.content(getter());
        }
        this.position(event.offsetX, event.offsetY);
      };

      node.addEventListener("click", click);

      return () => {
        node.removeEventListener("click", click);
        this.hide();
      };
    };
  }

  /**
   * Svelte attachment to have the given element act on mouse to show a tooltip.
   *
   * The tooltip will be positioned at the cursor and is given a tooltip getter
   * per element. On touch devices, it is shown on tap, see `on_tap`.
   */
  following(getter: () => (Node | string)[]): Attachment<SVGElement> {
    return (node) => {
      const pointerenter = (event: PointerEvent) => {
        if (event.pointerType !== "touch") {
          this.content(getter());
        }
      };
      const pointermove = (event: PointerEvent) => {
        if (event.pointerType !== "touch") {
          this.position(event.offsetX, event.offsetY);
        }
      };
      const pointerleave = this.hide;
      const remove_on_tap = this.on_tap(getter)(node);

      node.addEventListener("pointerenter", pointerenter);
      node.addEventListener("pointermove", pointermove);
      node.addEventListener("pointerleave", pointerleave);

      return () => {
        node.removeEventListener("pointerenter", pointerenter);
        node.removeEventListener("pointermove", pointermove);
        node.removeEventListener("pointerleave", pointerleave);
        remove_on_tap?.();
      };
    };
  }
}

/** Some small utilities to create tooltip contents. */
export const domHelpers = {
  /** Create a <br> element. */
  br: () => document.createElement("br"),
  /** Create a <em> element with the given content. */
  em: (content) => {
    const em = document.createElement("em");
    em.textContent = content;
    return em;
  },
} satisfies Record<string, (x: string) => HTMLElement>;

export type TooltipContent = (HTMLElement | string)[];

/**
 * A function to find the closest node to the pointer.
 *
 * Returns the position of the node, the node itself, and a function to create
 * the content to show in the tooltip for it.
 */
export type TooltipFindNode = (
  x_pointer: number,
  y_pointer: number,
) =>
  | [x: number, y: number, node: unknown, content: () => TooltipContent]
  | undefined;
