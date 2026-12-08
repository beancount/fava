import { log_error } from "./log.ts";

/** Copy the given text to the clipboard. */
export function copy_to_clipboard(text: string): void {
  navigator.clipboard.writeText(text).catch(log_error);
}
