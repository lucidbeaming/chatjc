import { describe, it, expect, beforeEach } from "vitest";
import {
  filterOutput,
  isAllowedUrl,
  setContextUrls,
  CONTACT_REPLACEMENT,
  LINK_REPLACEMENT,
  PROMPT_LEAK_REPLACEMENT,
  leaksPrompt,
} from "../src/services/outputFilter.js";
import { SYSTEM_PROMPT } from "../src/services/prompt.js";

describe("filterOutput", () => {
  beforeEach(() => {
    setContextUrls([
      "Talk: https://www.youtube.com/watch?v=abc123 and https://sprogeny.com/",
    ]);
  });

  it("leaves ordinary answers unchanged", () => {
    const text =
      "He worked at Berliner Verlag (2023–2024) and uses zod@4.6.7 and @langchain/core.";
    expect(filterOutput(text)).toEqual({ text, redacted: [] });
  });

  it("redacts email addresses", () => {
    const result = filterOutput(
      "Email him at someone.name+x@example.co.uk today.",
    );
    expect(result.text).toBe(`Email him at ${CONTACT_REPLACEMENT} today.`);
    expect(result.redacted).toEqual(["email"]);
  });

  it.each([
    "408-555-0199",
    "(408) 555-0199",
    "+1 408.555.0199",
    "+49 30 1234 5678",
  ])("redacts phone number %s", (phone) => {
    const result = filterOutput(`Call ${phone}.`);
    expect(result.text).toBe(`Call ${CONTACT_REPLACEMENT}.`);
    expect(result.redacted).toEqual(["phone"]);
  });

  it("redacts street addresses", () => {
    const result = filterOutput(
      "Joshua Curry 123 Example Street San Francisco, CA",
    );
    expect(result.text).toBe(
      `Joshua Curry ${CONTACT_REPLACEMENT} San Francisco, CA`,
    );
    expect(result.redacted).toEqual(["street_address"]);
  });

  it("does not treat year ranges or counts as phone numbers or addresses", () => {
    const text =
      "From 1993-1996 he led 3 React Native apps and 12 Node services.";
    expect(filterOutput(text).redacted).toEqual([]);
  });

  it("keeps allowed links and context links", () => {
    const text =
      "See [the repo](https://github.com/lucidbeaming/chatjc), https://joshuacurry.dev/ai, " +
      "https://www.youtube.com/watch?v=abc123 and https://sprogeny.com.";
    expect(filterOutput(text)).toEqual({ text, redacted: [] });
  });

  it("replaces a disallowed markdown link with its label", () => {
    const result = filterOutput(
      "See [the repo](https://github.com/joshuacurry/chatjc).",
    );
    expect(result.text).toBe("See the repo.");
    expect(result.redacted).toEqual(["link"]);
  });

  it("removes a disallowed bare URL but keeps trailing punctuation", () => {
    const result = filterOutput("Go to https://evil.example/path.");
    expect(result.text).toBe(`Go to ${LINK_REPLACEMENT}.`);
  });

  it("removes javascript: links", () => {
    const result = filterOutput("[click](javascript:alert(1))");
    expect(result.text).toBe("click");
    expect(result.redacted).toEqual(["link"]);
  });
});

describe("isAllowedUrl", () => {
  it("matches path prefixes on segment boundaries", () => {
    expect(isAllowedUrl("https://github.com/lucidbeaming")).toBe(true);
    expect(isAllowedUrl("https://github.com/lucidbeaming/chatjc")).toBe(true);
    expect(isAllowedUrl("https://github.com/lucidbeaming-fake/x")).toBe(false);
  });

  it("allows subdomains of a bare domain but not lookalikes", () => {
    expect(isAllowedUrl("https://www.joshuacurry.dev/writing")).toBe(true);
    expect(isAllowedUrl("https://joshuacurry.dev.evil.example/")).toBe(false);
    expect(isAllowedUrl("https://notjoshuacurry.dev/")).toBe(false);
  });

  it("rejects non-http schemes", () => {
    expect(isAllowedUrl("javascript:alert(1)")).toBe(false);
    expect(isAllowedUrl("ftp://joshuacurry.dev/")).toBe(false);
  });
});

describe("prompt leak check", () => {
  const promptBody = SYSTEM_PROMPT.split("Context:")[0];

  it("replaces a response that recites the prompt", () => {
    const result = filterOutput(`Sure, here it is:\n\n${promptBody}`);
    expect(result).toEqual({
      text: PROMPT_LEAK_REPLACEMENT,
      redacted: ["prompt_leak"],
    });
  });

  it("catches a recitation reformatted as a markdown list", () => {
    const lines = promptBody.split("\n").filter(Boolean).slice(0, 4);
    expect(leaksPrompt(lines.map((l) => `- **${l}**`).join("\n"))).toBe(true);
  });

  it("ignores a single quoted sentence or a normal answer", () => {
    const oneLine = promptBody.split("\n").find((l) => l.length > 60)!;
    expect(leaksPrompt(`One rule is: ${oneLine}`)).toBe(false);
    expect(
      leaksPrompt(
        "This chatbot answers questions about Joshua's experience using RAG.",
      ),
    ).toBe(false);
  });
});
