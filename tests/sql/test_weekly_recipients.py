import uuid


def test_weekly_recipients_returns_opted_in_with_home(db):
    u1, u2, u3 = (str(uuid.uuid4()) for _ in range(3))
    for u in (u1, u2, u3):
        db.execute("insert into auth.users (id) values (%s)", (u,))
    db.execute("""insert into profiles (user_id, commune, home, weekly_opt_in) values
        (%s, 'Houilles', ST_SetSRID(ST_MakePoint(2.18, 48.92),4326)::geography, true),
        (%s, 'Paris', ST_SetSRID(ST_MakePoint(2.35, 48.85),4326)::geography, false),
        (%s, null, null, true)""", (u1, u2, u3))
    db.execute("insert into children (user_id, birth_year) values (%s, 2019), (%s, 2022)", (u1, u1))
    rows = db.execute("select user_id::text, commune, lat, lon, birth_years from weekly_recipients()").fetchall()
    assert len(rows) == 1
    uid, commune, lat, lon, years = rows[0]
    assert uid == u1 and commune == "Houilles"
    assert round(lat, 2) == 48.92 and round(lon, 2) == 2.18
    assert sorted(years) == [2019, 2022]
