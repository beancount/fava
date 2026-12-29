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
  private div: HTMLDivElement;

  constructor() {
    this.div = document.createElement("div");
    this.div.className = "tooltip top";
  }

  init(node: HTMLElement): void {
    node.appendChild(this.div);
  }

  /** Set the tooltip content. */
  content(nodes: (Node | string)[]): void {
    this.div.replaceChildren(...nodes);
  }

  /**
   * Position the tooltip.
   *
   * It is moved to stay within the width of the chart and shown below the given
   * position if there is not enough space above it.
   */
  position(left: number, top: number): void {
    this.div.style.opacity = "1";
    const { offsetHeight, offsetParent, offsetWidth, style } = this.div;
    const half = offsetWidth / 2;
    const max = (offsetParent?.clientWidth ?? 0) - half;
    const x = Math.round(Math.max(half, Math.min(left, max)));
    style.left = `${x.toString()}px`;
    style.top = `${Math.round(top).toString()}px`;
    style.setProperty("--arrow-offset", `${Math.round(left - x).toString()}px`);

    const space_above =
      top +
      (offsetParent?.getBoundingClientRect().top ?? 0) -
      get_clip_top(this.div);
    this.div.classList.toggle("below", space_above < offsetHeight + 10);
  }

  /** Hide the tooltip. */
  hide(): void {
    this.div.style.opacity = "0";
  }

  /**
   * Svelte attachment to have the given element act on mouse to show a tooltip.
   *
   * The tooltip will be positioned at the cursor and is given a tooltip getter
   * per element.
   */
  following(getter: () => (Node | string)[]): Attachment<SVGElement> {
    return (node) => {
      const mouseenter = () => {
        this.content(getter());
      };
      const mousemove = (event: MouseEvent) => {
        this.position(event.offsetX, event.offsetY);
      };
      const hide = this.hide.bind(this);

      node.addEventListener("mouseenter", mouseenter);
      node.addEventListener("mousemove", mousemove);
      node.addEventListener("mouseleave", hide);

      return () => {
        node.removeEventListener("mouseenter", mouseenter);
        node.removeEventListener("mousemove", mousemove);
        node.removeEventListener("mouseleave", hide);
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
