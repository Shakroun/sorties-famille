class FakeTable:
    def __init__(self, store, name):
        self.store, self.name, self._rows = store, name, None

    def upsert(self, rows, on_conflict="id"):
        self._rows = rows
        return self

    def execute(self):
        table = self.store.setdefault(self.name, {})
        for r in self._rows:
            table.setdefault(r["id"], {"hidden": False, "report_count": 0}).update(r)
        return self


class FakeClient:
    def __init__(self):
        self.store = {}

    def table(self, name):
        return FakeTable(self.store, name)
