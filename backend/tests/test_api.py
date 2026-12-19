import json

import numpy as np
import pandas as pd
import pvlib
import pytest

from app import create_app
from app.services.pvgis import fetch_tmy
from app.services.pvlib_calc import hourly_year
from app.services.row_shading import shaded_fraction


@pytest.fixture
def client():
    app = create_app('development')
    app.config['TESTING'] = True
    return app.test_client()


@pytest.fixture
def fake_pvgis(monkeypatch):
    """Constant 1 kW output for 2022, so totals can be checked by hand."""
    calls = []

    def fake(*args, **kwargs):
        calls.append((args, kwargs))
        idx = pd.date_range('2022-01-01', '2022-12-31 23:00', freq='h', tz='UTC')
        return pd.DataFrame({'P': 1000.0, 'poa_global': 200.0}, index=idx), {}

    monkeypatch.setattr('app.api.simulation.fetch_hourly', fake)
    return calls


def test_health(client):
    res = client.get('/')
    assert res.status_code == 200
    assert res.get_json()['status'] == 'ok'


def test_calculate_totals(client, fake_pvgis):
    body = client.get('/calculate?lat=15&lon=100').get_json()
    assert body['outputs']['totals']['fixed']['E_y'] == 8760.0
    assert len(body['outputs']['monthly']['fixed']) == 12
    assert body['p50'] == body['p90'] == 8760.0


def test_calculate_converts_azimuth_to_compass(client, fake_pvgis):
    client.get('/calculate?lat=15&lon=100&azimuth=-90&tilt=20')
    args, _ = fake_pvgis[0]
    assert args[2:5] == (20.0, 90.0, 0)  # tilt, compass azimuth (east), tracking


def test_rooftop_penalty_and_floating_gain(client, fake_pvgis):
    roof = client.get('/calculate?lat=15&lon=100&rooftop=1&rooftop_dt=3').get_json()
    fpv = client.get('/calculate?lat=15&lon=100&fpv=1&fpv_dt=5').get_json()
    assert roof['fpv_factor'] == pytest.approx(0.988)
    assert fpv['fpv_factor'] == pytest.approx(1.02)


def test_calculate_requires_location(client):
    assert client.get('/calculate').status_code == 400


def test_equipment_search_and_specs(client):
    names = client.get('/equipment/search?type=module&stc_min=400&stc_max=450').get_json()['results']
    assert names
    specs = client.get('/equipment/specs', query_string={'type': 'module', 'name': names[0]}).get_json()
    assert 400 <= specs['Pmax_W'] <= 450


def test_module_specs_include_single_diode_values(client):
    name = 'Canadian_Solar_Inc__CS1U_395MS'
    specs = client.get('/equipment/specs', query_string={'type': 'module', 'name': name}).get_json()
    sdm = specs['sdm']
    args = pvlib.pvsystem.calcparams_cec(
        1000, 25, specs['alpha_sc'], sdm['a_ref'], sdm['I_L_ref'], sdm['I_o_ref'],
        sdm['R_sh_ref'], sdm['R_s'], sdm['Adjust'],
    )
    assert float(pvlib.pvsystem.singlediode(*args)['p_mp']) == pytest.approx(specs['Pmax_W'], rel=0.005)


@pytest.mark.parametrize('kw_min, kw_max, mppt_high', [
    (3, 10, 800), (15, 60, 800), (60, 250, 800), (100, 500, 800), (250, 5000, 1200),
])
def test_advisor_filters_find_inverters(client, kw_min, kw_max, mppt_high):
    names = client.get('/equipment/search', query_string={
        'type': 'inverter', 'paco_min': kw_min * 1000, 'paco_max': kw_max * 1000, 'mppt_high_min': mppt_high,
    }).get_json()['results']
    assert len(names) >= 20
    for name in names:
        s = client.get('/equipment/specs', query_string={'type': 'inverter', 'name': name}).get_json()
        assert kw_min * 1000 <= s['Paco_W'] <= kw_max * 1000
        assert s['Mppt_high_V'] >= mppt_high
        assert s['Idcmax_A'] is None  # the library only has a rated current
        assert s['Idc_rated_A'] > 0


