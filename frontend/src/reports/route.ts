import { type Component, mount, unmount } from "svelte";

import { _ } from "../i18n.ts";
import { get_script_tag_value } from "../lib/dom.ts";
import { fetch_text } from "../lib/fetch.ts";
import { string } from "../lib/validation.ts";
import { read_mtime } from "../stores/mtime.ts";
import ReportLoadError from "./ReportLoadError.svelte";
import { current_url, ReportUrl, report_url_context } from "./report-url.ts";
import { updateable_props } from "./route.svelte.ts";

export interface BaseRoute {
  /**
   * Load data and render the component for this route to the given target.
   *
   * If the signal is aborted, loading is cancelled and nothing is rendered.
   */
  render(
    target: HTMLElement,
    url: URL,
    signal: AbortSignal,
    previous?: RenderedReport,
  ): RenderedReport | Promise<RenderedReport>;
}

/** A rendered report. */
export class RenderedReport {
  readonly route: BaseRoute;
  readonly report_url: ReportUrl;
  readonly title: string;
  readonly destroy: () => void;

  constructor(
    route: BaseRoute,
    report_url: ReportUrl,
    title: string,
    destroy: () => void,
  ) {
    this.route = route;
    this.report_url = report_url;
    this.title = title;
    this.destroy = destroy;
  }
}

/** A frontend-rendered report. */
class FrontendRenderedReport<T> extends RenderedReport {
  readonly component: Record<string, unknown>;
  readonly update_props: (v: T) => void;

  constructor(
    route: BaseRoute,
    report_url: ReportUrl,
    title: string,
    component: Record<string, unknown>,
    update_props: (v: T) => void,
  ) {
    super(route, report_url, title, () => {
      void unmount(component);
    });
    this.component = component;
    this.update_props = update_props;
  }
}

/** A report using backend-rendered HTML. */
class BackendRenderedReport extends RenderedReport {
  constructor(route: BaseRoute, report_url: ReportUrl, target: HTMLElement) {
    const title = get_script_tag_value("#page-title", string).unwrap_or(
      "ERROR: reading #page-title failed.",
    );
    super(route, report_url, title, () => {
      target.innerHTML = "";
    });
  }
}

/**
 * Load HTML for a report that is rendered in the backend.
 */
class BackendRoute implements BaseRoute {
  async render(
    target: HTMLElement,
    url: URL,
    signal: AbortSignal,
    previous?: RenderedReport,
  ): Promise<RenderedReport> {
    if (previous == null) {
      // Nothing to do on the first render.
      return new BackendRenderedReport(this, current_url, target);
    }
    const get_url = new URL(url);
    get_url.searchParams.set("partial", "true");
    const content = await fetch_text(get_url, { signal });
    signal.throwIfAborted();
    if (previous.route !== this) {
      previous.destroy();
    }
    target.innerHTML = content;
    read_mtime(signal);

    return new BackendRenderedReport(this, current_url, target);
  }
}

/**
 * Render an error message.
 */
export class ErrorRoute implements BaseRoute {
  private readonly error: Error;

  constructor(error: Error) {
    this.error = error;
  }

  render(
    target: HTMLElement,
    url: URL,
    _signal: AbortSignal,
    previous?: RenderedReport,
  ): RenderedReport {
    previous?.destroy();
    const instance = mount(ReportLoadError, {
      target,
      props: { title: url.pathname, error: this.error },
    });
    return new RenderedReport(this, current_url, _("Error"), () => {
      void unmount(instance);
    });
  }
}

export const backend_route = new BackendRoute();

export interface FrontendRoute extends BaseRoute {
  /** URL slug of this report. */
  readonly report: string;
}

/** This class pairs the components and their load functions to use them in a type-safe way. */
// The base type for the component props needs to be typed as Record<string,any> to allow for T
// to be correctly inferred from the imported svelte components
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export class Route<T extends Record<string, any>> implements FrontendRoute {
  readonly report: string;
  private readonly Component: Component<T>;
  private readonly load: (url: URL, signal: AbortSignal) => T | Promise<T>;
  readonly get_title: (props: T) => string;

  /**
   * Create a new frontend-rendered route.
   * @param report URL slug of this report.
   * @param Component the component to render for this report.
   * @param load function to load the necessary data - should pass the signal to fetches.
   * @param get_title function to get the page title.
   */
  constructor(
    report: string,
    Component: Component<T>,
    load: (url: URL, signal: AbortSignal) => T | Promise<T>,
    get_title: (props: T) => string,
  ) {
    this.report = report;
    this.Component = Component;
    this.load = load;
    this.get_title = get_title;
  }

  #rendered_by_this(
    report: RenderedReport | undefined,
  ): report is FrontendRenderedReport<T> {
    return report instanceof FrontendRenderedReport && report.route === this;
  }

  async render(
    target: HTMLElement,
    url: URL,
    signal: AbortSignal,
    previous?: RenderedReport,
  ): Promise<RenderedReport> {
    const raw_props = await this.load(url, signal);
    signal.throwIfAborted();
    const title = this.get_title(raw_props);
    if (this.#rendered_by_this(previous)) {
      previous.report_url.url.set(url);
      previous.update_props(raw_props);
      return new FrontendRenderedReport(
        this,
        previous.report_url,
        title,
        previous.component,
        previous.update_props,
      );
    }
    previous?.destroy();
    const [props, update_props] = updateable_props(raw_props);
    const report_url = new ReportUrl(url);
    const context = report_url_context(report_url);
    const component = mount(this.Component, { target, props, context });
    return new FrontendRenderedReport(
      this,
      report_url,
      title,
      component,
      update_props,
    );
  }
}

type NoProps = Record<string, never>;

const noload = () => ({});

/** A frontend rendered route that does not need to load any props. */
export class DatalessRoute extends Route<NoProps> {
  constructor(
    report: string,
    Component: Component<NoProps>,
    get_title: () => string,
  ) {
    super(report, Component, noload, get_title);
  }
}
