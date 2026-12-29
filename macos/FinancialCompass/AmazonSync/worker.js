chrome.action.onClicked.addListener(() => chrome.tabs.create({url:'https://www.amazon.com/your-orders/orders'}));
chrome.runtime.onMessage.addListener((rows, sender, reply) => {
  if (sender.origin !== 'https://www.amazon.com' || !sender.tab || sender.frameId !== 0) return;
  const tabId = sender.tab.id;
  async function save() {
    let text = '0', title = 'No supported orders found. Try opening an order detail page.';
    if (rows.length) {
      try {
        const result = await chrome.runtime.sendNativeMessage('com.homehomehooray.amazon', rows);
        if (!result.saved) throw Error();
        text = String(result.saved);
        title = text + ' orders synced from this page. Reload Financial Compass (⌘R).';
      } catch {
        text = '!';
        title = 'Sync failed. Check the Financial Compass native host and vault, then reload.';
      }
    }
    await chrome.action.setBadgeText({tabId,text});
    await chrome.action.setTitle({tabId,title});
  }
  save().then(() => reply(true), () => reply(false));
  return true;
});
