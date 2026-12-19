"""The Solar Atlas runs its own engine in the browser. Check it against pvlib
on the published weather files, and check how those files are built."""
import json
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pvlib
import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'backend' / 'scripts'))
import build_atlas  # noqa: E402

ATLAS = ROOT / 'public' / 'atlas'
BASE = {'type': 'farm', 'arrangement': 'fixed', 'tilt': 20, 'azimuth': 180, 'cooling': 5, 'loss': 14, 'albedo': 0.2}
CASES = [(site, {**BASE, **setup}) for site, setup in [
    ('bangkok', {}), ('bangkok', {'type': 'rooftop'}), ('bangkok', {'type': 'floating'}),
    ('berlin', {'tilt': 38}), ('berlin', {'tilt': 60, 'azimuth': 240, 'albedo': 0.5}),
    ('alice-springs', {'tilt': 25, 'azimuth': 0}), ('reykjavik', {'tilt': 45}), ('lhasa', {'tilt': 30}),
    ('bangkok', {'arrangement': 'ew', 'tilt': 10}), ('calama', {'arrangement': 'ew', 'tilt': 15, 'azimuth': 0}),
    ('bangkok', {'arrangement': 'single'}), ('phoenix', {'arrangement': 'single'}), ('cape-town', {'arrangement': 'single'}),
    ('bangkok', {'arrangement': 'dual'}), ('berlin', {'arrangement': 'dual'}), ('alice-springs', {'arrangement': 'dual'}),
]]


@pytest.fixture(scope='module')
def engine():
    node = shutil.which('node')
    if not node:
        pytest.skip('needs Node')
    run = subprocess.run([node, '--experimental-strip-types', str(ROOT / 'backend/tests/atlas_engine_cli.mts')],
                         input=json.dumps([{'site': s, 'setup': c} for s, c in CASES]),
                         capture_output=True, text=True, check=True)
    return json.loads(run.stdout)


def reference(site_id, c):
    """The same model built from pvlib's own functions."""
    info = next(s for s in json.loads((ATLAS / 'sites.json').read_text())['sites'] if s['id'] == site_id)
    ghi, dni, dhi, temp, wind = np.fromfile(ATLAS / 'sites' / f'{site_id}.bin', '<i2').reshape(5, 8760)
    when = (pd.date_range('2023-01-01', periods=8760, freq='h', tz='UTC')
            + pd.Timedelta(minutes=info['minute']) - pd.Timedelta(hours=info['tzHours']))
    sun = pvlib.solarposition.get_solarposition(when, info['lat'], info['lon'])
    zenith, azimuth = sun['zenith'], sun['azimuth']
    if c['arrangement'] == 'single':
        t = pvlib.tracking.singleaxis(zenith, azimuth, axis_azimuth=180, max_angle=60, gcr=0.4)
        faces = [(t['surface_tilt'].fillna(0), t['surface_azimuth'].fillna(180))]
    elif c['arrangement'] == 'dual':
        faces = [(zenith.where(zenith < 90, 0), azimuth)]
    elif c['arrangement'] == 'ew':
        faces = [(c['tilt'], (c['azimuth'] + d) % 360) for d in (90, 270)]
    else:
        faces = [(c['tilt'], c['azimuth'])]
    ghi, dni, dhi = (pd.Series(v.astype(float), index=when) for v in (ghi, dni, dhi))
    params = pvlib.temperature.TEMPERATURE_MODEL_PARAMETERS['sapm'][
        'close_mount_glass_glass' if c['type'] == 'rooftop' else 'open_rack_glass_glass']
    air = temp / 10 - (c['cooling'] if c['type'] == 'floating' else 0)
    power = 0
    for tilt, az in faces:
        poa = pvlib.irradiance.get_total_irradiance(
            tilt, az, zenith, azimuth, dni, ghi, dhi, dni_extra=pvlib.irradiance.get_extra_radiation(when),
            albedo=c['albedo'], model='haydavies').fillna(0)
        iam = pvlib.iam.physical(pvlib.irradiance.aoi(tilt, az, zenith, azimuth), n_ar=None).fillna(0)
        cell = pvlib.temperature.sapm_cell(poa['poa_global'], air, wind / 100, **params)
        useful = poa['poa_direct'] * iam + poa['poa_diffuse']
        power = power + (useful / 1000 * (1 - 0.004 * (cell - 25)) * (1 - c['loss'] / 100)).clip(lower=0) / len(faces)
    return power.to_numpy(), pvlib.solarposition.get_solarposition(
        pd.DatetimeIndex([pd.Timestamp('2023-01-01', tz='UTC') + pd.Timedelta(hours=h - info['tzHours']) for h in (12, 4000.5)]),
        info['lat'], info['lon'])


