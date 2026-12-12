import { parse_json } from "./json.ts";
import type { Result } from "./result.ts";
import { err } from "./result.ts";
import type { ValidationError, Validator } from "./validation.ts";

class ScriptTagNotFoundError extends Error {
  constructor(selector: string) {
    super(`<script> tag not found for selector '${selector}'`);
  }
}

/**
 * Get the parsed content of a script tag containing JSON.
 * @param selector A DOM selector string.
 */
function get_script_tag_json(
  selector: string,
): Result<unknown, ScriptTagNotFoundError | SyntaxError> {
  const el = document.querySelector(selector);
  if (!el) {
    return err(new ScriptTagNotFoundError(selector));
  }
  return parse_json(el.textContent);
}

/**
 * Get the parsed content of a script tag containing JSON.
 * @param selector - A DOM selector string.
 * @param validator - Validator for the contents of the <script> tag.
 */
export function get_script_tag_value<T>(
  selector: string,
  validator: Validator<T>,
): Result<T, ScriptTagNotFoundError | SyntaxError | ValidationError> {
  return get_script_tag_json(selector).and_then(validator);
}

/**
 * Get the containing element for an `EventTarget`.
 */
export function get_el(target: EventTarget | null): Element | null {
  if (target instanceof Node) {
    return target instanceof Element ? target : target.parentElement;
  }
  return null;
}