CS1U_410 = {'Pmax_W': 410.7, 'Vmp_V': 44.5, 'Voc_V': 53.6, 'Isc_A': 9.7, 'beta_oc': -0.1476}


def _ask(client, kind, kwp, size_min, size_max, *, dcac=1.2, volts=1000, **extra):
    return client.post('/equipment/recommend', json={
        'type': kind, 'target_kwp': kwp, 'target_dcac': dcac, 't_min': -10, 'system_voltage': volts,
        'mppt_high_min': 0.8 * volts, 'size_min': size_min, 'size_max': size_max, **extra,
    })


@pytest.mark.parametrize('kwp, kw_min, kw_max, volts', [
    (5, 3, 10, 1000), (50, 15, 60, 1000), (200, 60, 250, 1000), (5000, 100, 500, 1000), (20000, 250, 5000, 1500),
])
def test_recommended_inverters_stay_within_limits(client, kwp, kw_min, kw_max, volts):
    body = _ask(client, 'inverter', kwp, kw_min * 1000, kw_max * 1000, volts=volts, module=CS1U_410).get_json()
    assert len(body['results']) >= 3
    assert body['results'][0]['hot_ok']
    for r in body['results']:
        inv = client.get('/equipment/specs', query_string={'type': 'inverter', 'name': r['name']}).get_json()
        # Recompute from the specs the page will load.
        dc = r['mps'] * r['strings_per_inv'] * r['n_inverters'] * 410.7 / 1000
        assert dc == pytest.approx(kwp, rel=0.051)
        assert 1.095 <= dc * 1000 / (r['n_inverters'] * inv['Paco_W']) <= 1.305
        assert r['mps'] * (53.6 + 0.1476 * 35) <= min(inv['Vdcmax_V'], volts) + 1
        assert inv['Mppt_low_V'] - 1 <= r['mps'] * 44.5 <= inv['Mppt_high_V'] + 1
        hot = r['mps'] * (44.5 - 0.1476 * 45)
        assert r['hot_ok'] == (hot >= inv['Mppt_low_V']) or abs(hot - inv['Mppt_low_V']) < 1


def test_recommended_modules_respect_a_custom_inverter(client):
    inverter = {'Paco_W': 60000, 'Vdcmax_V': 1000, 'Mppt_low_V': 0, 'Mppt_high_V': 0, 'Idcmax_A': 120}
    body = _ask(client, 'module', 200, 400, 550, inverter=inverter).get_json()
    assert body['results']
    for r in body['results']:
        mod = client.get('/equipment/specs', query_string={'type': 'module', 'name': r['name']}).get_json()
        assert r['strings_per_inv'] * mod['Isc_A'] <= 120.2
        assert r['mps'] * (mod['Voc_V'] - 35 * mod['beta_oc']) <= 1001
        assert 1.1 <= r['dc_ac'] <= 1.3
    # A limit too small for even one string leaves nothing to suggest.
    none = _ask(client, 'module', 200, 400, 550, inverter={**inverter, 'Idcmax_A': 1}).get_json()
    assert none['results'] == []


def test_recommend_rejects_bad_input(client):
    assert client.post('/equipment/recommend', json={'type': 'inverter'}).status_code == 400
    assert client.post('/equipment/recommend', data='x').status_code == 400
    assert _ask(client, 'inverter', 0, 1, 2, module=CS1U_410).status_code == 400


def test_unknown_equipment_is_404(client):
    assert client.get('/equipment/specs?type=module&name=nope').status_code == 404


def test_inverter_fit(client):
    res = client.post('/equipment/fit', json={'type': 'inverter', 'pac': 5000, 'eta_nom': 97})
    assert res.get_json()['params']['pdc0'] == pytest.approx(5154.64)


