const CHAPTER_LABEL =
  /^(the |read |go to )?next\s*(chapter|chap|episode|ep|part|issue|comic|strip)\b|^下一?[章话話节節回]|^次の?[話章]|^다음\s*[화회편]|^след(ующая|\.)?\s+глава|^(siguiente|próximo)\s+cap|^cap[ií]tulo\s+siguiente|^chapitre\s+suivant|^nächstes\s+kapitel/i;
const NEXT_LABEL =
  /^(next(\s+page)?|次へ|次|下一?[页頁]|다음|следующая|след\.?|впер[её]д|siguiente|próximo|suivante?|weiter)$/i;

const CANDIDATES = 'a, button, [role="link"], link[rel~="next" i]';
const UNUSABLE =
  ':disabled, .disabled, [aria-disabled="true"], #comments, .comments, .comments-area, .comment-navigation';
const COMMENT_PAGE = /[?&/]comments?(-page-|=)/i;
const CURRENT_PAGE = ".active, .current, [aria-current], strong, b, em";
const SCRIPTED_URL =
  /location(?:\.href)?(?:\s*=|\.(?:assign|replace)\()\s*["']([^"']+)["'](?!\s*\+)/;
const NEXT_IMAGE =
  /^((nav|btn|button|arrow|icon)[-_]?)?next([-_]?(nav|btn|button|arrow|icon))?\.\w+$/i;
const VISIBLE_BONUS = 10;

function clean(text: string | null | undefined): string {
  return (text ?? "")
    .replace(/[\u00ad\u200b-\u200d\ufeff]/g, "")
    .replace(/[\s\u2190-\u21ff»›>▸▶❯:]+/g, " ")
    .trim();
}

// Docs themes nest the label and the target's title in one link, so textContent
// reads "NextInstallation"; the first text node alone is the label.
function firstText(node: Node): string {
  if (node.nodeType === 3) return clean(node.textContent);
  for (const child of node.childNodes) {
    const text = firstText(child);
    if (text) return text;
  }
  return "";
}

function labelsOf(el: Element): string[] {
  const text = clean(el.textContent);
  const labels = [text, firstText(el)];
  if (!text) labels.push(clean(getComputedStyle(el, "::before").content.replace(/"/g, "")));
  for (const node of [el, ...el.querySelectorAll("[title], [aria-label], [alt]")]) {
    for (const name of ["title", "aria-label", "alt"]) labels.push(clean(node.getAttribute(name)));
  }
  return labels.filter((label) => label && label.length < 60);
}

function hasNextToken(el: Element): boolean {
  const icons = clean(el.textContent) ? [] : el.querySelectorAll("*");
  const names = [el, ...icons]
    .map((node) => {
      const file = node.getAttribute("src")?.split(/[?#]/)[0]?.split("/").pop() ?? "";
      return `${node.getAttribute("class") ?? ""} ${node.id} ${NEXT_IMAGE.test(file) ? "next" : ""}`;
    })
    .join(" ")
    .replace(/([a-z])([A-Z])/g, "$1-$2")
    .toLowerCase();
  // Fusion UI prefixes every button class with next-btn-, whatever the button does.
  return /(^|[^a-z])next([^a-z]|$)/.test(names) && !/prev|next-btn-/.test(names);
}

function followsCurrentPage(el: Element): boolean {
  const number = clean(el.textContent);
  if (!/^\d+$/.test(number)) return false;
  const item = el.parentElement?.tagName === "LI" ? el.parentElement : el;
  const previous = item.previousElementSibling;
  if (!previous || clean(previous.textContent) !== String(Number(number) - 1)) return false;
  return previous.matches(CURRENT_PAGE) || previous.querySelector(CURRENT_PAGE) !== null;
}

// Chapter wording outranks rel="next", and any label outranks a <link> in the
// head: blog-hosted novels point rel at the next post by date, which can belong
// to a different series.
function rank(el: Element): number {
  const labels = labelsOf(el);
  if (labels.some((label) => CHAPTER_LABEL.test(label))) return 5;
  if (/(^|\s)next(\s|$)/i.test(el.getAttribute("rel") ?? "")) return el.tagName === "A" ? 4 : 2;
  if (labels.some((label) => NEXT_LABEL.test(label))) return 3;
  return hasNextToken(el) || followsCurrentPage(el) ? 1 : 0;
}

function targetOf(el: Element): string | null {
  const href = el.getAttribute("href") ?? "";
  if (href && !/^(#|javascript:)/i.test(href)) return href;
  const script = `${href} ${el.getAttribute("onclick") ?? ""}`.match(SCRIPTED_URL);
  return script?.[1] ?? el.getAttribute("data-href") ?? el.getAttribute("data-url");
}

function resolve(href: string, base: string, page: URL): string | null {
  let url: URL;
  try {
    url = new URL(href, base);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.host.replace(/^www\./, "") !== page.host.replace(/^www\./, "")) return null;
  if (url.pathname + url.search === page.pathname + page.search) return null;
  if (COMMENT_PAGE.test(url.pathname + url.search)) return null;
  if (page.protocol === "https:") url.protocol = "https:";
  return url.href;
}

// Hidden links stay usable, since readers hide their toolbar until tapped, but
// any visible match wins: sites plant hidden "next" links to trap bots.
function isVisible(el: Element): boolean {
  return (
    el.tagName === "LINK" || el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
  );
}

function bestIn(root: ParentNode, base: string, page: URL): string | undefined {
  let best: string | undefined;
  let bestScore = 0;

  for (const el of root.querySelectorAll(CANDIDATES)) {
    const target = targetOf(el);
    const elRank = target ? rank(el) : 0;
    if (!target || !elRank || el.closest(UNUSABLE)) continue;
    const score = elRank + (isVisible(el) ? VISIBLE_BONUS : 0);
    if (score <= bestScore) continue;
    const url = resolve(target, base, page);
    if (!url) continue;
    best = url;
    bestScore = score;
  }

  return best;
}

function shadowRootOf(el: Element): ShadowRoot | null {
  if (el.shadowRoot) return el.shadowRoot;
  if (typeof browser === "undefined" || !(el instanceof HTMLElement)) return null;
  return browser.dom?.openOrClosedShadowRoot(el) ?? null;
}

export function findNextLink(doc: Document, pageUrl: string): string | undefined {
  const page = new URL(pageUrl);
  const roots: ParentNode[] = [doc];

  for (const root of roots) {
    const url = bestIn(root, doc.baseURI, page);
    if (url) return url;
    for (const el of root.querySelectorAll("*")) {
      const shadow = shadowRootOf(el);
      if (shadow) roots.push(shadow);
    }
  }
}
