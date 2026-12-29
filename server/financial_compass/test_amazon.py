import tempfile
from pathlib import Path
import unittest
from .amazon import Orders, annotate, ingest


class AmazonTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.store = Orders(Path(tmp.name).resolve(), lambda op, data: b'x'*28 + data if op == 'seal' else data[28:])
        self.order = dict(id='111-2222222-3333333', items=['Coffee'], cents=1234, date='2026-10-01', mask='1234')
        self.tx = dict(name='AMZN Mktp US', amount=-1234, accountId='c', date='2026-10-04', pending=False, review={'note':'keep'})
        ingest([self.order], self.store)

    def linked(self, *rows):
        data = dict(accounts=[dict(id='c', mask='1234', kind='credit')], transactions=list(rows), issues=[])
        annotate(data, self.store)
        self.assertFalse(data['issues'])
        return [t['amazon'] for t in rows if 'amazon' in t]

    def test_unique(self):
        ingest([self.order], self.store)
        self.assertEqual(self.linked(self.tx), [dict(id=self.order['id'], items=['Coffee'])])
        self.assertEqual(self.tx['review'], {'note':'keep'})

    def test_skip(self):
        for change in [dict(amount=1234), dict(amount=-1233), dict(name='Other'), dict(date='2026-10-10'),
                       dict(accountId='d'), dict(pending=True)]:
            self.assertFalse(self.linked(dict(self.tx, **change)))
        self.assertFalse(self.linked(self.tx, self.tx.copy()))
        ingest([dict(self.order, id='111-2222222-3333334')], self.store)
        self.assertFalse(self.linked(self.tx))

    def test_invalid(self):
        old = self.store.load()
        with self.assertRaises(ValueError):
            ingest([dict(self.order, id='https://example.org')], self.store)
        self.assertEqual(old, self.store.load())

    def test_archive_without_link(self):
        for changes in [dict(flags=['cancelled']),dict(flags=['zero'],cents=0),
                        dict(flags=['multipleCards'],mask=None),dict(flags=['title'],items=[]),
                        dict(flags=['total','date'],cents=None,date=None)]:
            partial = dict(self.order, **changes)
            ingest([partial], self.store)
            self.assertEqual(self.store.load()['orders'][partial['id']],partial)
            self.assertFalse(self.linked(self.tx))
        self.assertEqual(self.store.load()['prior'][self.order['id']],self.order)
        ingest([self.order], self.store)
        self.assertTrue(self.linked(self.tx))

    def test_reject_invalid_partial(self):
        for changes in [dict(flags=['unknown']),dict(mask=None),dict(cents=0),dict(flags=['zero'])]:
            with self.assertRaises(ValueError):
                ingest([dict(self.order, **changes)],self.store)

    def test_gift_remainder_needs_exact_unique_posted_charge(self):
        ingest([dict(self.order, flags=['gift'])], self.store)
        self.assertFalse(self.linked(dict(self.tx, pending=True)))
        self.assertFalse(self.linked(dict(self.tx, amount=-1235)))
        self.assertFalse(self.linked(self.tx, self.tx.copy()))
        self.assertTrue(self.linked(self.tx))

    def test_unique_overlap_in_either_order(self):
        later = dict(self.order, id='111-2222222-3333334', date='2026-10-06', items=['Tea'])
        ingest([later], self.store)
        for reverse in [False, True]:
            early = dict(self.tx, authorizedDate='2026-10-02')
            late = dict(self.tx, date='2026-10-09', authorizedDate='2026-10-06')
            self.linked(*([late, early] if reverse else [early, late]))
            self.assertEqual(early['amazon']['id'], self.order['id'])
            self.assertEqual(late['amazon']['id'], later['id'])

    def test_overlap_requires_complete_unambiguous_posted_group(self):
        ingest([dict(self.order, date='2026-10-06', id='111-2222222-3333334')], self.store)
        late = dict(self.tx, date='2026-10-09', authorizedDate='2026-10-06')
        for change in [dict(authorizedDate='2026-10-05'), dict(authorizedDate=None),
                       dict(authorizedDate='2026-10-02',pending=True)]:
            self.assertFalse(self.linked(dict(self.tx, **change), late.copy()))
        self.assertFalse(self.linked(late.copy()))
        self.assertFalse(self.linked(late.copy(),late.copy(),dict(self.tx,authorizedDate='2026-10-02')))

    def test_ambiguous_tail_does_not_partially_link(self):
        ingest([dict(self.order,date='2026-10-06',id='111-2222222-3333334'),
                dict(self.order,date='2026-10-06',id='111-2222222-3333335')],self.store)
        late = dict(self.tx, date='2026-10-09', authorizedDate='2026-10-06')
        self.assertFalse(self.linked(dict(self.tx,authorizedDate='2026-10-02'),late,late.copy()))
