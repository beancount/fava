/**
 * Routing
 *
 * Fava intercepts all clicks on links and will in most cases asynchronously
 * load the content of the page and replace the <article> contents with them.
 */

import { tick } from "svelte";
import { get as store_get } from "svelte/store";

import { handle_extension_page_load } from "./extensions.ts";
import { get_url_path } from "./helpers.ts";
import { get_el } from "./lib/dom.ts";
import { assert_is_error } from "./lib/errors.ts";
import { LoadingState } from "./lib/loading-state.ts";
import { number, object } from "./lib/validation.ts";
import { log_error } from "./log.ts";
import {
  type FavaQueryParameters,
  set_query_param,
  without_view_only_params,
} from "./reports/query-params.ts";
import { current_url } from "./reports/report-url.ts";
import type { RenderedReport } from "./reports/route.ts";
import {
  backend_route,
  ErrorRoute,
  type FrontendRoute,
} from "./reports/route.ts";
import { has_changes, raw_page_title } from "./sidebar/page-title.ts";
import { has_current_mtime } from "./stores/mtime.ts";

/**
 * The Navigation API, which handles most routing if available.
 *
 * Browsers without it (Safari < 26.2, Firefox < 147) get a fallback that handles link
 * clicks and popstate.
 */
const navigation_api = "navigation" in globalThis ? navigation : null;

/**
 * Whether going from one URL to the other needs the report to be loaded - this is not
 * the case if only the hash or view-only parameters change.
 */
const needs_load = (current: URL, target: URL) =>
  target.pathname !== current.pathname ||
  without_view_only_params(target).toString() !==
    without_view_only_params(current).toString();

/**
 * The scroll position of the <article> that is stored in the state of history entries.
 */
class FavaNavigationState {
  #scroll_top_validator = object({ fava_article_scroll_top: number });

  /** Get the stored scroll position for a history entry (or the default). */
  get_scroll_top(
    entry: NavigationDestination | NavigationHistoryEntry,
    default_value: "keep" | "top",
  ): "keep" | "top" | number {
    return this.#scroll_top_validator(entry.getState())
      .map((state) => state.fava_article_scroll_top)
      .unwrap_or(default_value);
  }

  /** Get the stored scroll position for the current history entry (or the default). */
  get_current_scroll_top(
    default_value: "keep" | "top",
  ): "keep" | "top" | number {
    const entry = navigation_api?.currentEntry;
    return entry ? this.get_scroll_top(entry, default_value) : default_value;
  }

  /** Store the scroll position for the current history entry. */
  save_scroll_top(scroll_top: number): void {
    const entry = navigation_api?.currentEntry;
    if (entry) {
      const state: unknown = entry.getState();
      navigation_api.updateCurrentEntry({
        state: {
          ...(typeof state === "object" ? state : null),
          fava_article_scroll_top: scroll_top,
        },
      });
    }
  }
}

const fava_navigation_state = new FavaNavigationState();

/**
 * Handler for the `committed` promise of navigations started by the router, which is
 * rejected if the navigation is cancelled (e.g. on unsaved changes).
 */
const ignore_cancelled = () => {
  // nothing to do, the page and URL are kept.
};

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

/**
 * The Fava router - this is used via the `router` singleton below.
 *
 * This supports browsers with and without the Navigation API. In the latter, it might
 * be buggy / less capable. Can be tested in Firefox by setting
 * `dom.navigation.webidl.enabled` to `false` in `about:config`.
 *
 * Some different kinds of navigation it handles, to test manually:
 *
 * - Link to another report or page: load it and scroll to the top.
 * - Link to the current URL, `router.reload()`: reload the report, keeping the scroll
 *   position.
 * - Link that only changes view-only parameters (`chart`, `charts`, `query_string`, ...):
 *   update the URL without loading.
 * - Hash link (e.g. `#add-transaction`): open the modal without loading.
 * - Closing a modal (`close_overlay`): go back if the previous entry is the URL
 *   without the hash, otherwise replace the current entry.
 * - Back or forward: load across reports or filters, only update the URL between
 *   hash and view-only entries (modals open or close). Loads restore the scroll
 *   position of the <article>, which is also restored on a full page reload (both only
 *   with the Navigation API).
 * - `router.navigate(url)` (e.g. changing time, account or filter): load, unless only
 *   the hash or view-only parameters change.
 * - Unsaved changes (editor, import): confirm before leaving; cancelling keeps the
 *   page and URL. Leaving the page entirely triggers the beforeunload prompt.
 * - Navigating again while a report is loading: a navigation that loads replaces the
 *   load, without an error page. Others (e.g. opening a modal) let it finish.
 * - Left to the browser: the browser's reload button, links with `data-remote`,
 *   downloads, form submissions, URLs outside of this ledger, modifier-key clicks and
 *   `target="_blank"`.
 */
export class Router {
  /** The current URL - internal, only to be changed by `#set_current`. */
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

