# Landmarks (churches, hotels, banks, filling stations...) from Overture Maps places for the service area.
# Usage: python tools/overture-landmarks.py overture.json   (pip install duckdb; update `rel` to the latest release
# listed at https://stac.overturemaps.org/catalog.json). Then pass overture.json to tools/build-places.mjs.
import duckdb, json, sys
con = duckdb.connect()
con.execute("INSTALL httpfs; LOAD httpfs; INSTALL spatial; LOAD spatial; SET s3_region='us-west-2';")
rel = '2026-11-18.0'
w, s, e, n = 7.45, 6.55, 8.75, 8.2
places = con.execute(f"""
  SELECT names.primary AS name, basic_category AS cat, confidence, taxonomy.primary AS tax, addresses[1].freeform AS addr, operating_status AS st, ST_Y(geometry) AS lat, ST_X(geometry) AS lng
  FROM read_parquet('s3://overturemaps-us-west-2/release/{rel}/theme=places/type=place/*', hive_partitioning=1)
  WHERE bbox.xmin BETWEEN {w} AND {e} AND bbox.ymin BETWEEN {s} AND {n}
""").fetchall()
json.dump([dict(zip(['name','cat','confidence','tax','addr','st','lat','lng'], r)) for r in places], open(sys.argv[1] if len(sys.argv) > 1 else 'overture.json', 'w'))
print('places', len(places))
