"""Build the fixed data behind the Solar Atlas page (public/atlas/).

    cd backend && .venv/bin/python scripts/build_atlas.py sites|compare|world|thailand|finance

`world` asks PVGIS for about 14,500 points and takes 25 to 45 minutes. The
others take a few minutes or less. Run `compare` after `sites`. Responses are cached in backend/.atlas-cache,
so an interrupted run carries on; add --fresh to download everything again.
"""
import argparse
import datetime
import hashlib
import io
import json
import subprocess
import time
import zoneinfo
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import openpyxl
import pandas as pd
import pvlib
import requests

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public' / 'atlas'
CACHE = ROOT / 'backend' / '.atlas-cache'
API = 'https://re.jrc.ec.europa.eu/api/v5_3'
# One weather source everywhere: mixing databases would draw false borders.
DATABASE = 'PVGIS-ERA5'
# The browser places the sun for this year, whatever year each month came from.
SUN_YEAR = 2023

# id, name, country, lat, lon, timezone, climate
SITES = [
    ('bangkok', 'Bangkok', 'Thailand', 13.75, 100.50, 'Asia/Bangkok', 'Tropical, monsoon'),
    ('singapore', 'Singapore', 'Singapore', 1.35, 103.82, 'Asia/Singapore', 'Equatorial, cloudy'),
    ('dubai', 'Dubai', 'UAE', 25.10, 55.30, 'Asia/Dubai', 'Hot desert'),
    ('calama', 'Calama, Atacama', 'Chile', -22.46, -68.93, 'America/Santiago', 'Cool high desert'),
    ('phoenix', 'Phoenix', 'USA', 33.45, -112.07, 'America/Phoenix', 'Hot desert'),
    ('alice-springs', 'Alice Springs', 'Australia', -23.70, 133.88, 'Australia/Darwin', 'Dry outback'),
    ('cape-town', 'Cape Town', 'South Africa', -33.90, 18.60, 'Africa/Johannesburg', 'Mediterranean'),
    ('nairobi', 'Nairobi', 'Kenya', -1.29, 36.82, 'Africa/Nairobi', 'Equatorial highland'),
    ('lhasa', 'Lhasa, Tibet', 'China', 29.65, 91.10, 'Asia/Shanghai', 'Cold high plateau'),
    ('new-delhi', 'New Delhi', 'India', 28.61, 77.21, 'Asia/Kolkata', 'Hot, hazy'),
    ('tokyo', 'Tokyo', 'Japan', 35.68, 139.70, 'Asia/Tokyo', 'Humid temperate'),
    ('ulaanbaatar', 'Ulaanbaatar', 'Mongolia', 47.92, 106.92, 'Asia/Ulaanbaatar', 'Very cold, clear'),
    ('berlin', 'Berlin', 'Germany', 52.52, 13.40, 'Europe/Berlin', 'Cloudy temperate'),
    ('reykjavik', 'Reykjavik', 'Iceland', 64.13, -21.90, 'Atlantic/Reykjavik', 'Subarctic'),
    ('chiang-mai', 'Chiang Mai', 'Thailand', 18.79, 98.98, 'Asia/Bangkok', 'Northern mountains'),
    ('ubon', 'Ubon Ratchathani', 'Thailand', 15.24, 104.85, 'Asia/Bangkok', 'Northeastern plateau'),
    ('rayong', 'Rayong', 'Thailand', 12.75, 101.25, 'Asia/Bangkok', 'Eastern seaboard'),
    ('kanchanaburi', 'Kanchanaburi', 'Thailand', 14.02, 99.53, 'Asia/Bangkok', 'Dry west'),
    ('surat-thani', 'Surat Thani', 'Thailand', 9.10, 99.30, 'Asia/Bangkok', 'Wet south'),
]


