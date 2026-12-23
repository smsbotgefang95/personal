// Run with the shared visual queue. A local WebKit view with synthetic rows only.
// Pass the Web folder and, optionally, a directory for synthetic screenshots.
import AppKit
import WebKit

let web = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
let widths = [1180, 931, 821, 820, 636, 501, 390]

let fixture = """
const asOf = '2026-12-21T10:00:00-05:00';
const accounts = [
 ['Apple Wallet','Apple Cash','cash',243540],
 ['Bank of America','Advantage checking','cash',124553245],
 ['Chase','Everyday checking','cash',412348],
 ['CIT Bank','High yield savings','cash',519008],
 ['Apple Wallet','Apple Card','credit',-73009],
 ['Capital One','Rewards','credit',-24091],
 ['Chase','Travel rewards','credit',-12513],
 ['Citi','Credit card','credit',-30712],
 ['Fidelity','Investments','investment',121349632],
 ['Merrill','Retirement','investment',4670256],
 ['Bank of America','Business checking','cash',432100],
 ['Fidelity','Empty investment','investment',0]
].map(([institution,name,kind,balance], i) => ({
 id:String(i), name, institution, mask:institution==='Apple Wallet' ? '' : String(4020+i),
 kind, business:i===10, inactive:i===11, calculated:institution==='Apple Wallet',balance,
 warning:i===5 ? 'Bank update delayed' : '', updatedAt:asOf
}));
const transactions = [
 [0,1,'Market Street Bakery','Food and drink',-1840,true],
 [0,2,'Corner Books','General merchandise',-4295,false],
 [0,3,'Interest payment','Income',1526,false],
 [1,4,'Apple Card debit','Merchant unavailable',-3012,false],
 [1,5,'Union Coffee','Food and drink',-750,false],
 [1,9,'Dividend','Dividend',8169,false],
 [1,6,'Card payment','Transfer in',145600,false],
 [2,10,'A merchant with a very long name that must fit inside the transaction column','Transfer out',-125603499,true],
 [2,1,'Transfer to savings','Transfer out',-120000,false]
].map(([offset,account,name,detail,amount,pending]) => ({
 accountId:String(account),date:'2026-12-'+(21-offset),name,detail,amount,pending
}));
transactions.forEach((row,i) => Object.assign(row,{id:String(i),revision:'initial',review:null}));
const catalog = {
 categories:[{id:'a',name:'A long category name to fit in a narrow split transaction menu',group:'Personal',disabled:false},
             {id:'b',name:'Books',group:'Home',disabled:false}],
 tags:[{id:'trip',name:'Summer trip'},{id:'family',name:'Family'}]
};
window.receiveCompass({asOf, today:'2026-12-21', accounts,transactions,issues:[],catalog,reviewsAvailable:true});
"""

