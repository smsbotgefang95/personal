from copy import deepcopy
import unittest
from unittest.mock import patch
from . import history_worker as w


class AutoHistoryTests(unittest.TestCase):
    def setUp(self):
        self.key = "123-1234567-1234567"
        self.order = dict(id=self.key, mask="1234", date="2025-01-01", cents=500,
                          items=["Example ceramic tea cup"])
        self.row = dict(id="source", account_id="remote", date="2025-01-03", pending=False,
                        account="Card 1234", merchant="Amazon", amount=-5, notes="orderID="+self.key,
                        reviewed=False, is_split=False, category_id="c", category="Home",
                        cleansed_description="AMZN XYZ", tags=["Gift"], tag_ids=["g"])
        self.bank = [dict(id="live", accountId="card", date="2025-02-01")]
        self.account = dict(id="card", mask="1234", kind="credit")
        self.catalog = dict(categories=[dict(id="c",name="Home",group="Needs",disabled=False)],
                            tags=[dict(id="g",name="Gift")])

    def match(self, rows, prior=(), extra=None):
        orders = {self.key:self.order, **(extra or {})}
        return w.select(rows,set(orders),orders,self.account,"remote",self.bank,prior,self.catalog,{})

    def test_repeated_runs_and_edits(self):
        first = self.match([self.row])
        self.assertEqual(first[0]["source"],self.row)
        self.assertFalse(self.match([dict(self.row,reviewed=True)],first))
        self.assertFalse(self.match([dict(self.row,id="new")],first))

    def test_unresolved_fields_and_overlaps(self):
        for change in [dict(notes="Gifts"),dict(notes="orderID=123-1234567-2222222"),
                       dict(notes=None),dict(pending=True),dict(amount=-6),dict(account_id="other"),
                       dict(tag_ids=["unknown"]),dict(category="Changed"),dict(hide_from_reports=True)]:
            self.assertFalse(self.match([dict(self.row,**change)]))
        self.bank[0]["date"]=self.row["date"]
        self.assertFalse(self.match([self.row]))

    def test_missing_description_requires_order_id_and_unique_posting(self):
        row = dict(self.row, cleansed_description=None)
        self.assertEqual(len(self.match([row])),1)
        self.assertFalse(self.match([dict(row, notes=self.order["items"][0])]))
        self.assertFalse(self.match([row, dict(self.row,id="different",notes="other")]))
        self.assertFalse(self.match([row],[dict(order="other",source=dict(self.row,id="different"))]))

    def test_price_collisions(self):
        self.assertFalse(self.match([self.row,dict(self.row,id="other")]))
        second = "123-1234567-1111111"
        self.assertFalse(self.match([dict(self.row,notes=self.order["items"][0])],
                                    extra={second:dict(self.order,id=second)}))
        self.assertEqual(self.match([dict(self.row,notes=self.order["items"][0])])[0]["evidence"],"title")

    def test_title_change(self):
        self.order["items"]=["Sample 12345 Kitchen Scale with display"]
        self.assertEqual(self.match([dict(self.row,notes="Sample 12345 New Kitchen Scale")])[0]["evidence"],"model")
        for note in ["Sample 99999 Kitchen Scale","Other 12345 Kitchen Scale","Sample 12345 Travel Scale"]:
            self.assertFalse(self.match([dict(self.row,notes=note)]))

    def test_split_roundtrip_and_conflicting_child(self):
        row=dict(self.row,is_split=True,splits=[dict(self.row,id=str(n),amount=-n,notes="Part "+str(n))
                                              for n in [2,3]])
        before=deepcopy(row)
        self.assertEqual(self.match([row])[0]["source"],before)
        row["splits"][0]["notes"]="123-3333333-4444444"
        self.assertFalse(self.match([row]))
        row["splits"][0].update(notes="Part",amount=-1)
        self.assertFalse(self.match([row]))

    def test_pagination(self):
        pages=[dict(transactions=[self.row],transaction_count=2,next_offset=1),
               dict(transactions=[dict(self.row,id="other")],transaction_count=2)]
        def read(batch):
            return w.fetch(lambda key,args:batch[args['offset']],"Card","remote","2025-01-01","2025-01-31")
        self.assertEqual(len(read(pages)),2)
        pages[1]["transactions"]=[self.row]
        with self.assertRaises(ValueError):
            read(pages)
        pages[0]["next_offset"]=None
        with self.assertRaises(ValueError):
            read(pages)

    def test_expired_grant_never_exchanges(self):
        with patch.object(w.local,"Grant") as auth, patch.object(w.mcp,"exchange") as exchange:
            auth.return_value.load.return_value=dict(refresh=True,verified=True,end="2001-01-01")
            with self.assertRaises(ValueError):
                w.client()
            exchange.assert_not_called()
