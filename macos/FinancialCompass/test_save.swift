// Appended to an isolated copy of the real FinancialCompass Swift source.
// The WKWebView and script handler are the application's own, kept offscreen.
extension FinancialCompass {
    private func smokeStart() {
        DispatchQueue.main.asyncAfter(deadline: .now() + 36) {
            print("Review bridge timed out")
            exit(4)
        }
        smokePoll(0, 0)
    }

    private func smokePoll(_ step: Int, _ attempts: Int) {
        guard let web = window?.contentView as? WKWebView else {
            print("Missing smoke view")
            exit(2)
        }
        guard attempts < 115 else {
            print("Review bridge timed out at step", step)
            exit(3)
        }
        let script = #"""
        (() => {
          const q = s => document.querySelector(s);
          let row = q('#ledger .row');
          const step = \#(step);
          if (step === 1 && window.beforeFreshLoad) return 'wait';
          if (!row || !row.textContent.includes('Fixture Books')) return 'wait';
          if (step === 2) {
            if (q('#details').open) {
              let problem = q('#details [role=alert]')?.textContent;
              return problem && !problem.includes('Saving') ? 'Unexpected save error ' + problem : 'wait';
            }
            window.beforeFreshLoad = true;
            return 'ok';
          }
          if (step === 0) {
            if (!q('#needsReview')) return 'Missing queue';
            q('#needsReview').click();
            if (!q('#ledger .row')) return 'New transaction missing from queue';
            q('#needsReview').click();
            row = q('#ledger .row');
          }
          row.click();
          const category = q('#category'), note = q('#reviewNote'), reviewed = q('#reviewed'), tax = q('#tax');
          if (!category?.clientHeight || !note || !reviewed || !tax || !q('#saveReview')) return 'Missing transaction editor';
          const noteText = 'Fictional match <demo> — 文本';
          if (step === 0) {
            if (note.value || tax.checked) return 'Unexpected existing review';
            category.value = '2001';
            for (const event of ['input','change']) category.dispatchEvent(new Event(event, {bubbles:true}));
            if (category.value !== '2001') return 'Category not found';
            q('#tag').value = '1001';
            q('#tag').dispatchEvent(new Event('change',{bubbles:true}));
            note.value = noteText;
            note.dispatchEvent(new Event('input', {bubbles:true}));
            if (!reviewed.checked) reviewed.click();
            if (!tax.checked) tax.click();
            if (q('#saveReview').disabled) return 'Cannot save';
            q('#saveReview').click();
            return 'ok';
          }
          if (note.value !== noteText || category.value !== '2001' || !reviewed.checked || !tax.checked ||
              q('.chip')?.textContent !== 'Fictional travel')
            return 'Fresh launch failed to persist exact fields';
          q('#closeDialog').click();
          if (!q('#needsReview')) return 'Missing review filter';
          q('#needsReview').click();
          if (q('#ledger .row')) return 'Reviewed transaction still in queue';
          q('#needsReview').click();
          if (!q('#ledger .row')) return 'Missing transaction after clearing queue';
          return 'ok';
        })()
        """#
        web.evaluateJavaScript(script) { result, error in
            if let error {
                print("Review smoke WebKit error", step, error.localizedDescription)
                exit(5)
            }
            let value = result as? String
            if value == "wait" {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.09) {
                    self.smokePoll(step, attempts + 1)
                }
            } else if value != "ok" {
                print("Review smoke error", step, value ?? "no script result")
                exit(6)
            } else if step == 0 {
                print("Posted synthetic save request")
                self.smokePoll(2, 0)
            } else if step == 2 {
                print("Save completed. Reloading the entire WebKit document")
                web.loadFileURL(self.page, allowingReadAccessTo: self.webRoot)
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) {
                    self.smokePoll(1, 0)
                }
            } else {
                print("Review bridge passed. Saved category, Unicode note, tax and review survived a fresh read. Needs Review filter passed.")
                exit(0)
            }
        }
    }
}
