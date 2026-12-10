export async function scanTab(tabId) {
  const target = { tabId };
  await chrome.scripting.insertCSS({ target, files: ["reader.css"] });
  const [{ result }] = await chrome.scripting.executeScript({
    target,
    files: ["definitions.js", "reader.js"],
  });
  return result;
}