def fetch(endpoint, params, fresh=False):
    """GET JSON from PVGIS with a disk cache. Returns None over the sea."""
    key = hashlib.sha1(json.dumps([API, endpoint, params], sort_keys=True).encode()).hexdigest()
    path = CACHE / f'{key}.json'
    if path.exists() and not fresh:
        return json.loads(path.read_text())
    for attempt in range(6):
        try:
            r = requests.get(f'{API}/{endpoint}', params={**params, 'outputformat': 'json'}, timeout=120)
        except requests.RequestException:
            r = None
        if r is not None and (r.ok or (r.status_code == 400 and 'over the sea' in r.text)):
            body = r.json() if r.ok else None
            if body:
                body.pop('meta', None)  # Field descriptions, most of the size.
            CACHE.mkdir(exist_ok=True)
            path.write_text(json.dumps(body))
            return body
        if r is not None and 400 <= r.status_code < 500 and r.status_code != 429:
            raise RuntimeError(f'{endpoint} {params}: {r.status_code} {r.text[:200]}')
        time.sleep(2 ** attempt)
    raise RuntimeError(f'{endpoint} {params}: no answer after several tries')


def standard_offset(tz):
    """Hours ahead of UTC outside summer time, so every day keeps one clock."""
    zone = zoneinfo.ZoneInfo(tz)
    months = (datetime.datetime(SUN_YEAR, m, 15, tzinfo=zone) for m in (1, 7))
    return min((t.utcoffset() - (t.dst() or datetime.timedelta())).total_seconds() / 3600 for t in months)


def site_arrays(hourly, lat, lon, tz_hours, sample_hours):
    """Weather ordered by local standard time, as integers.

    hourly: PVGIS rows in UTC calendar order. sample_hours: how long after the
    stamped hour the sunlight values apply. Returns (5 x 8760 array, minutes past
    each local hour at which the values apply).
    """
    ghi, dhi, temp, wind = (np.array([float(h[k]) for h in hourly]) for k in ('G(h)', 'Gd(h)', 'T2m', 'WS10m'))
    minutes = round((tz_hours + sample_hours) * 60)
    shift, past = divmod(minutes, 60)
    # PVGIS derives ERA5 direct light from the on-the-hour sun, which gives
    # impossible sunrise peaks. Rebuild it, as services/pvgis.py does.
    when = pd.date_range(f'{SUN_YEAR}-01-01', periods=8760, freq='h', tz='UTC') + pd.Timedelta(hours=sample_hours)
    zenith = pvlib.solarposition.get_solarposition(when, lat, lon)['zenith'].to_numpy()
    dni = np.nan_to_num(pvlib.irradiance.dni(pd.Series(ghi), pd.Series(dhi), pd.Series(zenith)).to_numpy())
    table = np.vstack([ghi, dni, dhi, temp * 10, wind * 100])
    return np.rint(np.roll(table, shift, axis=1)).astype('<i2'), past


def build_sites(fresh):
    (OUT / 'sites').mkdir(parents=True, exist_ok=True)
    index = []
    for sid, name, country, lat, lon, tz, climate in SITES:
        body = fetch('tmy', {'lat': lat, 'lon': lon, 'raddatabase': DATABASE}, fresh)
        hourly, loc, meteo = body['outputs']['tmy_hourly'], body['inputs']['location'], body['inputs']['meteo_data']
        assert len(hourly) == 8760 and meteo['radiation_db'] == DATABASE, name
        tz_hours = standard_offset(tz)
        table, past = site_arrays(hourly, lat, lon, tz_hours, loc['irradiance_time_offset'])
        (OUT / 'sites' / f'{sid}.bin').write_bytes(table.tobytes())
        index.append({
            'id': sid, 'name': name, 'country': country, 'lat': lat, 'lon': lon, 'climate': climate,
            'elevation': loc['elevation'], 'tzHours': tz_hours, 'minute': past,
            'ghi': round(float(table[0].sum()) / 1000), 'temp': round(float(table[3].mean()) / 10, 1),
        })
        print(f"{name:18} GHI {index[-1]['ghi']} kWh/m2  {index[-1]['temp']} C  max DNI {table[1].max()}", flush=True)
    (OUT / 'sites.json').write_text(json.dumps({
        'built': datetime.date.today().isoformat(),
        'source': f"PVGIS 5.3, {DATABASE}, typical year from {meteo['year_min']}-{meteo['year_max']}",
        'sites': index,
    }, indent=1))


