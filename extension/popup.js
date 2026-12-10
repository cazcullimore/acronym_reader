import { scanTab } from "./scan.js";

const status = document.querySelector("#status");
const list = document.querySelector("#definitions");

async function readCurrentTab() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const definitions = await scanTab(tab.id);
    status.textContent = definitions.length
      ? "Hover to read an expansion. Click an underlined acronym or a term below to jump to its definition."
      : "No acronym definitions found on this page.";
    for (const [acronym, expansion] of definitions) {
      const term = document.createElement("dt");
      const definition = document.createElement("dd");
      const jump = document.createElement("button");
      jump.type = "button";
      jump.className = "jump";
      jump.textContent = acronym;
      jump.addEventListener("click", async () => {
        try {
          const [{ result }] = await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            func: (term) => globalThis.acronymReaderTooltip?.jumpToDefinition(term),
            args: [acronym],
          });
          if (!result) throw new Error();
          window.close();
        } catch {
          status.textContent = "This definition moved. Reopen the popup to scan the page again.";
        }
      });
      term.append(jump);
      definition.textContent = expansion;
      list.append(term, definition);
    }
  } catch {
    status.textContent = "This tab can’t be scanned. Open a regular web page to use Acronym Reader.";
  }
}

readCurrentTab();
