import { describe, expect, it } from "vitest"
import { htmlToMarkdown, markdownToHtml } from "../html-to-markdown"

describe("markdownToHtml", () => {
  it("escapes raw HTML so it cannot run", () => {
    const html = markdownToHtml('<img src=x onerror="alert(1)">')
    expect(html).toBe("<p>&lt;img src=x onerror=&quot;alert(1)&quot;&gt;</p>")
  })

  it("escapes tags typed in the editor after a save round trip", () => {
    // Tiptap sends typed "<script>" as escaped text; htmlToMarkdown decodes it.
    const stored = htmlToMarkdown("<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>")
    expect(markdownToHtml(stored)).toBe("<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>")
  })

  it("keeps plain text with < and & readable", () => {
    expect(markdownToHtml("Size < 5 & up")).toBe("<p>Size &lt; 5 &amp; up</p>")
  })

  it("still renders the supported markdown", () => {
    expect(markdownToHtml("**bold** _it_ ++under++")).toBe(
      "<p><strong>bold</strong> <em>it</em> <u>under</u></p>",
    )
    expect(markdownToHtml("- one\n- two")).toBe("<ul><li>one</li><li>two</li></ul>")
    expect(markdownToHtml("1. one\n2. two")).toBe("<ol><li>one</li><li>two</li></ol>")
  })
})