def build_compare(_fresh):
    """Every place, type and arrangement, from the page's own engine."""
    made = subprocess.run(['node', '--experimental-strip-types', str(ROOT / 'backend/scripts/compare_atlas.mts')],
                          capture_output=True, text=True, check=True)
    write('compare.json', json.loads(made.stdout))


# --- Maps ---------------------------------------------------------------

NATURAL_EARTH = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson'
# How far a coastal cell may borrow a value from, in degrees.
BORROW = 1.5
# PVGIS allows 30 requests a second. This stays near 11.
WORKERS = 16


def download(url, fresh=False):
    """Bytes of a file, cached on disk."""
    path = CACHE / hashlib.sha1(url.encode()).hexdigest()
    if not path.exists() or fresh:
        r = requests.get(url, timeout=300)
        r.raise_for_status()
        CACHE.mkdir(exist_ok=True)
        path.write_bytes(r.content)
    return path.read_bytes()


def shapes(name, fresh=False):
    return json.loads(download(f'{NATURAL_EARTH}/{name}.geojson', fresh))['features']


def contains(geometry, lon, lat):
    """Which points lie inside a GeoJSON polygon (holes excluded)."""
    polygons = [geometry['coordinates']] if geometry['type'] == 'Polygon' else geometry['coordinates']
    result = np.zeros(lon.shape, bool)
    for polygon in polygons:
        for ring in polygon:
            ring = np.array(ring)[:, :2]
            (x0, y0), (x1, y1) = ring.min(0), ring.max(0)
            near = (lon >= x0) & (lon <= x1) & (lat >= y0) & (lat <= y1)
            if not near.any():
                continue
            px, py = lon[near], lat[near]
            odd = np.zeros(px.shape, bool)
            for (ax, ay), (bx, by) in zip(ring[:-1], ring[1:]):
                if ay != by:
                    odd ^= ((ay > py) != (by > py)) & (px < (bx - ax) * (py - ay) / (by - ay) + ax)
            result[near] ^= odd
    return result


def grid(west, south, east, north, step):
    """Cell centres as (row, col, lon, lat), rows counted from the south."""
    row, col = np.mgrid[0:round((north - south) / step), 0:round((east - west) / step)]
    row, col = row.ravel(), col.ravel()
    return row, col, west + (col + 0.5) * step, south + (row + 0.5) * step


def owners(features, lon, lat):
    """Index of the first feature holding each point, or -1."""
    owner = np.full(lon.shape, -1)
    for i, feature in enumerate(features):
        owner[(owner < 0) & contains(feature['geometry'], lon, lat)] = i
    return owner


def panel_point(lat, lon, fresh=False):
    """Yearly and monthly kWh per kWp for fixed panels at the best tilt facing
    the equator, or None where PVGIS has no data."""
    body = fetch('PVcalc', {
        'lat': round(float(lat), 4), 'lon': round(float(lon), 4), 'raddatabase': DATABASE, 'peakpower': 1, 'loss': 14,
        'optimalinclination': 1, 'aspect': 0 if lat >= 0 else 180,
        # Hill shadows belong to one exact spot, not to the cell it stands for.
        'usehorizon': 0,
    }, fresh)
    if body is None:
        return None
    total = body['outputs']['totals']['fixed']
    return {
        'yield': total['E_y'],
        'months': [m['E_m'] for m in body['outputs']['monthly']['fixed']],
        'tilt': body['inputs']['mounting_system']['fixed']['slope']['value'],
        # PVGIS reports losses as negative numbers.
        'heat': -total['l_tg'],
    }


def panel_points(lat, lon, fresh):
    done = 0
    start = time.time()

    def one(point):
        nonlocal done
        value = panel_point(*point, fresh)
        done += 1
        if done % 500 == 0:
            print(f'{done}/{len(lat)} points, {time.time() - start:.0f} s', flush=True)
        return value

    with ThreadPoolExecutor(WORKERS) as pool:
        return list(pool.map(one, zip(lat, lon)))


