import { describe, it, expect } from "vitest";
import { toYaml } from "./yaml-dump";

describe("toYaml", () => {
  it("writes multi-line text as a block", () => {
    expect(toYaml({ content: "a\nb" })).toBe("content: |-\n  a\n  b\n");
  });

  it("quotes text with a line break a block can't hold", () => {
    for (const s of ["TV\n\r- type: iframe\r  url: https://x.example/", "a\n\u2028b", "a\n\u0085b", " a\nb"]) {
      const out = toYaml({ heading: s });
      expect(JSON.parse(out.slice("heading: ".length)), JSON.stringify(s)).toBe(s);
      expect(out.trimEnd().split(/[\n\r\u0085\u2028\u2029]/)).toHaveLength(1);
    }
  });
});
