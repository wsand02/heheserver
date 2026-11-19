import React, { useEffect, useState } from "react";
import hljs from "highlight.js/lib/core";
import bash from "highlight.js/lib/languages/bash";
import c from "highlight.js/lib/languages/c";
import cpp from "highlight.js/lib/languages/cpp";
import css from "highlight.js/lib/languages/css";
import dockerfile from "highlight.js/lib/languages/dockerfile";
import go from "highlight.js/lib/languages/go";
import ini from "highlight.js/lib/languages/ini";
import java from "highlight.js/lib/languages/java";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import makefile from "highlight.js/lib/languages/makefile";
import powershell from "highlight.js/lib/languages/powershell";
import python from "highlight.js/lib/languages/python";
import rust from "highlight.js/lib/languages/rust";
import sql from "highlight.js/lib/languages/sql";
import typescript from "highlight.js/lib/languages/typescript";
import xml from "highlight.js/lib/languages/xml";
import yaml from "highlight.js/lib/languages/yaml";
import type { Item } from "../api";

for (const [name, grammar] of Object.entries({
  bash,
  c,
  cpp,
  css,
  dockerfile,
  go,
  ini,
  java,
  javascript,
  json,
  makefile,
  powershell,
  python,
  rust,
  sql,
  typescript,
  xml,
  yaml,
})) {
  hljs.registerLanguage(name, grammar);
}

const maxBytes = 256 * 1024;
const tooLarge =
  "This file exceeds the 256 KiB preview limit. Download it to read the source.";
const invalidText =
  "Preview unavailable. This file is binary or is not valid UTF-8.";

async function readSource(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal });
  if (!response.ok || !response.body) {
    throw new Error("Could not load source preview.");
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let source = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return source + decode();
      size += value.byteLength;
      if (size > maxBytes) throw new Error(tooLarge);
      source += decode(value);
    }
  } finally {
    void reader.cancel().catch(() => {});
  }

  function decode(chunk?: Uint8Array) {
    let text: string;
    try {
      text = decoder.decode(chunk, { stream: chunk !== undefined });
    } catch {
      throw new Error(invalidText);
    }
    // Allow whitespace used by text files, including form feeds.
    for (const char of text) {
      const code = char.charCodeAt(0);
      if ((code < 32 && !"\t\n\r\f".includes(char)) || code === 127) {
        throw new Error(invalidText);
      }
    }
    return text;
  }
}

function highlight(source: string, language: string) {
  if (!hljs.getLanguage(language)) return undefined;
  try {
    // Highlight.js escapes source text and generates the token markup.
    return hljs.highlight(source, { language, ignoreIllegals: true }).value;
  } catch {
    return undefined;
  }
}

type Preview =
  | { error: string }
  | { source: string; markup?: string; lineCount: number };

export default function SourcePreview({
  item,
  language,
}: {
  item: Item;
  language: string;
}) {
  const [preview, setPreview] = useState<Preview>();
  const { size, url } = item;

  useEffect(() => {
    if (size > maxBytes) return;
    const controller = new AbortController();
    const { signal } = controller;
    readSource(url, signal)
      .then((text) => {
        if (signal.aborted) return;
        const source = text.replace(/\r\n?/g, "\n");
        setPreview({
          source,
          markup: highlight(source, language),
          lineCount: source.split("\n").length,
        });
      })
      .catch((error) => {
        if (!signal.aborted) setPreview({ error: error.message });
      });
    return () => controller.abort();
  }, [size, url, language]);

  if (size > maxBytes) return <p role="status">{tooLarge}</p>;
  if (!preview) return <p role="status">Loading source…</p>;
  if ("error" in preview) return <p role="alert">{preview.error}</p>;

  const numbers = Array.from({ length: preview.lineCount }, (_, i) => i + 1);
  return (
    <div
      className="source-preview"
      data-source-preview
      role="region"
      aria-label={`Source code for ${item.name}`}
      tabIndex={0}
    >
      <div className="source-lines">
        <pre className="source-gutter" aria-hidden="true">
          {numbers.join("\n")}
        </pre>
        <pre className="source-code">
          {preview.markup === undefined ? (
            <code>{preview.source}</code>
          ) : (
            <code dangerouslySetInnerHTML={{ __html: preview.markup }} />
          )}
        </pre>
      </div>
    </div>
  );
}