def borrow(points, lat, lon):
    """Fill cells PVGIS counts as sea from the nearest cell with data. Returns
    (points, flags); a point stays None when nothing is close enough."""
    known = np.array([p is not None for p in points])
    filled, flags = list(points), np.zeros(len(points), int)
    for i in np.flatnonzero(~known):
        east = (np.abs(lon[known] - lon[i]) + 180) % 360 - 180
        away = np.hypot(lat[known] - lat[i], east * np.cos(np.radians(lat[i])))
        if away.min() <= BORROW:
            filled[i] = points[np.flatnonzero(known)[away.argmin()]]
            flags[i] = 1
    return filled, flags


def columns(points):
    return {
        'yield': [round(p['yield']) for p in points],
        'months': [[round(p['months'][m]) for p in points] for m in range(12)],
        'tilt': [round(p['tilt']) for p in points],
        'heat': [round(p['heat'], 1) for p in points],
    }


def cells(owner, row, col, lon, lat, fresh):
    """Values for every cell that has an owner, as arrays of equal length."""
    land = owner >= 0
    owner, row, col, lon, lat = (v[land] for v in (owner, row, col, lon, lat))
    points, flags = borrow(panel_points(lat, lon, fresh), lat, lon)
    keep = np.array([p is not None for p in points])
    print(f'{keep.sum()} cells, {flags.sum()} borrowed from a neighbour, {(~keep).sum()} without data')
    owner, row, col, flags = (v[keep] for v in (owner, row, col, flags))
    points = [p for p in points if p is not None]
    return owner, points, {'row': row.tolist(), 'col': col.tolist(), 'borrowed': flags.tolist(), **columns(points)}


def about(**extra):
    return {'built': datetime.date.today().isoformat(), 'source': f'PVGIS 5.3, {DATABASE}, average of 2005-2023', **extra}


def write(name, data):
    text = json.dumps(data, separators=(',', ':'), ensure_ascii=False)
    (OUT / name).write_text(text)
    print(f'{name}: {len(text) / 1000:.0f} kB')


def build_world(fresh):
    countries = [f for f in shapes('ne_50m_admin_0_countries') if f['properties']['NAME'] != 'Antarctica']
    frame = dict(west=-180, south=-56, east=180, north=72, step=1)
    row, col, lon, lat = grid(**frame)
    owner, _, table = cells(owners(countries, lon, lat), row, col, lon, lat, fresh)
    used = sorted(set(owner.tolist()))
    write('world.json', about(
        west=-180, south=-56, step=1,
        countries=[{'iso': countries[i]['properties']['ADM0_A3'], 'name': countries[i]['properties']['NAME_LONG']} for i in used],
        cells={'owner': [used.index(i) for i in owner], **table},
    ))


