/**
 * Routing
 *
 * Fava intercepts all clicks on links and will in most cases asynchronously
 * load the content of the page and replace the <article> contents with them.
 */

import { handle_extension_page_load } from "./extensions.ts";
import { get_url_path } from "./helpers.ts";
import { get_el } from "./lib/dom.ts";
import { assert_is_error } from "./lib/errors.ts";
import { LoadingState } from "./lib/loading-state.ts";
import { set_local_storage_synced_store_from_json } from "./lib/store.ts";
import { log_error } from "./log.ts";
import type { RenderedReport } from "./reports/route.ts";
import {
  backend_route,
  ErrorRoute,
  type FrontendRoute,
} from "./reports/route.ts";
import { has_changes, raw_page_title } from "./sidebar/page-title.ts";
import { has_current_mtime } from "./stores/mtime.ts";
import { current_url } from "./stores/url.ts";

/** Whether this is a left-button click without any modifier keys pressed. */
const is_normal_click = (event: MouseEvent) =>
  event.button === 0 &&
  !event.altKey &&
  !event.ctrlKey &&
  !event.metaKey &&
  !event.shiftKey;

/** Whether this is an external link or has the `data-remote` attribute */
const is_external_link = (link: HTMLAnchorElement | SVGAElement) =>
  link.hasAttribute("data-remote") ||
  (link instanceof HTMLAnchorElement &&
    (link.host !== window.location.host || !link.protocol.startsWith("http")));

/** The navigation API is still rather new so only optionally depend on it for now. */
const navigation_api = "navigation" in globalThis ? navigation : null;

/**
 * The various query parameters used in Fava.
 */
type FavaQueryParameters =
  | "account"
  | "chart"
  | "charts"
  | "conversion"
  | "extract_filename"
  | "extract_importer"
  | "filter"
  | "interval"
  | "query_string"
  | "time";

/** Set a query parameter, mutating the URL in place. */
export function set_query_param(
  url: URL,
  key: FavaQueryParameters,
  value: string,
): void {
  if (value) {
    url.searchParams.set(key, value);
  } else {
    url.searchParams.delete(key);
  }
}

/**
 * Set a localStorage-synced store from the `set` and `value` URL parameters.
 *
 * This allows links (e.g. sidebar links) to set stored options like the entry
 * types shown in the journal: `?set=journal-show&value=["pending"]`.
 * Returns a copy of the URL with these parameters removed.
 */
export function apply_store_search_params(url: URL): URL {
  const key = url.searchParams.get("set");
  if (key == null) {
    return url;
  }
  const value = url.searchParams.get("value");
  if (value == null || !set_local_storage_synced_store_from_json(key, value)) {
    log_error(`Could not set stored value '${key}' to '${value ?? ""}'.`);
  }
  const target = new URL(url);
  target.searchParams.delete("set");
  target.searchParams.delete("value");
  return target;
}

/** These URL parameters only change the view of the current page. */
const view_only_search_param_names = ["chart", "charts", "query_string"];
const without_view_only_params = (url: URL) => {
  const copy = new URL(url);
  for (const name of view_only_search_param_names) {
    copy.searchParams.delete(name);
  }
  return copy.href;
};

/** Whether the URLs differ only in view-only parameters, which needs no reload. */
function is_view_only_change(current: URL, target: URL): boolean {
  if (current.href === target.href) {
    return false;
  }
  return without_view_only_params(current) === without_view_only_params(target);
}

export const loading_state = new LoadingState();
/** Whether the logo should be spinning to indicate that something is loading. */
export const is_loading = loading_state.is_loading;

interface InterruptHandlerContext {
  /** Current URL. */
  current: URL;
  /** Target URL - not present on unload. */
  target?: URL;
}

type InterruptHandler = (context: InterruptHandlerContext) => string | null;

export class Router {
  /** The current URL - internal, should always be accessed by getter/setter. */
  #current: URL;

  /** The <article> element. */
  #article: HTMLElement;

  /** The frontend rendered routes. */
  #frontend_routes: FrontendRoute[] = [];

  /** The currently rendered route. */
  #current_report?: RenderedReport | undefined;

  /** Controller to abort the currently loading route (if any). */
  #abort_controller?: AbortController | undefined;

  /** The URL of the currently loading route (if any). */
  #loading_url?: URL | undefined;

  /**
   * Function to intercept navigation, e.g., when there are unsaved changes.
   *
   * If they return a string, that is displayed to the user in an alert to
   * confirm navigation.
   */
  #interrupt_handlers = new Set<InterruptHandler>();

