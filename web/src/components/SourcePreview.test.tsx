import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { Item } from "../api";
import SourcePreview from "./SourcePreview";

const item: Item = {
  name: "index.html",
  path: "/index.html",
  type: "other",
  size: 0,
  modified: "2026-01-01",
  width: 0,
  height: 0,
  url: "/fs/index.html",
  viewerUrl: "/post/?path=%2Findex.html",
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("highlights literal markup and keeps line numbers out of the code", async () => {
  const source = '<img src="x" onerror="alert(1)">\n<!-- first\nsecond -->';
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(source)));
  render(<SourcePreview item={item} language="xml" />);
  const region = await screen.findByRole("region", {
    name: "Source code for index.html",
  });
  expect(region.querySelector("code")?.textContent).toBe(source);
  expect(region.querySelector("img")).toBeNull();
  expect(region.querySelector(".hljs-comment")?.textContent).toBe(
    "<!-- first\nsecond -->",
  );
  expect(region.querySelector('[aria-hidden="true"]')?.textContent).toBe(
    "1\n2\n3",
  );
});

it("displays plain text for an unsupported highlighting grammar", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<tag>")));
  render(<SourcePreview item={item} language="unknown" />);
  expect((await screen.findByText("<tag>")).tagName).toBe("CODE");
});

it("copies the source text without line numbers or highlighting markup", async () => {
  const source = "<h1>Hello</h1>\r\n";
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(source)));
  render(<SourcePreview item={item} language="xml" />);
  fireEvent.click(await screen.findByRole("button", { name: "Copy code" }));
  expect(writeText).toHaveBeenCalledExactlyOnceWith(source);
  await screen.findByText("Copied to clipboard");
});

it("offers manual copying if clipboard access is denied", async () => {
  const writeText = vi.fn().mockRejectedValue(new Error("Denied"));
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response("<h1>Hi</h1>")),
  );
  render(<SourcePreview item={item} language="xml" />);
  fireEvent.click(await screen.findByRole("button", { name: "Copy code" }));
  await screen.findByText(
    "Could not copy. Select the code to copy it manually.",
  );
});

it("does not fetch a file known to exceed the preview limit", () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  render(<SourcePreview item={{ ...item, size: 262145 }} language="xml" />);
  expect(screen.getByRole("status").textContent).toContain("Download");
  expect(fetch).not.toHaveBeenCalled();
});

it("cancels the stream when it exceeds the preview limit", async () => {
  const cancel = vi.fn();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(" ".repeat(262144)));
      controller.enqueue(new Uint8Array([32]));
    },
    cancel,
  });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(stream)));
  render(<SourcePreview item={item} language="xml" />);
  expect((await screen.findByRole("alert")).textContent).toContain("256 KiB");
  expect(cancel).toHaveBeenCalled();
});

it.each([[0], [0xff], [0xc3]])(
  "rejects binary or invalid UTF-8 content (%i)",
  async (byte) => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(new Uint8Array([byte]))),
    );
    render(<SourcePreview item={item} language="xml" />);
    expect((await screen.findByRole("alert")).textContent).toContain("UTF-8");
  },
);

it("shows a request error", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response("Missing", { status: 404 })),
  );
  render(<SourcePreview item={item} language="xml" />);
  expect((await screen.findByRole("alert")).textContent).toContain(
    "Could not load source preview",
  );
});

it("aborts a pending source request when navigating to another file", async () => {
  const fetch = vi.fn<typeof globalThis.fetch>();
  fetch.mockImplementationOnce(() => new Promise(() => {}));
  fetch.mockResolvedValueOnce(new Response("package main"));
  vi.stubGlobal("fetch", fetch);
  const { rerender } = render(
    <SourcePreview key={item.path} item={item} language="xml" />,
  );
  const signal = fetch.mock.calls[0][1]?.signal;
  expect(signal?.aborted).toBe(false);
  expect(screen.getByRole("status").textContent).toContain("Loading");
  const next = {
    ...item,
    name: "main.go",
    url: "/fs/main.go",
    path: "/main.go",
  };
  rerender(<SourcePreview key={next.path} item={next} language="go" />);
  expect(signal?.aborted).toBe(true);
  await screen.findByRole("region", { name: "Source code for main.go" });
});