def test_excel_export(client):
    res = client.post('/export/excel', json={
        'mode': 'simple', 'site': {'lat': 15, 'lon': 100},
        'geometry': {'tracking': 'fixed', 'tilt': 20, 'azimuth': 0},
        'simple_params': {'peakpower': 5},
        'simulation': {'capacity_kwp': 5, 'annual_kwh': 7000, 'monthly_kwh': [580] * 12, 'irr_y': 1900},
        'financials': {},
    })
    assert res.status_code == 200
    assert res.data[:2] == b'PK'


def test_no_shared_storage_routes(client):
    assert client.get('/api/profiles/simple').status_code == 404
    assert client.put('/presets/inverters', json={'presets': []}).status_code == 405


ROWS = '&row_width=1.038&row_blocks=3'


@pytest.fixture
def sunny_pvgis(monkeypatch):
    """Output only while the sun is up, split into direct and diffuse light."""
    calls = []

    def fake(lat, lon, *args, **kwargs):
        calls.append(kwargs)
        idx = pd.date_range('2022-01-01 00:30', '2022-12-31 23:30', freq='h', tz='UTC')
        up = pvlib.solarposition.get_solarposition(idx, lat, lon)['elevation'] > 0
        data = pd.DataFrame({'P': up * 1000.0}, index=idx)
        if kwargs.get('components'):
            data['poa_direct'], data['poa_sky_diffuse'], data['poa_ground_diffuse'] = up * 600.0, up * 190.0, up * 10.0
        else:
            data['poa_global'] = up * 800.0
        return data, {}

    monkeypatch.setattr('app.api.simulation.fetch_hourly', fake)
    return calls


@pytest.mark.parametrize('tracking', [0, 1])
def test_calculate_row_shading(client, sunny_pvgis, tracking):
    url = f'/calculate?lat=13.6&lon=100&tilt=17&tracking={tracking}'
    plain = client.get(url).get_json()
    tight = client.get(f'{url}{ROWS}&row_pitch=1.1').get_json()
    wide = client.get(f'{url}{ROWS}&row_pitch=60').get_json()
    e = [r['outputs']['totals']['fixed']['E_y'] for r in (plain, tight, wide)]
    assert 'row_shading_loss_pct' not in plain
    assert 'components' not in sunny_pvgis[0]
    assert tight['row_shading_loss_pct'] > 5
    assert e[1] == pytest.approx(e[0] * (1 - tight['row_shading_loss_pct'] / 100), rel=1e-3)
    assert e[2] == pytest.approx(e[0], rel=2e-3)
    assert tight['outputs']['totals']['fixed']['H(i)_y'] == plain['outputs']['totals']['fixed']['H(i)_y']
    assert tight['p50'] == e[1]


def test_calculate_ignores_rows_for_dual_axis(client, sunny_pvgis):
    body = client.get(f'/calculate?lat=13.6&lon=100&tracking=2{ROWS}&row_pitch=1.1').get_json()
    assert 'row_shading_loss_pct' not in body


def test_shaded_fraction_matches_pvlib():
    zen, az = (a.ravel() for a in np.meshgrid(np.arange(5, 89, 4.0), np.arange(0, 360, 15.0)))
    for facing, tilt in [(180, 17), (90, 30), (220, 25)]:
        ours = shaded_fraction(zen, az, facing, tilt, 1.038, 1.3)
        ref = pvlib.shading.shaded_fraction1d(zen, az, axis_azimuth=facing - 90, shaded_row_rotation=tilt,
                                              collector_width=1.038, pitch=1.3)
        lit = pvlib.irradiance.aoi_projection(tilt, facing, zen, az) > 1e-6
        # pvlib also counts shade from the row behind, which needs near-vertical panels.
        assert ours[lit] == pytest.approx(np.nan_to_num(ref)[lit], abs=1e-6)


