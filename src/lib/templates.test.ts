import { describe, it, expect, vi } from "vitest";
import { isTemplate, makeHassSubscribe, TemplateRenderer, type SubscribeFn } from "./templates";

describe("isTemplate", () => {
  it("detects {{ }} and {% %} markers", () => {
    expect(isTemplate("{{ states('sensor.x') }}")).toBe(true);
    expect(isTemplate("{% if true %}1{% endif %}")).toBe(true);
  });
  it("treats plain strings and entity ids as non-templates", () => {
    expect(isTemplate("sensor.unread")).toBe(false);
    expect(isTemplate("5")).toBe(false);
    expect(isTemplate(undefined as any)).toBe(false);
  });
});

describe("makeHassSubscribe", () => {
  function fakeHass(user?: { id: string; name: string }) {
    const subscribeMessage = vi.fn((_cb: any, _msg: any) => Promise.resolve(() => {}));
    return { hass: { user, connection: { subscribeMessage } }, subscribeMessage };
  }

  it("passes the logged-in user's name to the template as `user`", () => {
    const { hass, subscribeMessage } = fakeHass({ id: "abc123", name: "Alex" });
    makeHassSubscribe(() => hass)("{{ user }}", vi.fn(), vi.fn());
    expect(subscribeMessage.mock.calls[0][1]).toEqual({
      type: "render_template",
      template: "{{ user }}",
      variables: { user: "Alex" },
      report_errors: true,
    });
  });

  it("still subscribes when there is no user", () => {
    const { hass, subscribeMessage } = fakeHass();
    const onError = vi.fn();
    makeHassSubscribe(() => hass)("{{ 1 }}", vi.fn(), onError);
    expect(subscribeMessage).toHaveBeenCalledTimes(1);
    expect(subscribeMessage.mock.calls[0][1].variables.user).toBeUndefined();
    expect(onError).not.toHaveBeenCalled();
  });

  it("reports an error without a connection", () => {
    const onError = vi.fn();
    makeHassSubscribe(() => undefined)("{{ user }}", vi.fn(), onError);
    expect(onError).toHaveBeenCalledTimes(1);
  });
});

// A controllable fake subscribe adapter: records subscriptions and lets the
// test push results/errors and observe unsubscribes.
function fakeSubscribe() {
  const subs = new Map<string, any>();
  const subscribe: SubscribeFn = (template, onResult, onError) => {
    const unsub = vi.fn();
    subs.set(template, { onResult, onError, unsub });
    return unsub;
  };
  return { subscribe, subs };
}

