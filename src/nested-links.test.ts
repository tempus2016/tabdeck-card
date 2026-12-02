// #tab=floor/room links reach the tabs of a `children:` group (issue #224),
// and HA's navigate action follows a link on the view that's already open.
import { describe, it, expect, beforeAll, afterEach } from "vitest";

beforeAll(() => {
  (window as any).loadCardHelpers = async () => ({
    createCardElement: (config: any) => {
      if (config.type === "custom:tabdeck-card") {
        const deck = document.createElement("tabdeck-card") as any;
        deck.setConfig(config);
        return deck;
      }
      const el = document.createElement("div") as any;
      el.setAttribute("data-type", config.type ?? "");
      el.getCardSize = () => 3;
      return el;
    },
  });
  if (!customElements.get("ha-icon")) customElements.define("ha-icon", class extends HTMLElement {});
});

afterEach(() => {
  document.body.innerHTML = "";
  history.replaceState(null, "", "/lovelace/home");
});

const settle = async (el: any) => {
  for (let i = 0; i < 6; i++) {
    await el.updateComplete;
    await new Promise((r) => setTimeout(r, 0));
  }
};

async function mount(raw: any) {
  await import("./tabdeck-card");
  const el = document.createElement("tabdeck-card") as any;
  el.setConfig(raw);
  document.body.appendChild(el);
  el.hass = { states: {} };
  await settle(el);
  return el;
}

const floors = (extra: any = {}, display = "row") => ({
  ...extra,
  tabs: [
    { name: "Home", card: { type: "markdown" } },
    {
      name: "Ground Floor",
      children_display: display,
      children: [
        { name: "Kitchen", card: { type: "light" } },
        { name: "Living Room", card: { type: "markdown" } },
      ],
    },
    {
      name: "First Floor",
      children: [
        { name: "Bedroom", card: { type: "light" } },
        { name: "Bathroom", card: { type: "markdown" } },
      ],
    },
  ],
});

const inner = (el: any, original: number) => el._manager.get(original);

// What HA's navigate action does: push the URL, then fire location-changed.
const navigate = (url: string) => {
  history.pushState(null, "", url);
  window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
};

describe("nested deep links", () => {
  it("opens the floor and the room a link names on load", async () => {
    history.replaceState(null, "", "/lovelace/home#tab=first-floor/bathroom");
    const el = await mount(floors({ remember: "url" }));
    expect(el.selectedTab).toBe("First Floor");
    await settle(inner(el, 2));
    expect(inner(el, 2).selectedTab).toBe("Bathroom");
  });

  it("works for a menu group and with share_button instead of remember: url", async () => {
    history.replaceState(null, "", "/lovelace/home#tab=ground-floor/living-room");
    const el = await mount(floors({ share_button: true }, "menu"));
    expect(el.selectedTab).toBe("Ground Floor");
    await settle(inner(el, 1));
    expect(inner(el, 1).selectedTab).toBe("Living Room");
  });

  it("a single-level link still opens the group on its first child", async () => {
    history.replaceState(null, "", "/lovelace/home#tab=ground-floor");
    const el = await mount(floors({ remember: "url" }));
    expect(el.selectedTab).toBe("Ground Floor");
    await settle(inner(el, 1));
    expect(inner(el, 1).selectedTab).toBe("Kitchen");
  });

  it("follows a navigate to the open view without a reload", async () => {
    const el = await mount(floors({ remember: "url" }));
    expect(el.selectedTab).toBe("Home");
    navigate("/lovelace/home#tab=ground-floor/living-room");
    await settle(el);
    expect(el.selectedTab).toBe("Ground Floor");
    await settle(inner(el, 1));
    expect(inner(el, 1).selectedTab).toBe("Living Room");
    navigate("/lovelace/home#tab=first-floor/bedroom");
    await settle(el);
    await settle(inner(el, 2));
    expect(el.selectedTab).toBe("First Floor");
    expect(inner(el, 2).selectedTab).toBe("Bedroom");
  });

  it("follows a typed or clicked #tab= link (hashchange)", async () => {
    const el = await mount(floors({ remember: "url" }));
    history.replaceState(null, "", "/lovelace/home#tab=1/1");
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    await settle(el);
    await settle(inner(el, 1));
    expect(el.selectedTab).toBe("Ground Floor");
    expect(inner(el, 1).selectedTab).toBe("Living Room");
  });

  it("writes the whole path when a child tab is picked (remember: url)", async () => {
    const el = await mount(floors({ remember: "url" }));
    el.selectTab("Ground Floor");
    await settle(el);
    // The group's deck is built, so its open tab is in the link too.
    expect(location.hash).toBe("#tab=Ground%20Floor/Kitchen");
    const deck = inner(el, 1);
    await settle(deck);
    deck.selectTab("Living Room");
    await settle(el);
    expect(location.hash).toBe("#tab=Ground%20Floor/Living%20Room");
    // A reload lands on the same room.
    document.body.innerHTML = "";
    const again = await mount(floors({ remember: "url" }));
    await settle(inner(again, 1));
    expect(inner(again, 1).selectedTab).toBe("Living Room");
  });

  it("leaves the URL alone without remember: url", async () => {
    const el = await mount(floors());
    el.selectTab("Ground Floor");
    await settle(el);
    inner(el, 1).selectTab("Living Room");
    await settle(el);
    expect(location.hash).toBe("");
  });

  it("ignores navigation without a link, and without remember: url / share_button", async () => {
    const el = await mount(floors({ remember: "url" }));
    navigate("/lovelace/other");
    await settle(el);
    expect(el.selectedTab).toBe("Home");
    document.body.innerHTML = "";
    const plain = await mount(floors());
    navigate("/lovelace/home#tab=first-floor/bathroom");
    await settle(plain);
    expect(plain.selectedTab).toBe("Home");
  });

  it("an unknown room leaves the group on its tab", async () => {
    const el = await mount(floors({ remember: "url" }));
    navigate("/lovelace/home#tab=ground-floor/attic");
    await settle(el);
    await settle(inner(el, 1));
    expect(el.selectedTab).toBe("Ground Floor");
    expect(inner(el, 1).selectedTab).toBe("Kitchen");
  });

  it("does not push extra history entries for a followed link", async () => {
    const el = await mount(floors({ remember: "url", history: true }));
    const before = history.length;
    navigate("/lovelace/home#tab=first-floor/bathroom");
    await settle(el);
    await settle(inner(el, 2));
    expect(history.length).toBe(before + 1);
    expect(inner(el, 2).selectedTab).toBe("Bathroom");
  });
});
