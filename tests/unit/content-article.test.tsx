import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { extractToc, renderMarkdownBlocks } from "@/components/content/content-article";

const CRLF_MARKDOWN = "Intro paragraph.\r\n\r\n## Quick picks\r\n\r\n| Use case | Pick |\r\n| --- | --- |\r\n| Pulling | Freedom harness |";

describe("content article markdown rendering", () => {
  it("extracts headings from CRLF markdown", () => {
    expect(extractToc(CRLF_MARKDOWN)).toEqual([
      { id: "quick-picks", text: "Quick picks", level: 2 },
    ]);
  });

  it("renders CRLF markdown tables as tables", () => {
    const html = renderToStaticMarkup(<>{renderMarkdownBlocks(CRLF_MARKDOWN)}</>);
    expect(html).toContain("<table");
    expect(html).toContain("Use case");
    expect(html).toContain("Freedom harness");
    expect(html).not.toContain("| --- |");
  });
});
