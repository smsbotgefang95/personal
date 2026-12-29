function sendOrders(rows) {
  return new Promise((resolve,reject) => {
    const port = chrome.runtime.connectNative('com.homehomehooray.amazon');
    port.onDisconnect.addListener(() => {
      reject(new Error(chrome.runtime.lastError?.message || 'Host disconnected'));
    });
    port.onMessage.addListener(result => {
      resolve(result);
      port.disconnect();
    });
    port.postMessage(rows);
  });
}

chrome.action.onClicked.addListener(() => chrome.tabs.create({url:'https://www.amazon.com/your-orders/orders'}));
chrome.runtime.onMessage.addListener((rows, sender, reply) => {
  if (sender.origin !== 'https://www.amazon.com' || !sender.tab || sender.frameId !== 0) return;
  if (rows?.scan) {
    launch(true);
    return;
  }
  if (!Array.isArray(rows)) return;
  const tabId = sender.tab.id;
  async function save() {
    let text = '0', title = 'No supported orders found. Try opening an order detail page.';
    if (rows.length) {
      try {
        const result = await sendOrders(rows);
        if (!result.saved) throw Error('Order batch rejected');
        text = String(result.saved);
        title = text + ' orders synced from this page. Reload Financial Compass (⌘R).';
      } catch (error) {
        const reasons = [
          [/not found/i,'HOST','Chrome could not find the local receiver.'],
          [/forbidden|denied/i,'AUTH','Check the extension ID in the receiver registration.'],
          [/rejected/i,'DATA','Check order fields and local vault availability.'],
          [/exited|disconnected/i,'EXIT','The local receiver closed before replying.'],
          [/start/i,'RUN','Chrome could not launch the receiver.']
        ];
        const reason = reasons.find(([pattern]) => pattern.test(error.message));
        text = reason?.[1] || 'ERR';
        title = reason?.[2] || 'Could not send orders to Financial Compass.';
      }
    }
    await chrome.action.setBadgeText({tabId,text});
    await chrome.action.setTitle({tabId,title});
  }
  save().then(() => reply(true), () => reply(false));
  return true;
});

if (typeof importScripts === 'function') importScripts('schedule.js');
