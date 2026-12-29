from copy import deepcopy
import unittest
from . import monarch_history as h, reviews


class HistoryTests(unittest.TestCase):
    def setUp(self):
        self.account = dict(id='card', kind='credit', mask='1234')
        self.bank = [dict(id='native', accountId='card', date='2026-06-01')]
        self.catalog = dict(categories=[dict(id='c',name='Home',group='Needs',disabled=False)],
                            tags=[dict(id='tag',name='Example')])
        self.orders = {'o': dict(id='o',mask='1234',date='2026-05-01',cents=500,items=['Cup'])}
        self.src = dict(id='a',account_id='b',account='Card 1234',amount=-5,merchant='Amazon',
                        pending=False,date='2026-05-02',category_id='c',category='Home',
                        notes='Cup',reviewed=True,is_split=False,cleansed_description='AMZN ABC')
        self.batch = [dict(order='o',source=self.src)]

    def validate(self):
        h.verify(self.batch,self.account,self.bank,self.orders,self.catalog,{})

    def read(self):
        data = dict(accounts=[self.account], transactions=deepcopy(self.bank), issues=[],amazonSync=dict(linked=0))
        return h.merge(data,dict(account='card',batch=self.batch),self.orders)

    def test_display_and_later_local_edit(self):
        self.validate()
        state = dict(catalog=self.catalog,entries={})
        result = reviews._display(self.read(),state)
        row = result['transactions'][-1]
        self.assertEqual(row['amazon']['id'],'o')
        self.assertEqual(row['review']['note'],'Cup')
        state['entries'][row['id']]=[dict(amount=-500,review=dict(row['review'],note='New'))]
        edited = reviews._display(self.read(),state)['transactions'][-1]
        self.assertEqual(edited['review']['note'],'New')
        self.assertEqual(edited['initialReview']['note'],'Cup')

    def test_backfill_or_duplicate_hidden(self):
        self.bank[0]['date']=self.src['date']
        with self.assertRaises(ValueError):
            self.validate()
        self.assertEqual(self.read()['transactions'],self.bank)
        self.bank[0]['date']='2026-06-01'
        self.batch.append(deepcopy(self.batch[0]))
        with self.assertRaises(ValueError):
            self.validate()
        self.assertEqual(len(self.read()['transactions']),2)

    def test_reject_wrong_card_amount_or_category(self):
        for change in [dict(account='Card 9999'),dict(amount=-4),dict(category='Other'),dict(pending=True)]:
            self.batch[0]['source']=dict(self.src,**change)
            with self.assertRaises(ValueError):
                self.validate()

    def test_split_keeps_children_without_duplicate_postings(self):
        self.src.update(is_split=True,splits=[
            dict(category_id='c',category='Home',amount=-v,notes=str(v),reviewed=True,
                 tags=['Example'],tag_ids=['tag']) for v in [2,3]])
        self.validate()
        row=self.read()['transactions'][-1]
        self.assertEqual(len(self.read()['transactions']),2)
        self.assertEqual(row['sourceParts'][0]['tags'],['Example'])
        self.assertEqual([p['amount'] for p in row['initialReview']['splits']],[-200,-300])
