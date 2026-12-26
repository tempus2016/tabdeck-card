// Server-side Jinja template rendering for badges and visibility conditions.
// Home Assistant renders templates over the websocket (`render_template`), so
// results arrive asynchronously. This module owns the subscription bookkeeping
// and caches the latest rendered value per template, fail-closed until rendered.

export type SubscribeFn = (
  template: string,
  onResult: (result: any) => void,
  onError: () => void,
) => () => void;

// A SubscribeFn over Home Assistant's `render_template` websocket command.
// `getHass` is read per call so a replaced connection is picked up.
// Templates get a `user` variable: the name of the logged-in user, as in Home
// Assistant's own markdown card.
export function makeHassSubscribe(getHass: () => any): SubscribeFn {
  return (template, onResult, onError) => {
    const hass = getHass();
    const conn = hass?.connection;
    if (!conn?.subscribeMessage) {
      onError();
      return () => {};
    }
    let unsubbed = false;
    let realUnsub: (() => void) | undefined;
    Promise.resolve(
      conn.subscribeMessage(
        (msg: any) => {
          if (msg && msg.error !== undefined) onError();
          else onResult(msg?.result);
        },
        { type: "render_template", template, variables: { user: hass.user?.name }, report_errors: true },
      ),
    )
      .then((u: any) => {
        realUnsub = u;
        if (unsubbed) u?.();
      })
      .catch(() => onError());
    return () => {
      unsubbed = true;
      realUnsub?.();
    };
  };
}

export function isTemplate(s: unknown): s is string {
  return typeof s === "string" && (s.includes("{{") || s.includes("{%"));
}

// Mirrors Home Assistant's `result_as_boolean`: booleans pass through, numbers
// are truthy when non-zero, strings match HA's truthy token set.
function asBool(value: any): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") {
    return ["1", "true", "yes", "on", "enable"].includes(value.trim().toLowerCase());
  }
  return false;
}

interface Entry {
  unsub: () => void;
  result?: any;
  hasResult: boolean;
  error: boolean;
}

export class TemplateRenderer extends EventTarget {
  private _subscribe: SubscribeFn;
  private _entries = new Map<string, Entry>();
  // Results from before pause(), for display only, until a new answer arrives.
  private _last = new Map<string, any>();

  constructor(subscribe: SubscribeFn) {
    super();
    this._subscribe = subscribe;
  }

  // Reconcile live subscriptions with the desired set of template strings.
  track(templates: string[]): void {
    const desired = new Set(templates.filter((t) => !!t));

    for (const [tpl, entry] of this._entries) {
      if (!desired.has(tpl)) {
        entry.unsub();
        this._entries.delete(tpl);
      }
    }
    for (const tpl of this._last.keys()) if (!desired.has(tpl)) this._last.delete(tpl);

    for (const tpl of desired) {
      if (this._entries.has(tpl)) continue;
      const entry: Entry = { unsub: () => {}, hasResult: false, error: false };
      this._entries.set(tpl, entry);
      entry.unsub = this._subscribe(
        tpl,
        (result) => {
          // A late message from a dropped subscription.
          if (this._entries.get(tpl) !== entry) return;
          this._last.delete(tpl);
          entry.result = result;
          entry.hasResult = true;
          entry.error = false;
          this.dispatchEvent(new CustomEvent("change", { detail: { template: tpl } }));
        },
        () => {
          if (this._entries.get(tpl) !== entry) return;
          this._last.delete(tpl);
          entry.error = true;
          entry.hasResult = false;
          entry.result = undefined;
          this.dispatchEvent(new CustomEvent("change", { detail: { template: tpl } }));
        },
      );
    }
  }

  // Latest rendered value, or undefined while pending or errored.
  result(tpl: string): any {
    const e = this._entries.get(tpl);
    if (!e || e.error || !e.hasResult) return undefined;
    return e.result;
  }

  // The value to show: like result(), but after pause() the last rendered value
  // stands in until the new one arrives. Never use it for conditions.
  display(tpl: string): any {
    const e = this._entries.get(tpl);
    if (e?.hasResult) return e.result;
    return e?.error ? undefined : this._last.get(tpl);
  }

  // Tracked, with neither a result nor an error yet.
  pending(tpl: string): boolean {
    const e = this._entries.get(tpl);
    return !!e && !e.hasResult && !e.error;
  }

  // Fail-closed boolean: false until a truthy value has rendered.
  boolean(tpl: string): boolean {
    const e = this._entries.get(tpl);
    if (!e || e.error || !e.hasResult) return false;
    return asBool(e.result);
  }

  // Drop every subscription but keep the results for display(). track()
  // subscribes again.
  pause(): void {
    for (const [tpl, e] of this._entries) {
      e.unsub();
      if (e.hasResult) this._last.set(tpl, e.result);
    }
    this._entries.clear();
  }

  destroy(): void {
    for (const e of this._entries.values()) e.unsub();
    this._entries.clear();
    this._last.clear();
  }
}
