class FakeTable:
    def __init__(self, store, name):
        self.store, self.name, self._rows, self._filters, self._delete = store, name, None, [], False

    def upsert(self, rows, on_conflict="id"):
        self._rows = rows
        return self

    def delete(self):
        self._delete = True
        return self

    def eq(self, col, val):
        self._filters.append(lambda r: r.get(col) == val)
        return self

    def like(self, col, pattern):
        prefix = pattern.rstrip("%")
        self._filters.append(lambda r: str(r.get(col, "")).startswith(prefix))
        return self

    def lt(self, col, val):
        self._filters.append(lambda r: r.get(col) < val)
        return self

    def gte(self, col, val):
        self._filters.append(lambda r: r.get(col) >= val)
        return self

    def execute(self):
        table = self.store.setdefault(self.name, {})
        if self._delete:
            for k in [k for k, r in table.items() if all(f(r) for f in self._filters)]:
                del table[k]
            return self
        for r in self._rows:
            table.setdefault(r["id"], {"hidden": False, "report_count": 0}).update(r)
        return self


class FakeClient:
    def __init__(self):
        self.store = {}

    def table(self, name):
        return FakeTable(self.store, name)
