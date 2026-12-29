'use strict';
function parseOrder(doc, id, archive=false) {
  const clean = s => s.replace(/[\s\u200b-\u200f\u202a-\u202e]+/g,' ').trim();
  const walker = document.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  const parts = [];
  while (walker.nextNode()) {
    if (!walker.currentNode.parentElement?.closest('script, style, noscript')) parts.push(walker.currentNode.data);
  }
  const body = clean(parts.join(' '));
  if (!body.includes(id)) return;
  const flags = [];
  if (/\b(?:cancelled|canceled)\b/i.test(body)) flags.push('cancelled');
  if (/gift card amount|gift card balance/i.test(body)) flags.push('gift');
  if (/rewards points applied/i.test(body)) flags.push('points');
  const placed = body.match(/Order placed(?: on)?\s*:?\s*([A-Za-z]+ \d{1,2}, \d{4})/i);
  const total = body.match(/Grand Total\s*:?\s*\$([\d,]+\.\d{2})/i);
  const cards = new Set(Array.from(body.matchAll(/(?:ending in|(?:visa|mastercard|discover|amex|american express|payment method)[^$:\d]{0,30}?(?:[•●·∙*]{2,}|…))\s*(\d{4})\b/gi), m => m[1]));
  const items = new Set();
  for (const a of doc.querySelectorAll('a[href*="/dp/"],a[href*="/gp/product/"]')) {
    if (a.closest('#rhf, footer, nav, [class*="carousel"], [id*="recommend"]')) continue;
    if (!a.href.includes('yo_dt_b_asin_title') && !a.closest('.shipment, [data-component="shipment"], [data-component="itemTitleContainer"], .yohtmlc-product-title, .yohtmlc-product-title-container, .a-fixed-left-grid-col, .shipment-is-delivered, .yohtmlc-item, .a-fixed-left-grid, [data-component="itemTitle"], .item-view-left-col-inner')) continue;
    const name = clean(a.textContent.replace(/[\p{Cf}\p{Co}\p{Cn}]/gu,'').replace(/\p{Cc}/gu,' '));
    if (name && name.length <= 512) items.add(name);
  }
  const stamp = placed ? Date.parse(placed[1] + ' UTC') : NaN;
  const date = Number.isFinite(stamp) ? new Date(stamp).toISOString().slice(0,10) : null;
  const cents = total ? Number(total[1].replace(/[,.]/g,'')) : null;
  if (!date) flags.push('date');
  if (cents === null) flags.push('total');
  if (cents === 0) flags.push('zero');
  if (!cards.size) flags.push('noCard');
  if (cards.size > 1) flags.push('multipleCards');
  if (!items.size) flags.push('title');
  if (cents >= 1e10 || items.size>100) return;
  if (flags.length) {
    if (!archive || (!date && !items.size && cents === null)) return;
    return {id,items:[...items],date,cents,mask:cards.size===1?[...cards][0]:null,flags};
  }
  return {id,items:[...items],date,mask:[...cards][0],cents};
}

async function syncOrders() {
  const ids = new Set();
  const detail = location.pathname.endsWith('/order-details');
  const links = detail ? [location] : document.querySelectorAll('a[href*="order-details"]');
  for (const link of links) {
    const id = new URL(link.href).searchParams.get('orderID');
    if (/^\d{3}-\d{7}-\d{7}$/.test(id)) ids.add(id);
  }
  const rows = [];
  for (const id of [...ids].slice(0, 50)) {
    let doc = document;
    if (!detail) {
      const response = await fetch('/gp/your-account/order-details?orderID=' + id,
        {mode:'same-origin', signal:AbortSignal.timeout(15000)});
      if (!response.ok || !response.url.includes('order-details')) break;
      const template = document.createElement('template');
      template.innerHTML = await response.text();
      doc = {body:template.content, querySelectorAll:s => template.content.querySelectorAll(s)};
      if (!doc.body.textContent.includes(id)) break;
    }
    const row = parseOrder(doc, id, true);
    if (row) rows.push(row);
  }
  await chrome.runtime.sendMessage(rows);
}
if (typeof chrome !== 'undefined' && chrome.runtime?.id && location.origin === 'https://www.amazon.com') {
  if (location.pathname.endsWith('/order-details')) syncOrders().catch(() => chrome.runtime.sendMessage([]));
  else chrome.runtime.sendMessage({scan:true});
}
