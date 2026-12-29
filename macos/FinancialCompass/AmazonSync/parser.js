'use strict';
function extract({html,id}) {
  // Keep Amazon scripts and remote resources inert.
  const template = document.createElement('template');
  template.innerHTML = html;
  const root = template.content;
  if (id) {
    if (!root.textContent.includes(id)) return {error:'AUTH'};
    return {order:parseOrder({body:root,querySelectorAll:s=>root.querySelectorAll(s)},id,true) || null};
  }
  const ids = new Set(), years = new Set();
  for (const link of root.querySelectorAll('a[href*="order-details"]')) {
    const n = new URL(link.getAttribute('href'),'https://www.amazon.com').searchParams.get('orderID');
    if (/^\d{3}-\d{7}-\d{7}$/.test(n)) ids.add(n);
  }
  for (const option of root.querySelectorAll('option')) {
    const year = option.value.match(/^year-((?:19|20)\d\d)$/) || option.textContent.trim().match(/^((?:19|20)\d\d)$/);
    if (year) years.add(+year[1]);
  }
  const next = root.querySelector('.a-pagination .a-last a[href],a[rel="next"],.a-last a[href*="startIndex"]');
  const offset = next && new URL(next.getAttribute('href'),'https://www.amazon.com').searchParams.get('startIndex');
  const text = Array.from(root.querySelectorAll('script,style,noscript'));
  text.forEach(node=>node.remove());
  const visible = root.textContent.replace(/,/g,'').replace(/[\s\u200b-\u200f]+/g,' ');
  const total = visible.match(/(\d+)\s+orders?\s+placed/i);
  const count = total?.[1] ?? root.querySelector('.num-orders')?.textContent.replace(/,/g,'').match(/\d+/)?.[0];
  if (!ids.size && count !== '0') return {error:'AUTH'};
  return {ids:[...ids],years:[...years].sort((a,b)=>b-a),next:offset ? Number(offset) : null,
    count:count ? Number(count) : null};
}
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  if (sender.id !== chrome.runtime.id || msg?.target !== 'parser') return;
  try { reply(extract(msg)); } catch { reply({error:'PAGE'}); }
});