@pytest.mark.parametrize('i', range(len(CASES)), ids=[f"{s}-{c['type']}-{c['arrangement']}" for s, c in CASES])
def test_browser_engine_matches_pvlib(engine, i):
    ours, (power, sun) = engine[i], reference(*CASES[i])
    limit = 0.01 if CASES[i][1]['arrangement'] == 'single' else 0.005
    assert ours['total'] == pytest.approx(power.sum(), rel=limit)
    monthly = [np.add.reduceat(v, np.r_[0, np.cumsum([31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30])] * 24)
               for v in (np.array(ours['hourly']), power)]
    assert monthly[0] == pytest.approx(monthly[1], rel=0.02, abs=0.5)
    assert np.abs(np.array(ours['hourly']) - power).mean() < 0.002
    for mine, (_, ref) in zip(ours['sun'], sun.iterrows()):
        assert mine['altitude'] == pytest.approx(ref['elevation'], abs=0.03)
        assert (mine['azimuth'] - ref['azimuth'] + 180) % 360 - 180 == pytest.approx(0, abs=0.1)


def test_site_rows_are_in_local_time():
    hourly = [{'G(h)': h % 24, 'Gd(h)': h % 24, 'T2m': -1.25, 'WS10m': 2.5} for h in range(8760)]
    table, past = build_atlas.site_arrays(hourly, 28.6, 77.2, 5.5, 0.5)
    assert past == 0 and table[0][6] == 0 and table[0][7] == 1  # 01:30 UTC is 07:00 in Delhi
    table, past = build_atlas.site_arrays(hourly, -22.5, -68.9, -4, 0.5)
    assert past == 30 and table[0][0] == 4
    assert table.shape == (5, 8760) and table[3][0] in (-12, -13) and table[4][0] == 250


def test_clocks_ignore_summer_time():
    assert build_atlas.standard_offset('Europe/Berlin') == 1
    assert build_atlas.standard_offset('America/Santiago') == -4
    assert build_atlas.standard_offset('Asia/Kolkata') == 5.5


def test_published_places_are_complete():
    index = json.loads((ATLAS / 'sites.json').read_text())
    assert {s['id'] for s in index['sites']} == {s[0] for s in build_atlas.SITES}
    for s in index['sites']:
        table = np.fromfile(ATLAS / 'sites' / f"{s['id']}.bin", '<i2').reshape(5, 8760)
        assert table[:3].min() >= 0 and table[1].max() < 1250
        noon = np.average(np.arange(8760) % 24 + s['minute'] / 60, weights=table[0])
        assert noon == pytest.approx(12 + s['tzHours'] - s['lon'] / 15, abs=0.8)


def square(x0, y0, x1, y1):
    return [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]


def test_points_in_polygons_respect_holes_and_islands():
    shape = {'type': 'MultiPolygon', 'coordinates': [[square(0, 0, 10, 10), square(4, 4, 6, 6)], [square(20, 0, 22, 2)]]}
    lon, lat = np.array([1., 5, 21, 15]), np.array([1., 5, 1, 1])
    assert build_atlas.contains(shape, lon, lat).tolist() == [True, False, True, False]
    feature = {'geometry': {'type': 'Polygon', 'coordinates': [square(14, 0, 30, 9)]}}
    assert build_atlas.owners([{'geometry': shape}, feature], lon, lat).tolist() == [0, -1, 0, 1]