    if (!navigation_api && !window.navigator.userAgent.includes("jsdom")) {
      console.warn(
        "Running in a browser without Navigation API, router might be less capable and buggy.",
      );
    }

    this.#current = new URL(window.location.href);
    current_url.url.set(this.#current);
  }

  /** The current URL - a copy, so it is safe to modify. */
  get current(): URL {
    return new URL(this.#current);
  }

  /** Set the current URL. */
  #set_current(url: URL) {
    if (this.#current.href !== url.href) {
      this.#current = url;
      current_url.url.set(this.#current);
      this.#update_report_url();
    }
  }

  /**
   * Pass changes of the current URL that need no load (view-only parameters, hash) to
   * the shown report. Other changes reach it when the report for them is rendered.
   */
  #update_report_url(): void {
    const report_url = this.#current_report?.report_url;
    if (report_url == null) {
      return;
    }
    const $url = store_get(report_url.url);
    const current = this.#current;
    if ($url.href !== current.href && !needs_load($url, current)) {
      report_url.url.set(current);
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
    const hash = this.#current.hash.slice(1);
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
  async #render_route(url: URL): Promise<boolean> {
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
        route.render(this.#article, url, signal, previous),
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
      );
    }
    this.#loading_url = undefined;
    this.#update_report_url();
    raw_page_title.set(this.#current_report.title);
    return true;
  }

  #beforeunload = (event: BeforeUnloadEvent) => {
    const leave_message = this.#should_interrupt({ current: this.#current });
    if (leave_message != null) {
      event.preventDefault();
    }
  };

  /** Fallback without the Navigation API: handle going back or forward. */
  #popstate = (): void => {
    const target = new URL(window.location.href);
    if (needs_load(this.#current, target)) {
      this.#load_url(target).catch(log_error);
    } else {
      this.#set_current(target);
    }
  };

  /*
   * Fallback without the Navigation API: intercept all clicks on links (<a>) and
   * .navigate() to the link instead.
   *
   * Doesn't intercept if
   *  - a button different from the main button is used,
   *  - a modifier key is pressed,
   *  - the link is a fragment link other than a modal,
   *  - the link has a `data-remote` or `download` attribute,
   *  - the link is opened in another browsing context (`target` other than `_self`),
   *    or
   *  - the link points to a URL outside of this ledger.
   */
  #intercept_link_click = (event: PointerEvent): void => {
    // closest('a') does not include SVGAElement in the response type, so override
    // https://github.com/microsoft/TypeScript/issues/51844
    const link: unknown = get_el(event.target)?.closest("a");
    if (!(link instanceof HTMLAnchorElement || link instanceof SVGAElement)) {
      return;
    }
    const href =
      link instanceof HTMLAnchorElement ? link.href : link.href.baseVal;
    const url = new URL(href, window.location.href);
    if (
      event.button !== 0 ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.defaultPrevented ||
      (link.getAttribute("href")?.charAt(0) === "#" &&
        !url.hash.startsWith("#context-") &&
        url.hash !== "#add-transaction" &&
        url.hash !== "#export") ||
      link.hasAttribute("data-remote") ||
      link.hasAttribute("download") ||
      !["", "_self"].includes(
        link.getAttribute("target")?.toLowerCase() ?? "",
      ) ||
      url.origin !== window.location.origin ||
      get_url_path(url).is_err
    ) {
      return;
    }

