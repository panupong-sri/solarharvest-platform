import numpy as np
import pandas as pd
import pvlib
from timezonefinder import TimezoneFinder

VALID_PVTECH = {'crystSi', 'CIS', 'CdTe', 'Unknown'}

GAMMA_R = {'crystSi': 0.40, 'CIS': 0.38, 'CdTe': 0.30, 'Unknown': 0.38}

_TF = TimezoneFinder()


def get_timezone(lat, lon):
    return _TF.timezone_at(lat=lat, lng=lon) or 'UTC'


def aggregate(data, n_years):
    monthly_kwh = data['P'].groupby(data.index.month).sum() / 1000 / n_years
    annual_kwh  = float(monthly_kwh.sum())
    irr_y       = float(data['poa_global'].sum() / 1000 / n_years) if 'poa_global' in data.columns else None
    monthly_out = [{'month': int(m), 'E_m': round(float(v), 1)} for m, v in monthly_kwh.items()]
    return annual_kwh, annual_kwh / 365, irr_y, monthly_out


def hourly_profiles(p_series):
    profiles = {}
    for m in range(1, 13):
        mask = p_series.index.month == m
        if mask.any():
            avg = p_series[mask].groupby(p_series[mask].index.hour).mean() / 1000
            profiles[str(m)] = [round(float(avg.get(h, 0.0)), 3) for h in range(24)]
        else:
            profiles[str(m)] = [0.0] * 24
    return profiles


_MONTH_START = np.cumsum([0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30])


def hourly_year(power, tz_name, scale=1):
    """Power in W as kW for each hour of a 365-day year, from 1 January 00:00
    local time.

    The months of a typical year come from different years, so every row is first
    moved to 2022 (not a leap year). Without that, the hours a timezone shifts
    across a month or year edge could land on 29 February or out of order. When
    clocks change, the repeated hour is averaged and the missing one is 0.
    """
    utc = power.index.tz_convert('UTC')
    keep = ~((utc.month == 2) & (utc.day == 29))
    utc, kw = utc[keep], power.fillna(0).to_numpy()[keep] * scale / 1000
    hours = (_MONTH_START[utc.month - 1] + utc.day - 1) * 24 + utc.hour
    t = (pd.Timestamp('2022-01-01', tz='UTC')
         + pd.to_timedelta(hours * 60 + utc.minute, unit='min')).tz_convert(tz_name)
    slot = (_MONTH_START[t.month - 1] + t.day - 1) * 24 + t.hour
    mean = np.bincount(slot, weights=kw, minlength=8760) / np.maximum(np.bincount(slot, minlength=8760), 1)
    digits = 3 if mean.max() < 100 else 1
    return [round(float(v), digits) for v in mean]


def dual_axis_simulate(location, module, inverter, temp_p, weather, mps, strings):
    solpos = location.get_solarposition(weather.index)
    poa = pvlib.irradiance.get_total_irradiance(
        surface_tilt=solpos['apparent_zenith'].clip(0, 90),
        surface_azimuth=solpos['azimuth'],
        solar_zenith=solpos['apparent_zenith'],
        solar_azimuth=solpos['azimuth'],
        dni=weather['dni'], ghi=weather['ghi'], dhi=weather['dhi'],
    )
    cell_temp = pvlib.temperature.sapm_cell(
        poa['poa_global'], weather['temp_air'], weather['wind_speed'], **temp_p
    )
    IL, I0, Rs, Rsh, nNsVth = pvlib.pvsystem.calcparams_cec(
        effective_irradiance=poa['poa_global'], temp_cell=cell_temp,
        alpha_sc=float(module['alpha_sc']), a_ref=float(module['a_ref']),
        I_L_ref=float(module['I_L_ref']), I_o_ref=float(module['I_o_ref']),
        R_sh_ref=float(module['R_sh_ref']), R_s=float(module['R_s']),
        Adjust=float(module['Adjust']),
    )
    dc = pvlib.pvsystem.singlediode(IL, I0, Rs, Rsh, nNsVth)
    if 'pdc0' in inverter.index:
        ac = pvlib.inverter.pvwatts(
            pdc=dc['p_mp'] * mps * strings,
            pdc0=float(inverter['pdc0']),
            eta_inv_nom=float(inverter['eta_inv_nom']),
        )
    else:
        ac = pvlib.inverter.sandia(
            v_dc=dc['v_mp'] * mps,
            p_dc=dc['p_mp'] * mps * strings,
            inverter=inverter,
        )
    array_dc = dc[['p_mp']] * mps * strings
    array_dc['v_mp'] = dc['v_mp'] * mps
    return ac.clip(lower=0), poa['poa_global'], array_dc
