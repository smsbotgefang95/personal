"""Synthetic ledgers and a temporary record. No real Keychain or financial data."""
from copy import deepcopy
from io import BytesIO
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from . import reviews, storage, viewer
from .test_sync import FakeVault


CATALOG = {
    "categories": [
        {"id": "food", "name": "Other", "group": "Food", "disabled": False},
        {"id": "home", "name": "Other", "group": "Home", "disabled": False},
        {"id": "old", "name": "Legacy", "group": "Home", "disabled": True}],
    "tags": [{"id": "trip", "name": "Sample trip"}]}
REVIEW = {"categoryId": "food", "tagIds": ["trip"], "note": "Example\n🍐", "reviewed": True,
          "tax": False, "splits": []}


def split(a=-101, b=-199):
    return dict(REVIEW, categoryId="", splits=[
        {"categoryId": "food", "amount": a}, {"categoryId": "home", "amount": b}])


class ReviewTests(unittest.TestCase):
    def setUp(self):
        root = Path(self.enterContext(tempfile.TemporaryDirectory())).resolve()
        self.store = reviews.ReviewStore(root, FakeVault())
        self.enterContext(patch.object(reviews, "ReviewStore", return_value=self.store))
        self.row = {"id": "example", "name": "Fictional shop", "accountId": "account",
                    "amount": -300, "pending": False}
        self.rows = [self.row, dict(self.row, id="second")]
        self.enterContext(patch.object(viewer, "_ledgers", side_effect=lambda *args: {
            "accounts": [], "issues": [], "transactions": deepcopy(self.rows)}))
        reviews.seed_catalog(CATALOG)
        self.before = viewer.snapshot()["transactions"][0]

    def save(self, review=REVIEW, *, row=None, **fields):
        row = row or self.before
        data = dict(id=row["id"], revision=row["revision"], review=review, **fields)
        return viewer.serve(["save-review"], BytesIO(json.dumps(data).encode()))

    def test_seed_once_and_round_trip(self):
        result = self.save()
        self.assertEqual(result, viewer.snapshot())
        self.assertEqual(result["catalog"], CATALOG)
        first, second = result["transactions"]
        self.assertEqual(first["review"], REVIEW)
        self.assertIsNone(second["review"])
        self.assertNotEqual(first["revision"], self.before["revision"])
        self.assertEqual(self.store.vault.initializations, 0)
        self.assertEqual(self.store.path.stat().st_mode & 0o777, 0o600)
        self.assertNotIn(b"Example", self.store.path.read_bytes())
        with self.assertRaises(storage.StorageError):
            reviews.seed_catalog(CATALOG)
        self.assertEqual(self.save(), {"error": "stale"})
        self.assertEqual(viewer.snapshot(), result)

    def test_correction_reopens_review_and_preserves_original_splits(self):
        first = self.save(split())["transactions"][0]
        self.row["amount"] = -303
        self.assertEqual(self.save(row=first), {"error": "stale"})
        changed = viewer.snapshot()["transactions"][0]
        self.assertTrue(changed["reviewChanged"])
        self.assertEqual(changed["previousSplits"], split()["splits"])
        self.assertEqual(changed["review"], dict(REVIEW, categoryId="", reviewed=False))
        update = split(-101, -202)
        result = self.save(update, row=changed)["transactions"][0]
        self.assertEqual(result["review"], update)
        self.assertFalse(result["reviewChanged"])
        self.assertNotIn("previousSplits", result)
        history = self.store.load()["entries"]["example"]
        self.assertEqual([item["review"] for item in history], [split(), update])
        self.rows.pop(0)
        self.save(row=viewer.snapshot()["transactions"][0])
        self.assertEqual(history, self.store.load()["entries"]["example"])

    def test_same_amount_and_description_are_never_a_key(self):
        self.row.update(pending=True)
        self.assertEqual(self.save(row=viewer.snapshot()["transactions"][0]), {"error": "stale"})
        self.row.update(pending=False)
        self.rows.append(dict(self.row))
        self.assertEqual(self.save(), {"error": "stale"})
        self.rows[:] = self.rows[1:2]
        self.assertEqual(self.save(), {"error": "stale"})
        self.assertEqual(self.store.load()["entries"], {})

    def test_positive_amounts_and_optional_fields(self):
        self.row["amount"] = 300
        row = viewer.snapshot()["transactions"][0]
        annotated = dict(split(101, 199), tax=True, note="", tagIds=[])
        result = self.save(annotated, row=row)["transactions"][0]
        self.assertEqual(result["review"], annotated)
        blank = dict(REVIEW, categoryId="", tagIds=[], reviewed=False, note="")
        self.assertEqual(self.save(blank, row=result)["transactions"][0]["review"], blank)

    def test_part_notes_remain_separate_from_the_parent_and_each_other(self):
        parts = split()
        parts["splits"][0]["note"] = "Sample part\n🍐"
        parts["splits"][1]["note"] = "Separate part"
        result = self.save(parts)
        self.assertEqual(viewer.snapshot()["transactions"][0]["review"], parts)
        parts["splits"][1]["note"] = "a" * 501
        self.assertEqual(self.save(parts, row=result["transactions"][0]), {"error": "invalid"})

    def test_reject_bad_fields_and_unbalanced_or_wrong_sign_splits(self):
        original = self.store.path.read_bytes()
        self.assertEqual(self.save(extra=True), {"error": "invalid"})
        for review in (
                None, {}, dict(REVIEW, unknown=1), dict(REVIEW, reviewed=1), dict(REVIEW, tax=0),
                dict(REVIEW, note="a"*2001), dict(REVIEW, note="\ud800"),
                dict(REVIEW, tagIds=["unknown"]), dict(REVIEW, tagIds=["trip", "trip"]),
                dict(REVIEW, tagIds=[{}]), dict(REVIEW, categoryId=["food"]),
                dict(REVIEW, categoryId="old"), dict(REVIEW, categoryId="unknown"),
                split(-101, -198), split(1, -301), split(0, -300), split(-101.0, -199),
                dict(split(), categoryId="food"), dict(split(), splits=split()["splits"][:1]),
                dict(split(), splits=[{"categoryId": "food", "amount": -10}]*30),
                dict(split(), splits=[{"categoryId": "old", "amount": -150}]*2),
                dict(split(), splits=[{"categoryId": "food", "amount": -150, "extra": 1}]*2)):
            with self.subTest(review=review):
                self.assertEqual(self.save(review), {"error": "invalid"})
        self.assertEqual(self.store.path.read_bytes(), original)

    def test_bounded_local_protocol(self):
        self.assertEqual(viewer.serve([], BytesIO()), viewer.snapshot())
        self.assertEqual(viewer.serve(["other"], BytesIO()), {"error": "invalid"})
        for payload in (b"\xff", b"{", b'{"id":"one","id":"two"}', b" " * 65537):
            with self.subTest(size=len(payload)):
                self.assertEqual(viewer.serve(["save-review"], BytesIO(payload)), {"error": "invalid"})
        self.assertEqual(self.store.load()["entries"], {})

    def test_lock_contention_missing_or_damaged_data_never_overwrites_reviews(self):
        with self.store.locked():
            self.assertEqual(self.save(), {"error": "busy"})
        state = self.store.load()
        state["entries"]["orphan"] = [{"broken": True}]
        self.store.save(state)
        original = self.store.path.read_bytes()
        self.assertEqual(self.save(), {"error": "unavailable"})
        self.assertEqual(self.store.path.read_bytes(), original)
        self.store.vault.records.clear()
        result = viewer.snapshot()
        self.assertFalse(result["reviewsAvailable"])
        self.assertEqual(len(result["transactions"]), 2)
        self.assertTrue(result["issues"])
        self.assertEqual(self.save(), {"error": "unavailable"})
        self.assertEqual(self.store.path.read_bytes(), original)
        self.store.path.unlink()
        self.assertEqual(self.save(), {"error": "unavailable"})
        self.assertFalse(self.store.path.exists())