# Natural Earth's local names are wrong for Bangkok, Bueng Kan and Chaiyaphum.
THAI = {
    'Amnat Charoen': 'อำนาจเจริญ', 'Ang Thong': 'อ่างทอง', 'Bangkok Metropolis': 'กรุงเทพมหานคร', 'Bueng Kan': 'บึงกาฬ',
    'Buri Ram': 'บุรีรัมย์', 'Chachoengsao': 'ฉะเชิงเทรา', 'Chai Nat': 'ชัยนาท', 'Chaiyaphum': 'ชัยภูมิ',
    'Chanthaburi': 'จันทบุรี', 'Chiang Mai': 'เชียงใหม่', 'Chiang Rai': 'เชียงราย', 'Chon Buri': 'ชลบุรี',
    'Chumphon': 'ชุมพร', 'Kalasin': 'กาฬสินธุ์', 'Kamphaeng Phet': 'กำแพงเพชร', 'Kanchanaburi': 'กาญจนบุรี',
    'Khon Kaen': 'ขอนแก่น', 'Krabi': 'กระบี่', 'Lampang': 'ลำปาง', 'Lamphun': 'ลำพูน', 'Loei': 'เลย',
    'Lop Buri': 'ลพบุรี', 'Mae Hong Son': 'แม่ฮ่องสอน', 'Maha Sarakham': 'มหาสารคาม', 'Mukdahan': 'มุกดาหาร',
    'Nakhon Nayok': 'นครนายก', 'Nakhon Pathom': 'นครปฐม', 'Nakhon Phanom': 'นครพนม', 'Nakhon Ratchasima': 'นครราชสีมา',
    'Nakhon Sawan': 'นครสวรรค์', 'Nakhon Si Thammarat': 'นครศรีธรรมราช', 'Nan': 'น่าน', 'Narathiwat': 'นราธิวาส',
    'Nong Bua Lam Phu': 'หนองบัวลำภู', 'Nong Khai': 'หนองคาย', 'Nonthaburi': 'นนทบุรี', 'Pathum Thani': 'ปทุมธานี',
    'Pattani': 'ปัตตานี', 'Phangnga': 'พังงา', 'Phatthalung': 'พัทลุง', 'Phayao': 'พะเยา', 'Phetchabun': 'เพชรบูรณ์',
    'Phetchaburi': 'เพชรบุรี', 'Phichit': 'พิจิตร', 'Phitsanulok': 'พิษณุโลก', 'Phra Nakhon Si Ayutthaya': 'พระนครศรีอยุธยา',
    'Phrae': 'แพร่', 'Phuket': 'ภูเก็ต', 'Prachin Buri': 'ปราจีนบุรี', 'Prachuap Khiri Khan': 'ประจวบคีรีขันธ์',
    'Ranong': 'ระนอง', 'Ratchaburi': 'ราชบุรี', 'Rayong': 'ระยอง', 'Roi Et': 'ร้อยเอ็ด', 'Sa Kaeo': 'สระแก้ว',
    'Sakon Nakhon': 'สกลนคร', 'Samut Prakan': 'สมุทรปราการ', 'Samut Sakhon': 'สมุทรสาคร', 'Samut Songkhram': 'สมุทรสงคราม',
    'Saraburi': 'สระบุรี', 'Satun': 'สตูล', 'Si Sa Ket': 'ศรีสะเกษ', 'Sing Buri': 'สิงห์บุรี', 'Songkhla': 'สงขลา',
    'Sukhothai': 'สุโขทัย', 'Suphan Buri': 'สุพรรณบุรี', 'Surat Thani': 'สุราษฎร์ธานี', 'Surin': 'สุรินทร์', 'Tak': 'ตาก',
    'Trang': 'ตรัง', 'Trat': 'ตราด', 'Ubon Ratchathani': 'อุบลราชธานี', 'Udon Thani': 'อุดรธานี', 'Uthai Thani': 'อุทัยธานี',
    'Uttaradit': 'อุตรดิตถ์', 'Yala': 'ยะลา', 'Yasothon': 'ยโสธร',
}


def build_thailand(fresh):
    provinces = [f for f in shapes('ne_10m_admin_1_states_provinces') if f['properties']['admin'] == 'Thailand']
    provinces.sort(key=lambda f: f['properties']['name'])
    assert len(provinces) == 77, len(provinces)
    row, col, lon, lat = grid(97.25, 5.5, 106, 20.75, 0.25)
    owner, points, table = cells(owners(provinces, lon, lat), row, col, lon, lat, fresh)
    summary = []
    for i, f in enumerate(provinces):
        inside = [p for o, p in zip(owner, points) if o == i]
        info = f['properties']
        if not inside:  # Too small to hold a cell centre.
            inside = [panel_point(info['latitude'], info['longitude'], fresh)]
            assert inside[0], info['name']
        summary.append({
            'name': info['name'].removesuffix(' Metropolis'), 'thai': THAI[info['name']], 'region': info['region'], 'cells': int((owner == i).sum()),
            'yield': round(np.mean([p['yield'] for p in inside])),
            'months': [round(v) for v in np.mean([p['months'] for p in inside], axis=0)],
            'tilt': round(np.mean([p['tilt'] for p in inside])),
            'heat': round(np.mean([p['heat'] for p in inside]), 1),
        })
    write('thailand.json', about(west=97.25, south=5.5, step=0.25, provinces=summary, cells={'owner': owner.tolist(), **table}))
    outline(provinces)


