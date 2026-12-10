# Acronym Reader

Hover over a dotted underline to see the first expansion found on the page. Acronym Reader recognizes forms such as “polymerase chain reaction (PCR),” “PCR (polymerase chain reaction),” figure-legend entries such as “wt, wild-type,” and HTML abbreviations with definitions. It uses the page itself as its source.

## Add it to Chrome

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select this project’s [extension](./extension) folder.
3. Open Chrome’s **Extensions** menu and pin **Acronym Reader** to the toolbar.

See [Chrome’s guide to loading an unpacked extension](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked).

## Use it

- **On any regular HTTP or HTTPS page.** Underlines appear automatically when the page loads. Hover over one to see its expansion. Click the toolbar icon to list definitions.
- **After more content loads.** Open the popup again to refresh the scan.
- **Jump to a definition.** Click an underlined acronym or select a term in the extension popup to jump to its highlighted definition sentence. Press **⌘Z** on the page to clear the highlight and return to your previous reading position. Acronyms inside links still follow the link when clicked.

The extension works on regular HTML pages in Chrome. The scan covers the main document. Chrome’s PDF viewer, embedded frames, and browser settings pages are outside its scope. Scanning happens locally.

## Check

Run `node --test` from the project folder.