def test_grid_cells_are_centred_and_counted_from_the_south():
    row, col, lon, lat = build_atlas.grid(-180, -56, 180, 72, 1)
    assert len(row) == 128 * 360
    assert (lon[0], lat[0]) == (-179.5, -55.5) and (lon[-1], lat[-1]) == (179.5, 71.5)


def test_panels_face_the_equator(monkeypatch):
    asked = []

    def answer(endpoint, params, fresh):
        asked.append(params['aspect'])
        assert params['raddatabase'] == 'PVGIS-ERA5'
        return {'inputs': {'mounting_system': {'fixed': {'slope': {'value': 20}}}},
                'outputs': {'totals': {'fixed': {'E_y': 1500, 'l_tg': -8}}, 'monthly': {'fixed': [{'E_m': 125}] * 12}}}

    monkeypatch.setattr(build_atlas, 'fetch', answer)
    assert [build_atlas.panel_point(lat, 100)['heat'] for lat in (13, -13)] == [8, 8]
    assert asked == [0, 180]


def test_sea_cells_borrow_from_near_land_only():
    lat, lon = np.array([0., 0, 0, 60]), np.array([179.5, -179.5, 90, 90])
    filled, flags = build_atlas.borrow(['land', None, None, 'far'], lat, lon)
    assert filled == ['land', 'land', None, 'far']  # Across the date line, but not 90 degrees away.
    assert flags.tolist() == [0, 1, 0, 0]


def test_country_rates_follow_the_stated_formula():
    assert build_atlas.extra_rate(0.01, 0.02) == 1.3  # 70% of 1 plus 30% of 2
    rows = [('Country', 'Africa', "Moody's rating"), ('Rated', 'Asia', 'A', 0.01, 0.06, 0.02),
            ('Frontier Markets (no sovereign ratings)', None, None, None, None, None),
            ('Country', 'PRS Composite Risk Score', 'ERP'), ('Unrated', 60, 0.06, 0.02, 0.01, None), ('Gap', 60, None, 'NA', 'NA', None)]
    assert build_atlas.read_risk(rows) == {'Rated': 1.3, 'Unrated': 1.3}


@pytest.mark.parametrize('name, owners', [('world', 'countries'), ('thailand', 'provinces')])
def test_published_maps_are_complete(name, owners):
    data = json.loads((ATLAS / f'{name}.json').read_text())
    cells = data['cells']
    count = len(cells['owner'])
    columns = [cells[k] for k in ('row', 'col', 'borrowed', 'yield', 'tilt', 'heat')] + cells['months']
    assert len(cells['months']) == 12 and {len(c) for c in columns} == {count}
    assert len(set(zip(cells['row'], cells['col']))) == count
    assert max(cells['owner']) < len(data[owners])
    assert 400 < min(cells['yield']) and max(cells['yield']) < 2500
    assert np.abs(np.array(cells['months']).sum(0) - cells['yield']).max() <= 7  # Rounding only.
    assert np.mean(cells['borrowed']) < 0.05


def test_province_list():
    data = json.loads((ATLAS / 'thailand.json').read_text())
    provinces = {p['name']: p for p in data['provinces']}
    assert len(provinces) == 77 and len({p['thai'] for p in provinces.values()}) == 77
    assert provinces['Bangkok']['thai'] == 'กรุงเทพมหานคร' and provinces['Bueng Kan']['thai'] == 'บึงกาฬ'
    assert {p['region'] for p in provinces.values()} == {'Northern', 'Northeastern', 'Western', 'Central', 'Eastern', 'Southern'}
    assert json.loads((ATLAS / 'finance.json').read_text())['extra']['THA'] == pytest.approx(1.57, abs=1)


def test_compare_file_matches_the_engine():
    """Fails when the engine or weather changed and `compare` wasn't run again."""
    if not shutil.which('node'):
        pytest.skip('needs Node')
    made = subprocess.run(['node', '--experimental-strip-types', str(ROOT / 'backend/scripts/compare_atlas.mts')],
                          capture_output=True, text=True, check=True)
    assert json.loads(made.stdout) == json.loads((ATLAS / 'compare.json').read_text())
