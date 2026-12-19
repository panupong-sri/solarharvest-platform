import math

import pvlib
from flask import Blueprint, request, jsonify

from app.services.equipment_match import recommend
from app.services.pvgis import get_sam

bp = Blueprint('equipment', __name__)

# CEC single-diode values, for the I-V curve drawn in the browser.
SDM_FIELDS = ('a_ref', 'I_L_ref', 'I_o_ref', 'R_s', 'R_sh_ref', 'Adjust')


@bp.route('/equipment/search')
def equipment_search():
    kind  = request.args.get('type', 'module')
    query = request.args.get('q', '').strip().lower().replace(' ', '_')
    db    = get_sam('CECMod') if kind == 'module' else get_sam('CECInverter')

    if kind == 'inverter':
        paco_min   = request.args.get('paco_min',   type=float)
        paco_max   = request.args.get('paco_max',   type=float)
        mppt_high_min = request.args.get('mppt_high_min', type=float)
        has_filter = any(v is not None for v in [paco_min, paco_max, mppt_high_min])
        if has_filter:
            mask = (db.loc['Paco'] == db.loc['Paco'])
            if paco_min   is not None: mask = mask & (db.loc['Paco']   >= paco_min)
            if paco_max   is not None: mask = mask & (db.loc['Paco']   <= paco_max)
            if mppt_high_min is not None: mask = mask & (db.loc['Mppt_high'] >= mppt_high_min)
            candidates = db.columns[mask].tolist()
        else:
            candidates = db.columns.tolist()
        matches = [n for n in candidates if query in n.lower()][:60] if query else candidates[:60]
    else:
        stc_min = request.args.get('stc_min', type=float)
        stc_max = request.args.get('stc_max', type=float)
        isc_max = request.args.get('isc_max', type=float)
        has_filter = any(v is not None for v in [stc_min, stc_max, isc_max])
        if has_filter:
            mask = (db.loc['STC'] == db.loc['STC'])
            if stc_min is not None: mask = mask & (db.loc['STC']      >= stc_min)
            if stc_max is not None: mask = mask & (db.loc['STC']      <= stc_max)
            if isc_max is not None: mask = mask & (db.loc['I_sc_ref'] <= isc_max)
            candidates = db.columns[mask].tolist()
        else:
            candidates = db.columns.tolist()
        matches = [n for n in candidates if query in n.lower()][:60] if query else candidates[:60]

    return jsonify({'results': matches})


@bp.route('/equipment/specs')
def equipment_specs():
    kind = request.args.get('type', 'module')
    name = request.args.get('name', '')
    try:
        if kind == 'module':
            m    = get_sam('CECMod')[name]
            area = float(m.get('A_c', m.get('Area', 1.7)))
            return jsonify({
                'type': 'module', 'name': name,
                'Pmax_W':    round(float(m['STC']), 1),
                'Vmp_V':     round(float(m['V_mp_ref']), 2),
                'Imp_A':     round(float(m['I_mp_ref']), 2),
                'Voc_V':     round(float(m['V_oc_ref']), 2),
                'Isc_A':     round(float(m['I_sc_ref']), 2),
                'eta_pct':   round(float(m['STC']) / (area * 1000) * 100, 2),
                'gamma_r':   round(float(m.get('gamma_r', -0.4)), 3),
                'beta_oc':   round(float(m.get('beta_oc', -0.003)), 4),
                'alpha_sc':  round(float(m.get('alpha_sc', 0.0005)), 4),
                'N_s':       int(m.get('N_s', 60)),
                'Technology':str(m.get('Technology', '—')),
                'area_m2':   round(area, 3),
                # Unrounded: I_o_ref is around 1e-10.
                'sdm':       {k: float(m[k]) for k in SDM_FIELDS},
            })
        else:
            inv = get_sam('CECInverter')[name]
            # The CEC library holds no real input limits: Idcmax is always
            # Pdco / Vdco (rated current) and Vdcmax always equals Mppt_high.
            # Report the current as rated, so nothing treats it as a maximum.
            idc_rated = inv.get('Idcmax', None)
            return jsonify({
                'type': 'inverter', 'name': name,
                'Paco_W':      round(float(inv['Paco']), 0),
                'Pdco_W':      round(float(inv['Pdco']), 0),
                'Vdco_V':      round(float(inv['Vdco']), 1),
                'Pso_W':       round(float(inv.get('Pso', 0)), 1),
                'eta_pct':     round(float(inv['Paco']) / float(inv['Pdco']) * 100, 2),
                'Vdcmax_V':    round(float(inv.get('Vdcmax', 600)), 0),
                'Idcmax_A':    None,
                'Idc_rated_A': round(float(idc_rated), 1) if idc_rated not in (None, '') and float(idc_rated) > 0 else None,
                'Mppt_low_V':  round(float(inv.get('Mppt_low', 100)), 0),
                'Mppt_high_V': round(float(inv.get('Mppt_high', 500)), 0),
            })
    except KeyError:
        return jsonify({'error': f'{kind} "{name}" not found'}), 404


