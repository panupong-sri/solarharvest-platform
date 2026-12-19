"""Where the energy goes between sunlight and the grid, from hourly results.

Each step reruns the same equations as the simulation with one effect removed,
so the steps always add up to the simulated output.
"""
import numpy as np
import pandas as pd
import pvlib


def ac_limit(inverter):
    """Highest AC power the inverter can deliver, in W."""
    if 'Paco' in inverter.index:
        return float(inverter['Paco'])
    return float(inverter['pdc0']) * _eta_nom(inverter)


def _eta_nom(inverter):
    eta = inverter.get('eta_inv_nom')
    return float(eta) if eta is not None and pd.notna(eta) else 0.96


def unclipped_ac(dc, inverter):
    """Inverter output in W without its upper limit. dc holds the array's
    p_mp and v_mp."""
    p, v = dc['p_mp'].fillna(0), dc['v_mp'].fillna(0)
    if 'Paco' not in inverter.index:
        # PVWatts: the efficiency curve before the cap.
        pdc0 = float(inverter['pdc0'])
        return (_eta_nom(inverter) / 0.9637 * (0.9858 * p - 0.0162 * p ** 2 / pdc0 - 0.0059 * pdc0)).clip(lower=0)
    # Sandia (King et al. 2007) before the cap.
    dv = v - inverter['Vdco']
    a = inverter['Pdco'] * (1 + inverter['C1'] * dv)
    b = inverter['Pso'] * (1 + inverter['C2'] * dv)
    c = inverter['C0'] * (1 + inverter['C3'] * dv)
    out = (inverter['Paco'] / (a - b) - c * (a - b)) * (p - b) + c * (p - b) ** 2
    return out.where(p >= inverter['Pso'], 0).clip(lower=0)


def _dc_power(module, effective_irradiance, temp_cell, n_modules):
    params = pvlib.pvsystem.calcparams_cec(
        effective_irradiance, temp_cell,
        *(float(module[k]) for k in ('alpha_sc', 'a_ref', 'I_L_ref', 'I_o_ref', 'R_sh_ref', 'R_s', 'Adjust')),
    )
    return pvlib.pvsystem.singlediode(*params)['p_mp'] * n_modules


def _kwh(series, scale=1):
    return float(np.nansum(series)) / 1000 * scale


def loss_steps(module, n_modules, poa, effective_irradiance, dc, unclipped, ac, delivered, n_inverters):
    """Energy left after each stage, in kWh a year. The first entry is the
    ideal output and the last is the simulated one.

    effective_irradiance: None when the model has no reflection step.
    ac, delivered: inverter output before and after row shading.
    """
    stc = float(module['STC']) * n_modules / 1000
    lit = poa if effective_irradiance is None else effective_irradiance
    stages = [('ideal', poa * stc)]
    if effective_irradiance is not None:
        stages.append(('reflection', effective_irradiance * stc))
    stages += [
        ('low_light', _dc_power(module, lit, 25, n_modules)),
        ('heat', dc['p_mp']),
        ('inverter', unclipped),
        ('clipping', ac),
    ]
    if delivered is not ac:
        stages.append(('row_shading', delivered))
    return [{'id': name, 'kwh': round(_kwh(s, n_inverters), 1)} for name, s in stages]


def duration(unclipped, ac, delivered, limit_w, n_inverters, step=20):
    """Output sorted from the highest hour to the lowest, with and without the
    inverter limit. Totals use every hour; the curves keep every `step`th."""
    potential, actual = np.nan_to_num(np.asarray(unclipped, float)), np.nan_to_num(np.asarray(ac, float))
    final = np.nan_to_num(np.asarray(delivered, float))
    # Row shading is applied after the inverter, so apply the same share here.
    share = np.divide(final, actual, out=np.ones_like(actual), where=actual > 0)
    potential = potential * share
    over = np.asarray(unclipped, float) > limit_w * (1 + 1e-6)
    ranks = sorted({*range(0, len(final), step), len(final) - 1})
    scale = n_inverters / 1000

    def curve(values):
        return [round(float(v) * scale, 3) for v in np.sort(values)[::-1][ranks]]

    return {
        'hours': ranks,
        'actual_kw': curve(final),
        'potential_kw': curve(potential),
        'limit_kw': round(limit_w * scale, 3),
        'clipped_hours': int(over.sum()),
        'clipped_kwh': round(float((potential - final)[over].sum()) * scale, 1),
    }