def make_tmy(lat, lon):
    """Clear year the way PVGIS-ERA5 sends it: stamped on the hour, sunlight
    valid at half past, direct normal derived from the on-the-hour sun."""
    idx = pd.date_range('1990-01-01', periods=8760, freq='h', tz='UTC')
    true = idx + pd.Timedelta(minutes=30)
    ghi = pvlib.location.Location(lat, lon).get_clearsky(true, model='haurwitz')['ghi']
    zenith = pvlib.solarposition.get_solarposition(true, lat, lon)['zenith']
    erbs = pvlib.irradiance.erbs(ghi, zenith, true)
    early = pvlib.solarposition.get_solarposition(idx, lat, lon)['zenith']
    bad_dni = ((ghi - erbs['dhi']).to_numpy() / np.cos(np.radians(early)).clip(0.05)).to_numpy()
    weather = pd.DataFrame({'ghi': ghi.to_numpy(), 'dhi': erbs['dhi'].to_numpy(), 'dni': bad_dni,
                            'temp_air': 28.0, 'wind_speed': 2.0}, index=idx)
    return weather, erbs['dni'].to_numpy()


@pytest.fixture
def clear_tmy(monkeypatch):
    meta = {'inputs': {'location': {'irradiance_time_offset': 0.5}}}
    monkeypatch.setattr('pvlib.iotools.get_pvgis_tmy', lambda lat, lon, **k: (make_tmy(lat, lon)[0], meta))


def test_tmy_uses_the_true_sunlight_time(clear_tmy):
    weather = fetch_tmy(13.6, 100)
    raw, true_dni = make_tmy(13.6, 100)
    assert weather.index[0] == pd.Timestamp('1990-01-01 00:30', tz='UTC')
    assert weather['ghi'].to_numpy() == pytest.approx(raw['ghi'].to_numpy())
    high = weather['ghi'].to_numpy() > 150
    assert weather['dni'].to_numpy()[high] == pytest.approx(true_dni[high], rel=1e-3)
    assert weather['dni'].max() < 1100 < raw['dni'].max()


@pytest.mark.parametrize('lat, lon', [(13.6, 100), (39.7, -105)])
def test_simulate_returns_calendar_months(client, clear_tmy, lat, lon):
    body = client.get('/simulate', query_string={**equipment(client), 'lat': lat, 'lon': lon}).get_json()
    assert len(body['monthly']) == 12
    assert body['monthly'][0] > 0
    assert sum(body['monthly']) == pytest.approx(body['annual_kwh'], abs=1)


def equipment(client):
    find = '/equipment/search?type='
    mod = client.get(f'{find}module&stc_min=400&stc_max=450').get_json()['results'][0]
    inv = client.get(f'{find}inverter&paco_min=4500&paco_max=6000').get_json()['results'][0]
    return {'module': mod, 'inverter': inv, 'modules_per_string': 8}


@pytest.mark.parametrize('tracking', [0, 1])
def test_simulate_row_shading(client, clear_tmy, tracking):
    q = {**equipment(client), 'lat': 13.6, 'lon': 100, 'tilt': 17, 'tracking': tracking,
         'row_width': 1.038, 'row_blocks': 3}

    def run(**kw):
        return client.get('/simulate', query_string={**q, **kw}).get_json()

    plain, tight, wide = run(), run(row_pitch=1.1), run(row_pitch=60)
    assert 'row_shading_loss_pct' not in plain
    assert tight['row_shading_loss_pct'] > 5
    assert wide['row_shading_loss_pct'] < 0.2
    assert tight['annual_kwh'] < 0.96 * wide['annual_kwh']
    if tracking == 0:
        assert wide['annual_kwh'] == pytest.approx(plain['annual_kwh'], rel=2e-3)
    else:  # the fixed 0.4 ratio is still used without a layout
        assert run(row_pitch=1.038 / 0.4)['annual_kwh'] == pytest.approx(plain['annual_kwh'], rel=1e-6)


CUSTOM_INVERTER = json.dumps({'name': 'Custom', 'pdc0': 3000, 'eta_inv_nom': 0.97})


