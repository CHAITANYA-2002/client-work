-- SQLite functions the business SQL uses, for the hosted PostgreSQL demo.
-- Dates stay ISO text, exactly as in the portable SQLite schema.
CREATE OR REPLACE FUNCTION julianday(value TEXT) RETURNS DOUBLE PRECISION LANGUAGE sql STABLE AS
$$ SELECT EXTRACT(EPOCH FROM (value::timestamp - TIMESTAMP '2000-01-01 12:00'))::double precision / 86400 + 2451545 $$;

CREATE OR REPLACE FUNCTION date(value TEXT, shift TEXT) RETURNS TEXT LANGUAGE sql STABLE AS
$$ SELECT to_char((CASE WHEN value = 'now' THEN now() AT TIME ZONE 'utc' ELSE value::timestamp END)
                  + shift::interval, 'YYYY-MM-DD') $$;

CREATE OR REPLACE FUNCTION datetime(value TEXT) RETURNS TEXT LANGUAGE sql STABLE AS
$$ SELECT to_char(CASE WHEN value = 'now' THEN now() AT TIME ZONE 'utc' ELSE value::timestamp END,
                  'YYYY-MM-DD HH24:MI:SS') $$;

CREATE OR REPLACE FUNCTION round(value DOUBLE PRECISION, digits INTEGER) RETURNS DOUBLE PRECISION LANGUAGE sql IMMUTABLE AS
$$ SELECT pg_catalog.round(value::numeric, digits)::double precision $$;
