import { describe, expect, it } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { convertOne, indentIds, make, mergeBack, moveIds, parseDoc, serializeDoc, setText, splitBlock, tableOp } from "../src/views/notes/blocks/blockCore";
import { parseRuns, setMark, toMd } from "../src/views/notes/blocks/blockInline";
import { parseBlocks, plainText } from "../src/lib/noteCore";

const BODY = "# Plan\r\n\r\n*  tuhaf   madde\n\n\n1) sayı\n\n> [!info] kutu\n> - iç\n\n> [+] bölüm\n> içerik\n\n<div>ham</div>\n\n```js\nx\n```\n| a | b |\n|:--|--|\n|1|2|\n\n";

describe("not blokları", () => {
  it("dokunulmayan not baytı baytına aynı kalır", () => expect(serializeDoc(parseDoc(BODY))).toBe(BODY));
  it("bir bloğu değiştirmek ötekileri değiştirmez", () => {
    const doc = parseDoc(BODY);
    const p = doc.blocks.find((b) => b.text === "<div>ham</div>");
    expect(serializeDoc({ ...doc, blocks: setText(doc.blocks, p.id, "yeni") })).toBe(BODY.replace("<div>ham</div>", "yeni"));
  });
  it("böl, birleştir, taşı, dönüştür", () => {
    const doc = parseDoc("bir iki\n\nüç");
    const s = splitBlock(doc.blocks, doc.blocks[0].id, 3);
    expect(s.blocks).toHaveLength(3);
    expect(mergeBack(s.blocks, s.focus.id, new Set()).blocks).toHaveLength(2);
    expect(moveIds(doc.blocks, [doc.blocks[0].id], null)[1].text).toBe("bir iki");
    expect(serializeDoc({ blocks: convertOne(doc.blocks, doc.blocks[1].id, "h2").blocks })).toBe("bir iki\n\n## üç");
    const list = [make("ul", { text: "a", depth: 0 }), make("ul", { text: "b", depth: 0 })];
    expect(indentIds(list, [list[1].id], 1)[1].depth).toBe(1);
  });
  it("tablo ve satır içi biçim", () => {
    const t = parseDoc("| a | b |\n| --- | --- |\n| 1 | 2 |").blocks[0];
    expect(tableOp(t, "addRow", 2).cells).toHaveLength(3);
    expect(toMd(setMark(parseRuns("ab cd"), 0, 2, "b", true)).md).toBe("**ab** cd");
  });
  it("önizleme kutu ve bölümü tanır", () => {
    expect(parseBlocks("> [!info] a")[0].type).toBe("callout");
    expect(plainText("> [+] a ==b==")).toBe("a b");
  });
  // Kod çiti ve tablo çizgisi: başka yer düzenlenince not bozulmaz.
  it("alıntıda kapanmamış kod fazladan satır almaz; yazıdaki ``` notu yutmaz", () => {
    const src = "> ```js\n> kod\n\nson";
    const doc = parseDoc(src);
    expect(serializeDoc(doc)).toBe(src);
    const last = doc.blocks[doc.blocks.length - 1];
    expect(parseDoc(serializeDoc({ ...doc, blocks: setText(doc.blocks, last.id, "bitti") })).blocks.map((b) => b.type)).toEqual(doc.blocks.map((b) => b.type));
    const two = parseDoc("bir\n\niki");
    const out = serializeDoc({ ...two, blocks: setText(two.blocks, two.blocks[0].id, "bir\n```\ndevam") });
    expect(parseDoc(out).blocks.map((b) => b.type)).toEqual(["p", "p"]);
  });
  it("tabloda [[A|B]] ve `a|b` başka hücre düzenlenince durur", () => {
    const doc = parseDoc("| Ad | Not |\n| --- | --- |\n| [[A|B]] | x |\n| `a|b` | y |");
    const t = doc.blocks[0];
    expect(t.cells.map((r) => r.length)).toEqual([2, 2, 2]);
    const next = { ...t, src: null, cells: t.cells.map((r, i) => (i === 1 ? [r[0], "yeni"] : r)) };
    expect(serializeDoc({ ...doc, blocks: [next] })).toBe("| Ad | Not |\n| --- | --- |\n| [[A|B]] | yeni |\n| `a|b` | y |");
  });
  // Saf mantık iki istemcide aynı dosyadır; site deposu yandaysa kopya karşılaştırılır.
  const site = resolve(__dirname, "../../../elitlig-client/src/pages/management/tools/notes/blocks");
  it.skipIf(!existsSync(site))("dosyalar siteyle aynı", () => {
    ["blockCore", "blockInline", "blockDom", "pasteCore", "useNoteSave"].forEach((f) => expect(readFileSync(resolve(__dirname, `../src/views/notes/blocks/${f}.js`), "utf8"), f).toBe(readFileSync(resolve(site, `${f}.js`), "utf8")));
  });
});