let check = """
const q = id => document.querySelector(id);
const check = (value, name) => {if (!value) throw new Error(name+' at '+innerWidth);};
const fits = el => el.scrollWidth <= el.clientWidth + 1;
const outside = el => el.getBoundingClientRect().right > innerWidth + 1;
check(q('#scopeName').textContent==='Personal accounts','personal default');
check(q('#ledger').children.length===11,'personal transaction count');
check(document.querySelectorAll('.account').length===10,'personal account count');
const compact = innerWidth <= 820;
if (compact) q('#openNav').click();
check(q('#sidebar').clientWidth > 0, 'open accounts');
check([...document.querySelectorAll('.account, #accounts, .brand, #views, #views button, .all')].every(fits),'sidebar overflow');
q('[data-view="all"]').click();
check(q('#ledger').children.length===12 && document.querySelectorAll('.account').length===12,'all accounts');
check(q('[data-account="11"]') && q('#accounts').textContent.includes('Inactive'),'inactive');
q('[data-view="business"]').click();
check(document.querySelectorAll('.account').length===1 && document.querySelectorAll('.row').length===1,'business filter');
q('[data-account="10"]').click();
check(!compact || !q('#sidebar').clientWidth,'close accounts');
check(q('#balance').textContent==='$4,321.00','balance');
check(q('.row').textContent.includes('Business'),'business account');
q('.row').click();
check(q('#details').open && fits(q('#details')) && !outside(q('#details')), 'dialog');
q('#closeDialog').click();
q('#range').value='30';
q('#range').dispatchEvent(new Event('change'));
check(q('.search').clientWidth >= 130,'search width');
check([...document.querySelectorAll('.heading,.scope,.tools,.row,#ledger,#main')].every(fits),'main overflow');
check(!outside(q('#pending')) && !outside(q('#needsReview')),'filter cutoff');
q('.all').click();
q('[data-view="personal"]').click();
q('#range').value='all';
q('#range').dispatchEvent(new Event('change'));
check([...document.querySelectorAll('.row')].every(fits),'list overflow');
q('#needsReview').click();
check(document.querySelectorAll('.row').length===7,'posted for review');
q('.row').click();
check(q('#editor') && q('#details').open,'open editor');
check(q('#category').clientHeight>0 && !q('.part') && q('#tag').clientHeight>0,'visible controls');
check(['#category','#tag'].every(k => getComputedStyle(q(k)).backgroundImage !== 'none'),'selection indicators');
q('#category').value='a';
q('#split').click();
check(!q('#category').clientHeight && q('.part select').clientHeight>0 && q('.part textarea').clientHeight>0,'visible split fields');
q('#tag').value='trip';
q('#tag').dispatchEvent(new Event('change',{bubbles:true}));
check([...document.querySelectorAll('#details,#editor,.part,.checks,.saveBar,.chips')].every(fits),'editor overflow');
check(!outside(q('#saveReview')),'save cutoff');
q('#closeDialog').click();
q('#discard .drop').click();
q('#needsReview').click();
if ([1180,390].includes(innerWidth)) {
  document.querySelectorAll('.row')[1].click();
  q('#category').value='b';
  q('#tag').value='trip';
  q('#tag').dispatchEvent(new Event('change',{bubbles:true}));
  q('#reviewed').click();
}
return String(innerWidth);
"""

final class Layout: NSObject, WKScriptMessageHandler {
    let view: WKWebView
    var index = 0

    override init() {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        view = WKWebView(frame: NSRect(x:0, y:0, width:1180, height:785), configuration:config)
        super.init()
        config.userContentController.add(self, name:"compass")
    }

    func load() {
        if index == widths.count { exit(0) }
        view.setFrameSize(NSSize(width: CGFloat(widths[index]), height:785))
        view.loadFileURL(web.appendingPathComponent("index.html"), allowingReadAccessTo:web)
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.body as? String == "refresh", message.frameInfo.isMainFrame,
              message.frameInfo.request.url?.lastPathComponent == "index.html" else { exit(2) }
        view.evaluateJavaScript("(() => { \(fixture)\n \(check) })()") { result, error in
            guard error == nil, result as? String == String(widths[self.index]) else {
                print("Layout failed", widths[self.index], error as Any, result as Any)
                exit(1)
            }
            print("Layout OK", widths[self.index])
            if CommandLine.arguments.count > 2 && [1180,390].contains(widths[self.index]) {
                self.view.takeSnapshot(with:nil) { image, _ in
                    let file = URL(fileURLWithPath:CommandLine.arguments[2], isDirectory:true)
                        .appendingPathComponent("sample-\(widths[self.index]).png")
                    guard let tiff = image?.tiffRepresentation,
                          let png = NSBitmapImageRep(data:tiff)?.representation(using:.png, properties:[:]),
                          (try? png.write(to:file)) != nil else { exit(3) }
                    self.next()
                }
            } else { self.next() }
        }
    }

    func next() {
        index += 1
        load()
    }
}

let app = NSApplication.shared
app.setActivationPolicy(.prohibited)
let layout = Layout()
DispatchQueue.main.async { layout.load() }
DispatchQueue.main.asyncAfter(deadline:.now() + 45) { print("Layout timed out"); exit(4) }
app.run()