def outline(provinces):
    """Province borders as TopoJSON, simplified so neighbours still meet."""
    simple = {'type': 'FeatureCollection', 'features': [
        {'type': 'Feature', 'id': i, 'properties': {}, 'geometry': f['geometry']} for i, f in enumerate(provinces)]}
    path = OUT / 'thailand-map.json'
    command = 'geo2topo provinces=- | toposimplify -s 1e-8 -f | topoquantize 1e4'
    made = subprocess.run(
        ['npx', '--yes', '-p', 'topojson-server@3', '-p', 'topojson-simplify@3', '-p', 'topojson-client@3', 'sh', '-c', command],
        input=json.dumps(simple), capture_output=True, text=True, check=True, cwd=ROOT)
    path.write_text(made.stdout)
    print(f'{path.name}: {len(made.stdout) / 1000:.0f} kB')


# --- Country financing ---------------------------------------------------

RISK = 'https://pages.stern.nyu.edu/~adamodar/pc/datasets/ctryprem.xlsx'
# IRENA's 2023 benchmark uses 60 to 80% debt, depending on the market.
DEBT = 0.7
# Workbook name -> Natural Earth code, where the names differ.
ALIASES = {
    'Andorra (Principality of)': 'AND', 'Brunei': 'BRN', 'Cape Verde': 'CPV', 'Congo (Democratic Republic of)': 'COD',
    'Congo (Republic of)': 'COG', 'Curacao': 'CUW', 'Gambia': 'GMB', 'Guernsey (States of)': 'GGY', 'Jersey (States of)': 'JEY',
    'Korea': 'KOR', 'Korea, D.P.R.': 'PRK', 'Laos': 'LAO', 'Macedonia': 'MKD', 'Russia': 'RUS', 'St. Maarten': 'SXM',
    'St. Vincent & the Grenadines': 'VCT', 'Swaziland': 'SWZ', 'Yemen, Republic': 'YEM',
}


def extra_rate(default_spread, country_premium):
    """Percentage points a country adds to the discount rate: IRENA's benchmark
    method without its tax and market maturity steps."""
    return round((DEBT * default_spread + (1 - DEBT) * country_premium) * 100, 2)


def read_risk(rows):
    """{country: extra rate} from the workbook's 'ERPs by country' sheet."""
    rates, frontier = {}, False
    for name, *rest in rows:
        if name == 'Country':
            # The lower table, for countries without a credit rating, lists its
            # columns in another order.
            frontier = rest[0] != 'Africa'
            continue
        premium, spread = (rest[2], rest[3]) if frontier else (rest[4], rest[2])
        if name and isinstance(premium, (int, float)) and isinstance(spread, (int, float)):
            rates[str(name).strip()] = extra_rate(spread, premium)
    return rates


def build_finance(fresh):
    book = openpyxl.load_workbook(io.BytesIO(download(RISK, fresh)), read_only=True, data_only=True)
    rows = list(book['ERPs by country'].iter_rows(values_only=True))
    codes = {f['properties']['NAME_LONG']: f['properties']['ADM0_A3'] for f in shapes('ne_50m_admin_0_countries')} | ALIASES
    rates = read_risk(rows)
    print('Not on the map:', sorted(n for n in rates if n not in codes))
    extra = {codes[n]: r for n, r in sorted(rates.items()) if n in codes}
    print('On the map without a rate:', sorted(n for n, c in codes.items() if c not in extra))
    write('finance.json', {'updated': rows[1][1].date().isoformat(), 'extra': extra})


if __name__ == '__main__':
    builders = {'sites': build_sites, 'compare': build_compare, 'world': build_world, 'thailand': build_thailand, 'finance': build_finance}
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('what', choices=list(builders))
    parser.add_argument('--fresh', action='store_true', help='ignore cached downloads')
    args = parser.parse_args()
    builders[args.what](args.fresh)