    event.preventDefault();
    this.navigate(url);
  };

  /**
   * Handle all navigations in this window: link clicks, router.navigate(), going back
   * or forward and history entries.
   *
   * Links that are opened elsewhere (modifier keys, target=_blank) do not fire this
   * event and it cannot intercept cross-origin ones, so those need no special handling.
   */
  #on_navigate = (event: NavigateEvent): void => {
    const { destination, navigationType } = event;
    this.#save_scroll_top();
    if (
      !event.canIntercept ||
      event.formData != null ||
      event.downloadRequest != null ||
      event.sourceElement?.closest("[data-remote], [download]") ||
      (navigationType === "reload" && event.userInitiated)
    ) {
      return;
    }
    const target = new URL(destination.url);
    if (get_url_path(target).is_err) {
      return;
    }
    const current = this.#current;

    const is_reload =
      navigationType === "reload" ||
      (!destination.sameDocument && target.href === current.href);
    const keep_scroll = is_reload && this.#loading_url == null;
    const scroll = keep_scroll
      ? "keep"
      : navigationType === "traverse"
        ? fava_navigation_state.get_scroll_top(destination, "top")
        : "top";
    const load =
      is_reload ||
      ((!destination.sameDocument || navigationType === "traverse") &&
        needs_load(current, target));

    if (!load) {
      if (!destination.sameDocument) {
        event.intercept({ scroll: "manual", focusReset: "manual" });
      }
      return;
    }

    if (event.cancelable) {
      const leave_message = this.#should_interrupt({ current, target });
      if (leave_message != null && !window.confirm(leave_message)) {
        event.preventDefault();
        return;
      }
    }

    event.intercept({
      scroll: keep_scroll ? "manual" : "after-transition",
      focusReset: "manual",
      handler: async () => this.#render_url(target, scroll),
    });
  };

  /**
   * This should be called once when the page has been loaded. Initializes the
   * router and takes over clicking on links.
   */
  async init(frontend_routes: FrontendRoute[]): Promise<void> {
    this.#frontend_routes = frontend_routes;

    if (navigation_api) {
      navigation_api.addEventListener("navigate", this.#on_navigate);
      navigation_api.addEventListener("currententrychange", () => {
        const url = navigation_api.currentEntry?.url;
        if (url != null) {
          this.#set_current(new URL(url));
        }
      });
    } else {
      window.addEventListener("popstate", this.#popstate);
      document.addEventListener("click", this.#intercept_link_click);
    }

    await this.#render_url(
      this.#current,
      fava_navigation_state.get_current_scroll_top("keep"),
    );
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
   * Loads the page at URL if that is needed (reloads it if it is the current URL),
   * otherwise (only the hash or view-only parameters changed) only pushes a new
   * history item and updates the current url.
   */
  navigate(url: string | URL): void {
    const target =
      url instanceof URL ? url : new URL(url, window.location.href);
    if (navigation_api) {
      navigation_api.navigate(target).committed?.catch(ignore_cancelled);
    } else if (
      target.href === this.#current.href ||
      needs_load(this.#current, target)
    ) {
      this.#load_url(target).catch(log_error);
    } else {
      // Without the Navigation API we cannot inspect the preceding entry
      // when closing a modal. Remember if we only added a fragment.
      const added_hash = target.href === this.#current.href + target.hash;
      window.history.pushState(added_hash ? "fava-overlay" : null, "", target);
      this.#set_current(target);
    }
  }

  /**
   * Go to the page at `url`, pushing a history entry for it if not there yet.
   *
   * Like the Navigation API, this commits the URL before loading the page.
   *
   * This is the fallback without the Navigation API.
   */
  async #load_url(url: URL): Promise<void> {
    const leave_message = this.#should_interrupt({
      current: this.#current,
      target: url,
    });
    if (leave_message != null && !window.confirm(leave_message)) {
      return;
    }

    const keep_scroll =
      url.href === this.#current.href && this.#loading_url == null;
    if (url.href !== window.location.href) {
      window.history.pushState(null, "", url);
    }
    this.#set_current(url);
    await this.#render_url(url, keep_scroll ? "keep" : "top");
  }

  /**
   * Replace `<article>` contents with the page at `url`.
   *
   * Might render in the frontend or load the whole page contents.
   */
  async #render_url(url: URL, scroll: "keep" | "top" | number): Promise<void> {
    if (await this.#render_route(url)) {
      if (scroll === "top") {
        this.#article.scroll(0, 0);
      }
      has_changes.set(false);
      handle_extension_page_load();
      if (typeof scroll === "number") {
        tick()
          .then(() => {
            this.#article.scrollTop = scroll;
          })
          .catch(log_error);
      } else {
        this.#scroll_to_hash();
      }
    }
  }

  /**
   * Store the scroll position of the <article> in the state of the current entry.
   */
  #save_scroll_top(): void {
    if (this.#loading_url == null) {
      fava_navigation_state.save_scroll_top(this.#article.scrollTop);
    }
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
    const target = new URL(this.#current);
    set_query_param(target, key, value);
    if (target.href !== this.#current.href) {
      this.navigate(target);
    }
  }

  /**
   * Close the modal overlay, resolving once the URL change has been committed.
   */
  close_overlay = async (): Promise<void> => {
    if (this.#current.hash) {
      const target = new URL(this.#current);
      target.hash = "";
      if (navigation_api?.currentEntry != null && navigation_api.canGoBack) {
        const entries = navigation_api.entries();
        const previous_entry = entries[navigation_api.currentEntry.index - 1];
        if (previous_entry?.url === target.href) {
          await navigation_api.back().committed?.catch(ignore_cancelled);
          return;
        }
      }
      if (navigation_api) {
        await navigation_api
          .navigate(target, { history: "replace" })
          .committed?.catch(ignore_cancelled);
      } else if (window.history.state === "fava-overlay") {
        await new Promise<void>((resolve) => {
          window.addEventListener(
            "popstate",
            () => {
              resolve();
            },
            { once: true },
          );
          window.history.back();
        });
      } else {
        window.history.replaceState(null, "", target);
        this.#set_current(target);
      }
    }
  };

  /*
   * Reload the page (or restart loading the one that is currently loading).
   */
  reload = (): void => {
    if (navigation_api) {
      navigation_api.reload().committed?.catch(ignore_cancelled);
    } else {
      this.#load_url(this.#current).catch(log_error);
    }
  };
}

/** The Fava router. */
export const router = new Router();