def _numbers(source, fields, positive):
    """Reads {name: JSON key} as finite floats. Raises ValueError if unusable."""
    out = {}
    for name, key in fields.items():
        value = float(source[key])
        if not math.isfinite(value) or (name in positive and value <= 0):
            raise ValueError(key)
        out[name] = value
    return out


@bp.route('/equipment/recommend', methods=['POST'])
def equipment_recommend():
    body = request.get_json(silent=True)
    try:
        kind = body['type']
        if kind not in ('module', 'inverter'):
            raise ValueError('type')
        opts = _numbers(body, {k: k for k in (
            'target_kwp', 'target_dcac', 't_min', 'system_voltage', 'mppt_high_min', 'size_min', 'size_max',
        )}, positive=('target_kwp', 'target_dcac', 'system_voltage', 'size_max'))
        opts['isc_max'] = float(body.get('isc_max') or 0)
        module = inverter = None
        if kind == 'inverter':
            module = _numbers(body['module'], {
                'pmax': 'Pmax_W', 'vmp': 'Vmp_V', 'voc': 'Voc_V', 'isc': 'Isc_A', 'beta': 'beta_oc',
            }, positive=('pmax', 'vmp', 'voc', 'isc'))
        else:
            inverter = _numbers(body['inverter'], {
                'paco': 'Paco_W', 'vmax': 'Vdcmax_V', 'mppt_low': 'Mppt_low_V', 'mppt_high': 'Mppt_high_V',
            }, positive=('paco', 'vmax'))
            # Custom inverters have no MPPT window: only the maximum voltage applies.
            inverter['mppt_high'] = inverter['mppt_high'] or inverter['vmax']
            inverter['idcmax'] = float(body['inverter'].get('Idcmax_A') or 0)
    except (KeyError, TypeError, ValueError) as e:
        return jsonify({'error': f'Missing or invalid input: {e}'}), 400
    return jsonify(recommend(kind, module, inverter, opts))


@bp.route('/equipment/fit', methods=['POST'])
def equipment_fit():
    try:
        body = request.get_json(force=True)
        kind = body.get('type', 'module')

        if kind == 'module':
            celltype     = body['celltype']
            v_mp         = float(body['v_mp'])
            i_mp         = float(body['i_mp'])
            v_oc         = float(body['v_oc'])
            i_sc         = float(body['i_sc'])
            alpha_sc     = float(body['alpha_sc'])
            beta_voc     = float(body['beta_voc'])
            gamma_pmp    = float(body['gamma_pmp'])
            cells_series = int(body['cells_in_series'])
            area_m2      = float(body.get('area_m2', 1.7))

            I_L_ref, I_o_ref, R_s, R_sh_ref, a_ref, Adjust = pvlib.ivtools.sdm.fit_cec_sam(
                celltype=celltype,
                v_mp=v_mp, i_mp=i_mp, v_oc=v_oc, i_sc=i_sc,
                alpha_sc=alpha_sc, beta_voc=beta_voc,
                gamma_pmp=gamma_pmp, cells_in_series=cells_series,
            )
            params = {
                'Technology': celltype,
                'STC':        round(v_mp * i_mp, 2),
                'V_mp_ref':   v_mp,
                'I_mp_ref':   i_mp,
                'V_oc_ref':   v_oc,
                'I_sc_ref':   i_sc,
                'alpha_sc':   alpha_sc,
                'beta_oc':    beta_voc,
                'gamma_r':    gamma_pmp,
                'N_s':        cells_series,
                'A_c':        area_m2,
                'I_L_ref':    round(float(I_L_ref),  8),
                'I_o_ref':    round(float(I_o_ref),  12),
                'R_s':        round(float(R_s),       6),
                'R_sh_ref':   round(float(R_sh_ref),  4),
                'a_ref':      round(float(a_ref),     6),
                'Adjust':     round(float(Adjust),    6),
            }
            return jsonify({'type': 'module', 'params': params})

        elif kind == 'inverter':
            pac      = float(body['pac'])
            eta_nom  = float(body['eta_nom']) / 100.0
            vdcmax   = float(body.get('vdcmax', 600))
            pdc0     = pac / eta_nom if eta_nom > 0 else pac
            params = {
                '_model':      'pvwatts',
                'pdc0':        round(pdc0, 2),
                'eta_inv_nom': round(eta_nom, 4),
                'Vdcmax':      vdcmax,
            }
            return jsonify({'type': 'inverter', 'params': params})

        else:
            return jsonify({'error': 'type must be module or inverter'}), 400

    except Exception as e:
        return jsonify({'error': str(e)}), 500
