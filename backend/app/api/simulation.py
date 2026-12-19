import json
import numpy as np
import pandas as pd
import requests as http
from flask import Blueprint, request, jsonify
import pvlib

from app.services.pvgis import fetch_hourly, fetch_tmy, PVGIS_BASE
from app.services.pvlib_calc import (
    get_timezone, aggregate, hourly_profiles, hourly_year, dual_axis_simulate,
    VALID_PVTECH, GAMMA_R,
)
from app.services.losses import ac_limit, duration, loss_steps, unclipped_ac
from app.services.row_shading import row_layout, power_factor, loss_pct

bp = Blueprint('simulation', __name__)


@bp.route('/calculate')
def calculate():
    try:
        lat       = float(request.args['lat'])
        lon       = float(request.args['lon'])
        peakpower = float(request.args.get('peakpower', 5))
        loss      = float(request.args.get('loss', 14))
        pvtech    = request.args.get('pvtech', 'crystSi')
        tracking  = int(request.args.get('tracking', 0))
        n_years   = max(1, min(5, int(request.args.get('years', 1))))

        if pvtech not in VALID_PVTECH:
            pvtech = 'Unknown'

        if tracking == 0:
            az_pvgis = float(request.args.get('azimuth', 0))
            az_pvlib = (az_pvgis + 180) % 360
            tilt     = float(request.args.get('tilt', 30))
        elif tracking == 1:
            az_pvgis = float(request.args.get('azimuth', 0))
            az_pvlib = (az_pvgis + 180) % 360
            tilt     = 0
        else:
            tilt, az_pvlib = 0, 180

        fpv        = int(request.args.get('fpv', 0))
        fpv_dt     = float(request.args.get('fpv_dt', 5))
        rooftop    = int(request.args.get('rooftop', 0))
        rooftop_dt = float(request.args.get('rooftop_dt', 3))
        usehorizon = int(request.args.get('usehorizon', 1)) == 1

        end_yr   = 2022
        start_yr = end_yr - n_years + 1
        rows     = row_layout(request.args) if tracking != 2 else None
        extra    = {'components': True} if rows else {}
        data, _  = fetch_hourly(lat, lon, tilt, az_pvlib, tracking,
                                peakpower, loss, pvtech, start_yr, end_yr,
                                usehorizon=usehorizon, **extra)

        row_loss = None
        if rows:
            data = data.copy()
            data['poa_global'] = data[['poa_direct', 'poa_sky_diffuse', 'poa_ground_diffuse']].sum(axis=1)
            solpos = pvlib.solarposition.get_solarposition(data.index, lat, lon)
            # PVGIS single-axis trackers always turn about a north-south axis.
            facing = 90 if tracking == 1 else az_pvlib
            before = data['P'].sum()
            data['P'] = data['P'] * power_factor(solpos, data['poa_direct'], data['poa_global'],
                                                 facing, tilt, rows, tracker=tracking == 1)
            row_loss = loss_pct(before, data['P'].sum())

        fpv_factor = 1.0
        if fpv:
            fpv_factor = 1 + GAMMA_R.get(pvtech, 0.40) / 100 * fpv_dt
            data = data.copy()
            data['P'] = data['P'] * fpv_factor
        elif rooftop:
            fpv_factor = 1 - GAMMA_R.get(pvtech, 0.40) / 100 * rooftop_dt
            data = data.copy()
            data['P'] = data['P'] * fpv_factor

        annual_kwh, daily_kwh, irr_y, monthly_out = aggregate(data, n_years)

        yearly = [float(data[data.index.year == yr]['P'].sum() / 1000)
                  for yr in range(start_yr, end_yr + 1)
                  if len(data[data.index.year == yr]) > 0]
        if len(yearly) > 1:
            p50 = float(np.percentile(yearly, 50))
            p75 = float(np.percentile(yearly, 25))
            p90 = float(np.percentile(yearly, 10))
        else:
            p50 = p75 = p90 = yearly[0] if yearly else annual_kwh

        tz_name = get_timezone(lat, lon)
        p_local = data['P'].tz_convert(tz_name)
        hp      = hourly_profiles(p_local)
        latest  = data['P'][data.index.year == data.index.year.max()]

        return jsonify({
            'outputs': {
                'totals':  {'fixed': {'E_y': round(annual_kwh, 1),
                                      'E_d': round(daily_kwh, 2),
                                      'H(i)_y': round(irr_y, 0) if irr_y else None}},
                'monthly': {'fixed': monthly_out},
            },
            'p50': round(p50, 1), 'p75': round(p75, 1), 'p90': round(p90, 1),
            'yearly': [round(y, 1) for y in yearly],
            'n_years': n_years,
            'hourly_profiles': hp,
            'hourly_kw': hourly_year(latest, tz_name),
            'fpv': fpv, 'fpv_factor': round(fpv_factor, 4),
            'rooftop': rooftop, 'rooftop_dt': rooftop_dt if rooftop else 0,
            'usehorizon': usehorizon,
            **({'row_shading_loss_pct': row_loss} if row_loss is not None else {}),
        })

    except KeyError as e:
        return jsonify({'error': f'Missing parameter: {e}'}), 400
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@bp.route('/optimize')
def optimize():
    try:
        lat       = float(request.args['lat'])
        lon       = float(request.args['lon'])
        peakpower = float(request.args.get('peakpower', 5))
        loss      = float(request.args.get('loss', 14))
        pvtech    = request.args.get('pvtech', 'crystSi')
        if pvtech not in VALID_PVTECH:
            pvtech = 'Unknown'

        r = http.get(f'{PVGIS_BASE}/PVcalc', params={
            'lat': lat, 'lon': lon,
            'peakpower': peakpower, 'loss': loss, 'pvtechchoice': pvtech,
            'optimalangles': 1, 'outputformat': 'json', 'browser': 0,
        }, timeout=30)
        r.raise_for_status()
        data = r.json()

        mt = data['inputs']['mounting_system']['fixed']
        return jsonify({
            'optimal_tilt':       mt['slope']['value'],
            'optimal_azimuth':    mt['azimuth']['value'],
            'annual_kwh_optimal': round(float(data['outputs']['totals']['fixed']['E_y']), 1),
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@bp.route('/simulate')
def simulate():
    try:
        lat      = float(request.args['lat'])
        lon      = float(request.args['lon'])
        tilt     = float(request.args.get('tilt', 30))
        az_pvlib = (float(request.args.get('azimuth', 0)) + 180) % 360
        tracking = int(request.args.get('tracking', 0))
        mod_name = request.args.get('module', '')
        inv_name = request.args.get('inverter', '')
        mps         = int(request.args.get('modules_per_string', 10))
        strings     = int(request.args.get('strings', 1))
        n_inverters = max(1, int(request.args.get('n_inverters', 1)))

        fpv        = int(request.args.get('fpv', 0))
        fpv_dt     = float(request.args.get('fpv_dt', 5))
        rooftop    = int(request.args.get('rooftop', 0))
        usehorizon = int(request.args.get('usehorizon', 1)) == 1

        tz_name  = get_timezone(lat, lon)
        location = pvlib.location.Location(lat, lon, tz=tz_name)

        weather = fetch_tmy(lat, lon, usehorizon=usehorizon).tz_convert(tz_name)

        from app.services.pvgis import get_sam
        module_json_str = request.args.get('module_json')
        inv_json_str    = request.args.get('inverter_json')

        if module_json_str:
            module   = pd.Series(json.loads(module_json_str))
            mod_name = str(module.get('name', 'Custom Module'))
        else:
            module   = get_sam('CECMod')[mod_name]

        if inv_json_str:
            inv_data = json.loads(inv_json_str)
            inverter = pd.Series(inv_data)
            inv_name = str(inv_data.get('name', 'Custom Inverter'))
        else:
            inverter = get_sam('CECInverter')[inv_name]

        if rooftop:
            temp_p = pvlib.temperature.TEMPERATURE_MODEL_PARAMETERS['sapm']['close_mount_glass_glass']
        else:
            temp_p = pvlib.temperature.TEMPERATURE_MODEL_PARAMETERS['sapm']['open_rack_glass_glass']

        if fpv:
            weather = weather.copy()
            weather['temp_air'] = (weather['temp_air'] - fpv_dt).clip(lower=-40)

        rows     = row_layout(request.args) if tracking != 2 else None
        row_loss = None

        if tracking == 2:
            ac, irr_series, dc = dual_axis_simulate(location, module, inverter, temp_p, weather, mps, strings)
            effective = None
            inverter_ac = ac
        else:
            if tracking == 0:
                mount = pvlib.pvsystem.FixedMount(surface_tilt=tilt, surface_azimuth=az_pvlib)
            else:
                mount = pvlib.pvsystem.SingleAxisTrackerMount(
                    axis_tilt=0, axis_azimuth=az_pvlib,
                    max_angle=90, backtrack=True,
                    gcr=min(1.0, rows[1] / rows[0]) if rows else 0.4,
                )
            array  = pvlib.pvsystem.Array(
                mount=mount, module_parameters=module,
                temperature_model_parameters=temp_p,
                modules_per_string=mps, strings=strings,
            )
            system = pvlib.pvsystem.PVSystem(arrays=[array], inverter_parameters=inverter)
            mc     = pvlib.modelchain.ModelChain(system, location,
                                                 aoi_model='physical', spectral_model='no_loss')
            mc.run_model(weather)
            ac = mc.results.ac
            if isinstance(ac, pd.DataFrame):
                # ModelChain.pvwatts_inverter() passes results.dc straight to
                # the pvwatts AC formula assuming it's already just p_mp (true
                # only when dc_model is itself 'pvwatts_dc'). Our dc_model is
                # always the CEC single-diode model, which keeps the full
                # IV-curve columns (i_sc, v_oc, p_mp, ...) — pvlib then runs
                # the pvwatts formula elementwise over every column instead of
                # raising, producing a DataFrame instead of an AC power
                # Series. Recompute AC directly from p_mp for this case
                # (mirrors dual_axis_simulate's manual call below).
                dc_pmp = mc.results.dc['p_mp'] if isinstance(mc.results.dc, pd.DataFrame) else mc.results.dc
                eta_kwargs = {}
                if 'eta_inv_nom' in inverter.index and pd.notna(inverter['eta_inv_nom']):
                    eta_kwargs['eta_inv_nom'] = float(inverter['eta_inv_nom'])
                ac = pvlib.inverter.pvwatts(dc_pmp, float(inverter['pdc0']), **eta_kwargs).fillna(0)
            ac = ac.clip(lower=0)
            ti = mc.results.total_irrad
            ti = ti[0] if isinstance(ti, list) else ti
            irr_series = ti['poa_global'] if ti is not None else None
            dc, effective, inverter_ac = mc.results.dc, mc.results.effective_irradiance, ac

            if rows and ti is not None:
                solpos = mc.results.solar_position
                if tracking == 0:
                    before = ac.sum()
                    ac = ac * power_factor(solpos, ti['poa_direct'], ti['poa_global'], az_pvlib, tilt, rows)
                    row_loss = loss_pct(before, ac.sum())
                else:
                    # Backtracking already avoids the shade; its cost is the
                    # light given up compared with following the sun.
                    ideal = pvlib.pvsystem.SingleAxisTrackerMount(
                        axis_tilt=0, axis_azimuth=az_pvlib, max_angle=90, backtrack=False,
                    ).get_orientation(solpos['apparent_zenith'], solpos['azimuth'])
                    full = pvlib.irradiance.get_total_irradiance(
                        ideal['surface_tilt'], ideal['surface_azimuth'],
                        solpos['apparent_zenith'], solpos['azimuth'],
                        weather['dni'], weather['ghi'], weather['dhi'],
                        dni_extra=pvlib.irradiance.get_extra_radiation(weather.index),
                        model='haydavies',
                    )['poa_global']
                    row_loss = loss_pct(full.sum(), irr_series.sum())

        ac_local    = ac.tz_convert(tz_name)
        # By month number: in local time the year starts or ends a few hours
        # into a neighbouring month, which must not become a 13th entry.
        monthly_kwh = ac_local.groupby(ac_local.index.month).sum() / 1000
        annual_kwh  = float(monthly_kwh.sum())
        cap_kwp     = float(module['STC']) * mps * strings / 1000
        irr_y       = round(float(irr_series.sum() / 1000), 0) if irr_series is not None else None

        total_annual  = annual_kwh  * n_inverters
        total_monthly = monthly_kwh * n_inverters
        total_cap     = cap_kwp     * n_inverters
        total_peak    = float(ac.max()) / 1000 * n_inverters
        hp_raw        = hourly_profiles(ac_local)
        hp_scaled     = {m: [round(v * n_inverters, 3) for v in vals]
                         for m, vals in hp_raw.items()}

        potential = unclipped_ac(dc, inverter)
        losses    = loss_steps(module, mps * strings, irr_series, effective, dc,
                               potential, inverter_ac, ac, n_inverters)

        return jsonify({
            'annual_kwh':      round(total_annual, 1),
            'daily_kwh':       round(total_annual / 365, 2),
            'peak_kw':         round(total_peak, 2),
            'capacity_kwp':    round(total_cap, 2),
            'specific_yield':  round(total_annual / total_cap, 0) if total_cap else 0,
            'irr_y':           irr_y,
            'monthly':         [round(float(v), 1) for v in total_monthly.values],
            'hourly_profiles': hp_scaled,
            'hourly_kw':       hourly_year(ac, tz_name, n_inverters),
            'losses':          losses,
            'duration':        duration(potential, inverter_ac, ac, ac_limit(inverter), n_inverters),
            'module':          mod_name,
            'inverter':        inv_name,
            'n_inverters':     n_inverters,
            'fpv':             fpv,
            'fpv_dt':          fpv_dt if fpv else 0,
            'rooftop':         rooftop,
            'usehorizon':      usehorizon,
            **({'row_shading_loss_pct': row_loss} if row_loss is not None else {}),
        })

    except KeyError as e:
        return jsonify({'error': f'Missing: {e}'}), 400
    except Exception as e:
        return jsonify({'error': str(e)}), 500
