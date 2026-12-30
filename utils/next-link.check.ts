// Run: bun utils/next-link.check.ts
import { findNextLink } from "./next-link";

type Attrs = Record<string, string>;
type Extra = {
  tagName?: string;
  unusable?: boolean;
  hidden?: boolean;
  after?: string;
  current?: boolean;
};

Object.assign(globalThis, { getComputedStyle: () => ({ content: "none" }) });

function link(text: string | string[], attrs: Attrs, extra: Extra = {}) {
  const parts = [text].flat();
  return {
    tagName: extra.tagName ?? "A",
    id: attrs.id ?? "",
    nodeType: 1,
    textContent: parts.join(""),
    childNodes: parts.map((part) => ({ nodeType: 3, textContent: part, childNodes: [] })),
    getAttribute: (name: string) => attrs[name] ?? null,
    closest: () => (extra.unusable ? {} : null),
    checkVisibility: () => !extra.hidden,
    querySelectorAll: () => [],
    parentElement: null,
    previousElementSibling: extra.after
      ? {
          textContent: extra.after,
          matches: () => extra.current === true,
          querySelector: () => null,
        }
      : null,
  };
}

function check(name: string, links: ReturnType<typeof link>[], want?: string, page = PAGE) {
  const querySelectorAll = (selector: string) => (selector === "*" ? [] : links);
  const doc = { baseURI: page, querySelectorAll } as unknown as Document;
  const got = findNextLink(doc, page);
  if (got !== want) throw new Error(`${name}: want ${want}, got ${got}`);
}

const PAGE = "https://novel.example/book/1.html";
const TWO = "https://novel.example/book/2.html";

check("chapter wording", [link("Next Chapter »", { href: "2.html" })], TWO);
check("bare next", [link("Next", { href: "2.html" })], TWO);
check("japanese", [link("次へ", { href: "2.html" })], TWO);
check("title only", [link("", { href: "2.html", title: "Next chapter" })], TWO);
check("label nested with target title", [link(["Next", "Installation"], { href: "2.html" })], TWO);
check("rel on an unlabelled link", [link("1.2", { href: "2.html", rel: "next prefetch" })], TWO);
check("camelCase id", [link("", { href: "2.html", id: "mainNextLink" })], TWO);

check(
  "chapter wording beats rel",
  [
    link("", { href: "/other-series", rel: "next" }, { tagName: "LINK" }),
    link("Next Chapter", { href: "2.html" }),
  ],
  TWO,
);
check(
  "visible label beats a head link",
  [
    link("", { href: "/other-series", rel: "next" }, { tagName: "LINK" }),
    link("Next", { href: "2.html" }),
  ],
  TWO,
);
check(
  "unusable best match falls through",
  [link("Next Chapter", { href: "#" }), link("Next", { href: "2.html" })],
  TWO,
);
check("http link on an https page", [link("Next", { href: TWO.replace("https", "http") })], TWO);

check("invisible characters", [link("N\u200bext Chap\u00adter", { href: "2.html" })], TWO);
check("scripted url", [link("Next", { href: "#", onclick: "location.href='2.html'" })], TWO);
check("url built by a script", [
  link("Next", { href: "#", onclick: "location.href='/read?id='+id" }),
]);
check("data-href", [link("Next", { "data-href": "2.html" }, { tagName: "BUTTON" })], TWO);
check("image file name", [link("", { href: "2.html", src: "/img/nav_next.gif" })], TWO);
check("thumbnail named after a story", [
  link("", { href: "/ai", src: "/what-is-next-for-ai.jpg" }),
]);
check("Fusion UI button", [link("Sign up", { href: "/join", class: "next-btn next-btn-primary" })]);
check(
  "number after the current page",
  [link("3", { href: "2.html" }, { after: "2", current: true })],
  TWO,
);
check("calendar day after a plain number", [link("15", { href: "/12/15" }, { after: "14" })]);
check("number after an unrelated one", [link("3", { href: "2.html" }, { after: "1" })]);
check(
  "www host",
  [link("Next", { href: TWO.replace("novel", "www.novel") })],
  TWO.replace("novel", "www.novel"),
);
check(
  "visible link beats a hidden decoy",
  [link("Next Chapter", { href: "/trap" }, { hidden: true }), link("Next", { href: "2.html" })],
  TWO,
);
check("hidden link as a last resort", [link("Next", { href: "2.html" }, { hidden: true })], TWO);

check("last page", [link("Next", { href: "#", rel: "next" })]);
check("current page", [link("Next", { href: "1.html#top" })]);
check("other host", [link("Next Chapter", { href: "https://ads.example/2.html" })]);
check("script url", [link("Next", { href: "javascript:void(0)" })]);
check("disabled", [link("Next", { href: "2.html" }, { unusable: true })]);
check("comment pagination", [link("Next", { href: "1.html?comments=2" })]);
check("previous link in a prev-next bar", [link("Back", { href: "0.html", class: "prev-next" })]);
check("next inside a sentence", [link("The next wave of software", { href: "/story" })]);
check("nextjs class", [link("Docs", { href: "/docs", class: "nextjs-anchor" })]);

console.log("ok");