describe("TemplateRenderer", () => {
  it("subscribes to each tracked template once", () => {
    const { subscribe, subs } = fakeSubscribe();
    const r = new TemplateRenderer(subscribe);
    r.track(["{{ a }}", "{{ b }}", "{{ a }}"]);
    expect([...subs.keys()].sort()).toEqual(["{{ a }}", "{{ b }}"]);
  });

  it("caches results and reports them via result()", () => {
    const { subscribe, subs } = fakeSubscribe();
    const r = new TemplateRenderer(subscribe);
    r.track(["{{ a }}"]);
    expect(r.result("{{ a }}")).toBeUndefined();
    subs.get("{{ a }}")!.onResult("42");
    expect(r.result("{{ a }}")).toBe("42");
  });

  it("emits a change event when a result arrives", () => {
    const { subscribe, subs } = fakeSubscribe();
    const r = new TemplateRenderer(subscribe);
    const onChange = vi.fn();
    r.addEventListener("change", onChange);
    r.track(["{{ a }}"]);
    subs.get("{{ a }}")!.onResult("x");
    expect(onChange).toHaveBeenCalled();
  });

  it("boolean() is fail-closed until a truthy result renders", () => {
    const { subscribe, subs } = fakeSubscribe();
    const r = new TemplateRenderer(subscribe);
    r.track(["{{ a }}"]);
    expect(r.boolean("{{ a }}")).toBe(false); // pending
    subs.get("{{ a }}")!.onResult(true);
    expect(r.boolean("{{ a }}")).toBe(true);
    subs.get("{{ a }}")!.onResult("off");
    expect(r.boolean("{{ a }}")).toBe(false); // HA renders booleans as "off"/"on" strings
    subs.get("{{ a }}")!.onResult("on");
    expect(r.boolean("{{ a }}")).toBe(true);
  });

  it("treats errors as fail-closed", () => {
    const { subscribe, subs } = fakeSubscribe();
    const r = new TemplateRenderer(subscribe);
    r.track(["{{ bad }}"]);
    subs.get("{{ bad }}")!.onResult(true);
    expect(r.boolean("{{ bad }}")).toBe(true);
    subs.get("{{ bad }}")!.onError();
    expect(r.boolean("{{ bad }}")).toBe(false);
    expect(r.result("{{ bad }}")).toBeUndefined();
  });

  it("unsubscribes templates dropped from the tracked set", () => {
    const { subscribe, subs } = fakeSubscribe();
    const r = new TemplateRenderer(subscribe);
    r.track(["{{ a }}", "{{ b }}"]);
    const aUnsub = subs.get("{{ a }}")!.unsub;
    r.track(["{{ b }}"]);
    expect(aUnsub).toHaveBeenCalledTimes(1);
    expect(r.result("{{ a }}")).toBeUndefined();
  });

  it("destroy() unsubscribes everything", () => {
    const { subscribe, subs } = fakeSubscribe();
    const r = new TemplateRenderer(subscribe);
    r.track(["{{ a }}", "{{ b }}"]);
    const unsubs = [...subs.values()].map((s) => s.unsub);
    r.destroy();
    for (const u of unsubs) expect(u).toHaveBeenCalledTimes(1);
  });

  it("pause() unsubscribes everything and keeps results for display only", () => {
    const { subscribe, subs } = fakeSubscribe();
    const r = new TemplateRenderer(subscribe);
    r.track(["{{ a }}", "{{ b }}"]);
    subs.get("{{ a }}")!.onResult("on");
    const unsubs = [...subs.values()].map((s) => s.unsub);
    r.pause();
    for (const u of unsubs) expect(u).toHaveBeenCalledTimes(1);
    r.track(["{{ a }}", "{{ b }}"]);
    expect(r.display("{{ a }}")).toBe("on");
    expect(r.display("{{ b }}")).toBeUndefined();
    expect(r.result("{{ a }}")).toBeUndefined();
    expect(r.boolean("{{ a }}")).toBe(false);
  });

  it("a fresh result replaces the last one, even when falsy, and an error clears it", () => {
    const { subscribe, subs } = fakeSubscribe();
    const r = new TemplateRenderer(subscribe);
    const all = ["{{ a }}", "{{ b }}", "{{ c }}"];
    r.track(all);
    for (const t of all) subs.get(t)!.onResult("old");
    r.pause();
    r.track(all);
    subs.get("{{ a }}")!.onResult("new");
    subs.get("{{ b }}")!.onResult(null);
    subs.get("{{ c }}")!.onError();
    expect(r.display("{{ a }}")).toBe("new");
    expect(r.display("{{ b }}")).toBeNull();
    expect(r.display("{{ c }}")).toBeUndefined();
    // The error also holds for the next return.
    r.pause();
    r.track(all);
    expect(r.display("{{ b }}")).toBeNull();
    expect(r.display("{{ c }}")).toBeUndefined();
  });

  it("keeps the last result when paused again before an answer", () => {
    const { subscribe, subs } = fakeSubscribe();
    const r = new TemplateRenderer(subscribe);
    r.track(["{{ a }}"]);
    subs.get("{{ a }}")!.onResult(0);
    r.pause();
    r.track(["{{ a }}"]);
    r.pause();
    r.track(["{{ a }}"]);
    expect(r.display("{{ a }}")).toBe(0);
  });

  it("ignores late messages from an old subscription", () => {
    const { subscribe, subs } = fakeSubscribe();
    const r = new TemplateRenderer(subscribe);
    const onChange = vi.fn();
    r.track(["{{ a }}"]);
    const old = subs.get("{{ a }}")!;
    old.onResult("x");
    r.addEventListener("change", onChange);
    r.pause();
    old.onResult("late");
    old.onError();
    expect(r.display("{{ a }}")).toBe("x");
    r.track(["{{ a }}"]);
    old.onResult("late");
    old.onError();
    expect(r.display("{{ a }}")).toBe("x");
    expect(r.pending("{{ a }}")).toBe(true);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("destroy() and track() without the template drop the last result", () => {
    const { subscribe, subs } = fakeSubscribe();
    const r = new TemplateRenderer(subscribe);
    r.track(["{{ a }}"]);
    subs.get("{{ a }}")!.onResult("x");
    r.pause();
    r.track([]);
    expect(r.display("{{ a }}")).toBeUndefined();
    r.track(["{{ a }}"]);
    subs.get("{{ a }}")!.onResult("x");
    r.pause();
    r.destroy();
    expect(r.display("{{ a }}")).toBeUndefined();
  });

  it("pending() is true only between track() and the first answer", () => {
    const { subscribe, subs } = fakeSubscribe();
    const r = new TemplateRenderer(subscribe);
    expect(r.pending("{{ a }}")).toBe(false);
    r.track(["{{ a }}", "{{ b }}"]);
    expect(r.pending("{{ a }}")).toBe(true);
    subs.get("{{ a }}")!.onResult(null);
    subs.get("{{ b }}")!.onError();
    expect(r.pending("{{ a }}")).toBe(false);
    expect(r.pending("{{ b }}")).toBe(false);
  });
});
