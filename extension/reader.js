(() => {
  const { findDefinitions, createMentionPattern, isShortForm } = globalThis.acronymReaderDefinitions;
  const tooltipState = globalThis.acronymReaderTooltip ??= createTooltip();

  function createTooltip() {
    const host = document.createElement("acronym-reader-tooltip");
    const tooltip = document.createElement("div");
    tooltip.setAttribute("popover", "manual");
    tooltip.setAttribute("role", "tooltip");
    Object.assign(tooltip.style, {
      margin: 0,
      position: "fixed",
      inset: "auto",
      maxWidth: "min(360px, calc(100vw - 16px))",
      boxSizing: "border-box",
      padding: "8px 12px",
      border: "1px solid #5a6775",
      borderRadius: "8px",
      background: "#182331",
      color: "#fff",
      boxShadow: "0 4px 16px #0004",
      font: "14px/1.4 system-ui, sans-serif",
      overflowWrap: "anywhere",
      pointerEvents: "none",
    });
    host.attachShadow({ mode: "closed" }).append(tooltip);
    document.documentElement.append(host);
    const state = { hits: new WeakMap(), sources: new Map(), jumpToDefinition };
    const previousPositions = [];

    function hitAt(x, y) {
      const caret = document.caretRangeFromPoint(x, y);
      const ranges = caret && state.hits.get(caret.startContainer);
      return ranges?.find(({ range, start, end }) =>
        caret.startOffset >= start && caret.startOffset <= end &&
        Array.from(range.getClientRects()).some((rect) =>
          x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom));
    }

    function jumpToDefinition(acronym) {
      const definition = state.sources.get(acronym);
      const source = definition?.anchor;
      if (!source?.getClientRects().length) return false;
      const position = new Map();
      for (let parent = source.startContainer.parentElement; parent; parent = parent.parentElement) {
        if (parent === document.scrollingElement || parent.scrollHeight <= parent.clientHeight) continue;
        if (!/^(auto|scroll|hidden)$/.test(getComputedStyle(parent).overflowY)) continue;
        position.set(parent, { top: parent.scrollTop, left: parent.scrollLeft, behavior: "instant" });
        const { top, height } = parent.getBoundingClientRect();
        parent.scrollBy({ top: source.getBoundingClientRect().top - top - height / 2, behavior: "instant" });
      }
      position.set(window, { top: scrollY, left: scrollX, behavior: "instant" });
      window.scrollBy({ top: source.getBoundingClientRect().top - innerHeight / 2, behavior: "instant" });
      previousPositions.push(position);
      CSS.highlights.set("acronym-reader-definition", new Highlight(definition.sentence));
      tooltip.hidePopover();
      return true;
    }

    document.addEventListener("pointermove", (event) => {
      const { clientX: x, clientY: y } = event;
      const hit = hitAt(x, y);
      if (!hit || hit.nativeTitle) {
        tooltip.hidePopover();
        return;
      }
      if (tooltip.textContent !== hit.expansion) tooltip.textContent = hit.expansion;
      if (!tooltip.matches(":popover-open")) tooltip.showPopover();
      const { width, height } = tooltip.getBoundingClientRect();
      tooltip.style.left = `${Math.max(8, Math.min(x + 12, innerWidth - width - 8))}px`;
      tooltip.style.top = `${Math.max(8, y + 20 + height <= innerHeight ? y + 20 : y - height - 12)}px`;
    }, { passive: true });
    document.addEventListener("click", (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.detail === 0 ||
          event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ||
          !getSelection()?.isCollapsed ||
          event.target.closest?.("a[href], button, input, select, textarea, label, summary, [role=button], [role=link]")) return;
      const hit = hitAt(event.clientX, event.clientY);
      if (hit) jumpToDefinition(hit.acronym);
    });
    document.addEventListener("pointerleave", () => tooltip.hidePopover());
    document.addEventListener("scroll", () => tooltip.hidePopover(), { capture: true, passive: true });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") tooltip.hidePopover();
      if (event.defaultPrevented || event.repeat || !event.metaKey || event.ctrlKey || event.altKey ||
          event.shiftKey || event.key.toLowerCase() !== "z" || !previousPositions.length ||
          event.composedPath().some(node => node instanceof HTMLElement &&
            (node.isContentEditable || node.matches("input, textarea, select, [role=textbox]")))) return;
      event.preventDefault();
      for (const [scroller, position] of previousPositions.pop()) scroller.scrollTo(position);
      CSS.highlights.delete("acronym-reader-definition");
      tooltip.hidePopover();
    });
    return state;
  }

  function readBlocks(root) {
    const blocks = [];
    let current = { text: "", nodes: [], titled: [] };
    function finishBlock() {
      if (!current.text) return;
      blocks.push(current);
      current = { text: "", nodes: [], titled: [] };
    }

    function visit(node, visible = true) {
      if (node.nodeType === Node.TEXT_NODE) {
        if (visible && node.data) {
          current.nodes.push({ node, start: current.text.length });
          current.text += node.data;
        }
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      if (node.matches("script, style, noscript, template, iframe, svg, textarea, select, [contenteditable]:not([contenteditable=false])")) return;
      const style = getComputedStyle(node);
      if (style.display === "none" || style.contentVisibility === "hidden" || style.opacity === "0") return;
      const boundary = node.matches("br, hr") || !/^(inline|contents|ruby)/.test(style.display);
      if (boundary) finishBlock();
      if (style.visibility === "visible" && node.matches("abbr[title]")) {
        const acronym = node.textContent.trim();
        const expansion = node.title.trim();
        if (isShortForm(acronym)) current.titled.push({ offset: current.text.length, acronym, expansion });
      }
      for (const child of node.childNodes) visit(child, style.visibility === "visible");
      if (boundary) finishBlock();
    }

    visit(root);
    finishBlock();
    return blocks;
  }

  function rangeInBlock({ nodes }, start, end) {
    const first = nodes.find(({ node, start: offset }) => offset + node.length > start);
    const last = nodes.find(({ node, start: offset }) => offset + node.length >= end);
    if (!first || !last || end <= start) return null;
    const range = document.createRange();
    range.setStart(first.node, start - first.start);
    range.setEnd(last.node, end - last.start);
    return range;
  }

  // shortcut: scan a snapshot of the main page, add live indexing if frequently changing pages need it.
  const blocks = readBlocks(document.body ?? document.documentElement);
  const definitions = findDefinitions(blocks);
  const sources = new Map();
  const sentences = new Intl.Segmenter(undefined, { granularity: "sentence" });
  for (const [acronym, { block, source }] of definitions) {
    const anchor = rangeInBlock(block, source, source + 1);
    if (!anchor) continue;
    const { segment, index } = sentences.segment(block.text).containing(source);
    const start = index + segment.length - segment.trimStart().length;
    const end = index + segment.trimEnd().length;
    const sentence = rangeInBlock(block, start, end) ?? anchor;
    sources.set(acronym, { anchor, sentence });
  }
  const mentions = createMentionPattern(definitions);
  const highlight = new Highlight();
  const hits = new WeakMap();
  for (const { text, nodes } of blocks) {
    let nodeIndex = 0;
    for (const match of mentions ? text.matchAll(mentions) : []) {
      const acronym = match[1];
      const { expansion } = definitions.get(acronym);
      if (!expansion) continue;
      const matchEnd = match.index + match[0].length;
      while (nodes[nodeIndex].start + nodes[nodeIndex].node.length <= match.index) nodeIndex += 1;
      for (let index = nodeIndex; index < nodes.length && nodes[index].start < matchEnd; index += 1) {
        const { node, start: nodeOffset } = nodes[index];
        const start = Math.max(0, match.index - nodeOffset);
        const end = Math.min(node.length, matchEnd - nodeOffset);
        const range = document.createRange();
        range.setStart(node, start);
        range.setEnd(node, end);
        highlight.add(range);
        if (!hits.has(node)) hits.set(node, []);
        const nativeTitle = Boolean(node.parentElement.closest("abbr[title]"));
        hits.get(node).push({ start, end, range, acronym, expansion, nativeTitle });
      }
    }
  }
  CSS.highlights.set("acronym-reader", highlight);
  tooltipState.hits = hits;
  tooltipState.sources = sources;
  return Array.from(definitions, ([acronym, { expansion }]) => [acronym, expansion]);
})();