@pytest.mark.parametrize('extra', [
    {}, {'tracking': 1}, {'tracking': 2}, {'rooftop': 1}, {'fpv': 1}, {'inverter_json': CUSTOM_INVERTER},
    {'tracking': 2, 'inverter_json': CUSTOM_INVERTER},
    {'row_width': 1.038, 'row_pitch': 1.1}, {'tracking': 1, 'row_width': 1.038, 'row_pitch': 1.1},
    {'n_inverters': 3, 'strings': 3},
], ids=str)
def test_loss_steps_end_at_the_simulated_yield(client, clear_tmy, extra):
    body = client.get('/simulate', query_string={
        **equipment(client), 'lat': 13.6, 'lon': 100, 'tilt': 17, **extra}).get_json()
    steps = {s['id']: s['kwh'] for s in body['losses']}
    assert list(steps.values())[-1] == pytest.approx(body['annual_kwh'], abs=0.2)
    assert steps['ideal'] == pytest.approx(body['irr_y'] * body['capacity_kwp'], rel=2e-3)
    assert steps['heat'] < steps['low_light']
    assert steps['clipping'] <= steps['inverter'] + 0.1 < steps['heat']
    assert ('reflection' in steps) == (extra.get('tracking') != 2)
    assert ('row_shading' in steps) == ('row_pitch' in extra and 'tracking' not in extra)
    assert len(body['hourly_kw']) == 8760
    assert sum(body['hourly_kw']) == pytest.approx(body['annual_kwh'], rel=1e-3)


@pytest.mark.parametrize('extra', [{}, {'inverter_json': CUSTOM_INVERTER}], ids=['cec', 'custom'])
def test_duration_shows_clipping_only_when_oversized(client, clear_tmy, extra):
    def run(**kw):
        return client.get('/simulate', query_string={
            **equipment(client), 'lat': 13.6, 'lon': 100, 'tilt': 17, **extra, **kw}).get_json()

    small, big = run(modules_per_string=6)['duration'], run(strings=3)
    d = big['duration']
    assert small['clipped_hours'] == small['clipped_kwh'] == 0
    assert small['actual_kw'] == pytest.approx(small['potential_kw'], abs=2e-3)
    assert d['clipped_hours'] > 500
    assert d['actual_kw'][0] == pytest.approx(d['limit_kw'], rel=1e-3) and big['peak_kw'] == pytest.approx(d['limit_kw'], abs=0.01)
    assert d['hours'][0] == 0 and d['hours'][-1] == 8759
    area = np.trapezoid(np.subtract(d['potential_kw'], d['actual_kw']), d['hours'])
    assert area == pytest.approx(d['clipped_kwh'], rel=0.02)
    steps = {s['id']: s['kwh'] for s in big['losses']}
    assert steps['inverter'] - steps['clipping'] == pytest.approx(d['clipped_kwh'], abs=0.5)


@pytest.mark.parametrize('tz, row', [('Asia/Bangkok', 7), ('America/Denver', -7), ('Asia/Kolkata', 5), ('UTC', 0)])
def test_hourly_year_places_mixed_years_by_calendar(tz, row):
    # March comes from a leap year, so western zones pull hours onto 29 February.
    idx = pd.date_range('2019-01-01 00:10', periods=8760, freq='h', tz='UTC')
    idx = pd.DatetimeIndex([t.replace(year=2016) if t.month == 3 else t for t in idx])
    out = np.array(hourly_year(pd.Series(np.arange(8760) * 1000.0, index=idx), tz))
    assert len(out) == 8760
    winter = np.arange(48, 52 * 24)
    assert out[winter] == pytest.approx(winter - row)
    end_feb = 59 * 24 - 1
    assert out[end_feb] == pytest.approx(end_feb - row)
    assert out[0] == pytest.approx(-row % 8760)
    assert (out == 0).sum() <= 2  # hour zero, and the hour skipped when clocks change


def test_calculate_hourly_uses_the_latest_year(client, monkeypatch):
    def fake(*args, **kwargs):
        idx = pd.date_range('2021-01-01', '2022-12-31 23:00', freq='h', tz='UTC')
        return pd.DataFrame({'P': np.where(idx.year == 2022, 2000.0, 1000.0), 'poa_global': 200.0}, index=idx), {}

    monkeypatch.setattr('app.api.simulation.fetch_hourly', fake)
    body = client.get('/calculate?lat=15&lon=100&years=2').get_json()
    assert set(body['hourly_kw']) == {2.0} and len(body['hourly_kw']) == 8760