  constructor() {
    const article = document.querySelector("article");
    if (!article) {
      throw new Error("<article> element is missing from markup");
    }
    this.#article = article;

    this.#current = new URL(window.location.href);
    current_url.set(this.#current);
  }

  /** The current URL. */
  get current(): URL {
    return this.#current;
  }

  /** Set the current URL. */
  private set current(url: URL) {
    if (this.#current.href !== url.href) {
      this.#current = url;
      current_url.set(url);
    }
  }

  /**
   * Whether an interrupt handler is active like on the editor or import report.
   * Avoid auto-reloading in that case.
   */
  get has_interrupt_handler(): boolean {
    return this.#interrupt_handlers.size > 0;
  }

  /**
   * Whether a route is currently loading and all the data that it has received
   * is for the current ledger mtime.
   */
  get has_current_pending_load(): boolean {
    return (
      this.#loading_url != null &&
      this.#abort_controller != null &&
      has_current_mtime(this.#abort_controller.signal)
    );
  }

  /**
   * Add an interrupt handler. Returns a function that removes it.
   *
   * This can be used in a Svelte $effect to only add it when needed.
   */
  add_interrupt_handler(handler: InterruptHandler): () => void {
    this.#interrupt_handlers.add(handler);
    window.addEventListener("beforeunload", this.#beforeunload);

    return () => {
      this.#interrupt_handlers.delete(handler);
      if (!this.has_interrupt_handler) {
        window.removeEventListener("beforeunload", this.#beforeunload);
      }
    };
  }

  /**
   * Check whether any of the registered interruptHandlers wants to stop
   * navigation.
   */
  #should_interrupt(context: InterruptHandlerContext): string | null {
    for (const handler of this.#interrupt_handlers) {
      const leave_message = handler(context);
      if (leave_message != null) {
        return leave_message;
      }
    }
    return null;
  }

  /**
   * Scroll to the element that the hash of the current URL refers to (if any).
   */
  #scroll_to_hash(): void {
    const hash = this.current.hash.slice(1);
    if (hash) {
      document.getElementById(hash)?.scrollIntoView();
    }
  }

  /**
   * Render the route for the given URL.
   *
   * Aborts any route that is still loading. Returns false if this render was
   * itself aborted by a subsequent one.
   */
  async #render_route(url: URL, before_render?: () => void): Promise<boolean> {
    this.#abort_controller?.abort();
    const controller = new AbortController();
    this.#abort_controller = controller;
    const { signal } = controller;
    this.#loading_url = url;

    const previous = this.#current_report;
    const relative_path = get_url_path(url).unwrap();
    const report = relative_path.slice(0, relative_path.indexOf("/"));
    const route =
      this.#frontend_routes.find((r) => r.report === report) ?? backend_route;

    try {
      this.#current_report = await loading_state.await(
        route.render(this.#article, url, signal, previous, before_render),
      );
    } catch (error: unknown) {
      if (signal.aborted) {
        return false;
      }
      assert_is_error(error);
      const error_route = new ErrorRoute(error);
      this.#current_report = error_route.render(
        this.#article,
        url,
        signal,
        previous,
        before_render,
      );
    }
    this.#loading_url = undefined;
    raw_page_title.set(this.#current_report.title);
    return true;
  }

  #beforeunload = (event: BeforeUnloadEvent) => {
    const leave_message = this.#should_interrupt({ current: this.current });
    if (leave_message != null) {
      event.preventDefault();
    }
  };

