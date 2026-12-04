#!/usr/bin/env python3
"""Extract only the nonpersonal us_cities reference block into private SQL batches.

Never executes SQL. Input is an existing PostgreSQL plain-text handoff export.
A ZIP uses the most-populated listed city's centroid, with deterministic city-id
and name ties. These are approximations, not ZIP boundaries or street addresses.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path
import re

EXPECTED = ['id', 'city', 'city_ascii', 'state_id', 'state_name', 'county_fips', 'county_name', 'lat', 'lng', 'population', 'density', 'source', 'military', 'incorporated', 'timezone', 'ranking', 'zips', 'city_id', 'search_keyword', 'created_at', 'updated_at']

def extract_centroids(lines):
    active = False
    completed = False
    result = {}
    cities = 0
    for line in lines:
        if not active:
            if line.startswith('COPY public.us_cities '):
                columns = line.split('(', 1)[1].split(')', 1)[0].split(', ')
                if columns != EXPECTED:
                    raise ValueError('Unexpected us_cities columns; inspect the reference schema before importing.')
                active = True
            continue
        if line.rstrip('\r\n') == r'\.':
            completed = True
            break
        parts = line.rstrip('\r\n').split('\t')
        if len(parts) != len(EXPECTED):
            raise ValueError('Malformed city reference row.')
        city, state = parts[1], parts[3]
        lat, lng = float(parts[7]), float(parts[8])
        population = 0 if parts[9] == r'\N' else int(parts[9])
        if not math.isfinite(lat) or not math.isfinite(lng) or not -90 <= lat <= 90 or not -180 <= lng <= 180:
            raise ValueError('Invalid reference coordinate.')
        if not re.fullmatch('[A-Z]{2}', state) or not city or len(city) > 255 or '\\' in city or any(ord(c) < 32 for c in city):
            raise ValueError('Invalid reference city label.')
        if population < 0 or not re.fullmatch('[0-9]+', parts[17]):
            raise ValueError('Invalid reference population or city identifier.')
        cities += 1
        if parts[16] == r'\N':
            continue
        rank = (-population, int(parts[17]), city)
        for postal in parts[16].split():
            if not re.fullmatch('[0-9]{5}', postal):
                raise ValueError('Invalid ZIP in reference catalog.')
            row = dict(postal_code=postal, latitude=lat, longitude=lng, source_city=city, source_state=state)
            if postal not in result or rank < result[postal][0]:
                result[postal] = (rank, row)
    if not active or not completed or not result:
        raise ValueError('Complete nonempty us_cities COPY block was not found.')
    return [result[key][1] for key in sorted(result)], cities

def sql_batch(rows):
    def quote(value):
        return "'" + value.replace("'", "''") + "'"
    values = ',\n'.join('('+','.join([quote(r['postal_code']),str(r['latitude']),str(r['longitude']),quote(r['source_city']),quote(r['source_state'])])+')' for r in rows)
    return ('begin;\nset local standard_conforming_strings=on;\n'
      'insert into render_directory_private.postal_centroids(postal_code,latitude,longitude,source_city,source_state) values\n' + values + '\n'
      'on conflict(postal_code) do update set latitude=excluded.latitude,longitude=excluded.longitude,source_city=excluded.source_city,source_state=excluded.source_state;\ncommit;\n')

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--batch-size', type=int, default=500)
    args = parser.parse_args()
    private_root = Path(__file__).resolve().parents[3] / 'docs' / 'private'
    if not args.output.resolve().is_relative_to(private_root.resolve()):
        parser.error('Output must be under this repository\'s ignored docs/private folder.')
    if not 1 <= args.batch_size <= 1000:
        parser.error('Batch size must be 1 through 1000.')
    if args.output.exists():
        parser.error('Output already exists; choose a new directory to preserve prior import evidence.')
    with args.source.open(encoding='utf-8') as source:
        rows, cities = extract_centroids(source)
    args.output.mkdir(parents=True, mode=0o700)
    files=[]
    for start in range(0, len(rows), args.batch_size):
        path=args.output / ('batch-%04d.sql' % (start//args.batch_size+1))
        path.write_text(sql_batch(rows[start:start+args.batch_size]),encoding='utf-8')
        path.chmod(0o600)
        files.append(path.name)
    manifest=dict(source='legacy public.us_cities',basis='most-populated listed city centroid per ZIP',cities=cities,postal_codes=len(rows),batches=files,
      reference_sha256=hashlib.sha256(json.dumps(rows,sort_keys=True).encode()).hexdigest())
    (args.output/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
    print(json.dumps({key:manifest[key] for key in ('cities','postal_codes','reference_sha256')}))
    print(f'Prepared {len(files)} private SQL batches. No database changes made.')

if __name__=='__main__':
    main()