  #popstate = (): void => {
    const target = new URL(window.location.href);
    // Compare to a route that is still loading to abort it if we moved away.
    const current = this.#loading_url ?? this.current;
    if (
      (target.pathname !== current.pathname ||
        target.search !== current.search) &&
      !is_view_only_change(current, target)
    ) {
      this.#load_url(target).catch(log_error);
    } else {
      this.current = target;
    }
  };

  /*
   * Intercept all clicks on links (<a>) and .navigate() to the link instead.
   *
   * Doesn't intercept if
   *  - a button different from the main button is used,
   *  - a modifier key is pressed,
   *  - the link starts with a hash '#', or
   *  - the link has a `data-remote` attribute.
   */
  #intercept_link_click = (event: PointerEvent): void => {
    // closest('a') does not include SVGAElement in the response type, so override
    // https://github.com/microsoft/TypeScript/issues/51844
    const link: unknown = get_el(event.target)?.closest("a");
    if (!(link instanceof HTMLAnchorElement || link instanceof SVGAElement)) {
      return;
    }
    if (!is_normal_click(event)) {
      return;
    }
    if (event.defaultPrevented) {
      return;
    }
    if (link.getAttribute("href")?.charAt(0) === "#") {
      return;
    }
    if (is_external_link(link)) {
      return;
    }

    event.preventDefault();
    const href =
      link instanceof HTMLAnchorElement ? link.href : link.href.baseVal;

    this.navigate(href);
  };

  /**
   * Synchronize the current URL if an external router (e.g. an extension module with its own router) pushes or replaces a history entry.
   * Navigating in the history (going back or forward) is handled by the popstate event.
   *
   * The router must maintain an up-to-date URL, otherwise changing global filters (time, account, filter) would redirect to a stale URL.
   */
  #on_navigate = (event: NavigateEvent): void => {
    if (
      event.destination.sameDocument &&
      (event.navigationType === "push" || event.navigationType === "replace")
    ) {
      this.current = new URL(event.destination.url);
    }
  };

  /**
   * This should be called once when the page has been loaded. Initializes the
   * router and takes over clicking on links.
   */
  async init(frontend_routes: FrontendRoute[]): Promise<void> {
    this.#frontend_routes = frontend_routes;

    window.addEventListener("popstate", this.#popstate);
    document.addEventListener("click", this.#intercept_link_click);
    navigation_api?.addEventListener("navigate", this.#on_navigate);

    const current = apply_store_search_params(this.current);
    if (current.href !== this.current.href) {
      window.history.replaceState(null, "", current);
      this.current = current;
    }

    if (await this.#render_route(this.current)) {
      handle_extension_page_load();
      this.#scroll_to_hash();
    }
  }

  /**
   * Remove the event listeners added in `init` - only needed in tests.
   */
  destroy(): void {
    window.removeEventListener("popstate", this.#popstate);
    document.removeEventListener("click", this.#intercept_link_click);
    navigation_api?.removeEventListener("navigate", this.#on_navigate);
  }

  /**
   * Go to URL.
   *
   * If load is `true`, load the page at URL, otherwise only push
   * a new history item update and update the current url.
   */
  navigate(url: string | URL, load = true): void {
    const target = apply_store_search_params(
      url instanceof URL ? url : new URL(url, window.location.href),
    );
    if (load && !is_view_only_change(this.current, target)) {
      this.#load_url(target).catch(log_error);
    } else {
      window.history.pushState(null, "", target);
      this.current = target;
    }
  }

  /**
   * Replace `<article>` contents with the page at `url`.
   *
   * Might render in the frontend or load the whole page contents.
   */
  async #load_url(url: URL): Promise<void> {
    const leave_message = this.#should_interrupt({
      current: this.current,
      target: url,
    });
    if (leave_message != null && !window.confirm(leave_message)) {
      return;
    }

    const is_reload = url.href === this.current.href;
    const before_render = is_reload
      ? undefined
      : () => {
          // Push state and set current URL after loading the data but before rendering.
          this.#article.scroll(0, 0);
          if (url.href !== window.location.href) {
            window.history.pushState(null, "", url);
          }
          this.current = url;
        };
    if (!(await this.#render_route(url, before_render))) {
      return;
    }

    has_changes.set(false);
    handle_extension_page_load();
    this.#scroll_to_hash();
  }

  /**
   * Set the URL parameter and push a history state for it if changed.
   */
  set_search_param(key: "charts", value: "false" | ""): void;
  set_search_param(
    key:
      | "account"
      | "conversion"
      | "filter"
      | "interval"
      | "query_string"
      | "time",
    value: string,
  ): void;
  set_search_param(key: FavaQueryParameters, value: string): void {
    const target = new URL(this.current);
    set_query_param(target, key, value);
    if (target.href !== this.current.href) {
      this.navigate(target);
    }
  }

  /**
   * Close the modal overlay.
   */
  close_overlay = (): void => {
    if (this.current.hash) {
      const target = new URL(this.current);
      target.hash = "";
      if (navigation_api?.currentEntry != null && navigation_api.canGoBack) {
        const entries = navigation_api.entries();
        const previous_entry = entries[navigation_api.currentEntry.index - 1];
        if (previous_entry?.url === target.href) {
          navigation_api.back();
          return;
        }
      }
      this.navigate(target, false);
    }
  };

  /*
   * Reload the page (or restart loading the one that is currently loading).
   */
  reload = (): void => {
    this.#load_url(this.#loading_url ?? this.current).catch(log_error);
  };
}

/** The Fava router. */
export const router = new Router();
