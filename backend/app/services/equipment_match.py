"""Ranks CEC inverters for a module, or CEC modules for an inverter.

Electrical match only. The CEC library has no datasheet input limits, so the
top of the MPPT window stands in for an inverter's maximum voltage.
"""
import numpy as np
import pandas as pd

from app.services.pvgis import get_sam

HOT_CELL_C = 70.0         # same as HOT_CELL_C in lib/stringDesign.ts
DC_TOLERANCE = 0.05       # installed kWp may differ this much from the target
RATIO_RANGE = (1.10, 1.30)
MAX_MPS = 60
N_SPREAD = 3              # inverter counts tried each side of the ideal one
MIN_GOOD = 3              # fewer full matches than this widens the size range
WIDEN = (0.3, 1.5)

_COLUMNS = {
    'inverter': {'paco': 'Paco', 'vmax': 'Vdcmax', 'mppt_low': 'Mppt_low', 'mppt_high': 'Mppt_high'},
    'module': {'pmax': 'STC', 'vmp': 'V_mp_ref', 'voc': 'V_oc_ref', 'isc': 'I_sc_ref',
               'beta': 'beta_oc', 'area': 'A_c'},
}
_TABLES = {}


def _table(kind):
    if kind not in _TABLES:
        db = get_sam('CECInverter' if kind == 'inverter' else 'CECMod')
        cols = _COLUMNS[kind]
        df = db.loc[list(cols.values())].T.apply(pd.to_numeric, errors='coerce')
        df.columns = list(cols)
        required = [c for c in cols if c not in ('beta', 'area')]
        _TABLES[kind] = df[(df[required] > 0).all(axis=1) & df.notna().all(axis=1)]
    return _TABLES[kind]


def _best_designs(mod, inv, count, opts):
    """Best string layout per candidate. `mod` and `inv` map names to arrays
    of length `count`, or to scalars for the component already chosen."""
    target_w = opts['target_kwp'] * 1000
    ratio_lo = min(RATIO_RANGE[0], opts['target_dcac'] - 0.05)
    ratio_hi = max(RATIO_RANGE[1], opts['target_dcac'] + 0.05)

    def col(value):
        return np.broadcast_to(np.asarray(value, dtype=float), (count,))[:, None]

    pmax, vmp, voc, isc, beta = (col(mod[k]) for k in ('pmax', 'vmp', 'voc', 'isc', 'beta'))
    paco, vmax, low, high = (col(inv[k]) for k in ('paco', 'vmax', 'mppt_low', 'mppt_high'))
    idcmax = inv.get('idcmax') or np.inf
    voc_cold = voc + beta * (opts['t_min'] - 25)
    vmp_hot = vmp + beta * (HOT_CELL_C - 25)
    v_limit = np.minimum(vmax, opts['system_voltage'])
    class_ok = high >= opts['mppt_high_min']

    ideal = np.floor(target_w / (paco * opts['target_dcac']))
    n_inv = np.maximum(1, ideal + np.arange(-N_SPREAD, N_SPREAD + 2))

    rows = np.arange(count)
    best = {k: np.full(count, np.inf if k == 'score' else 0.0)
            for k in ('score', 'mps', 'strings', 'n_inv', 'dc_w', 'ratio', 'hot_ok')}
    for mps in range(1, MAX_MPS + 1):
        volts_ok = (mps * voc_cold <= v_limit) & (mps * vmp >= low) & (mps * vmp <= high)
        if not volts_ok.any():
            continue
        strings = np.maximum(1, np.round(target_w / (n_inv * mps * pmax)))
        dc_w = strings * n_inv * mps * pmax
        ratio = dc_w / (n_inv * paco)
        dc_error = np.abs(dc_w / target_w - 1)
        ok = (volts_ok & (dc_error <= DC_TOLERANCE) & (ratio >= ratio_lo) & (ratio <= ratio_hi)
              & (strings * isc <= idcmax))
        hot_ok = np.broadcast_to(mps * vmp_hot >= low, ok.shape)
        closeness = np.round((np.abs(ratio - opts['target_dcac']) + dc_error) / 0.02) * 0.02
        # Order of importance: voltage when hot, voltage class, closeness,
        # fewer inverters, then longer strings.
        score = np.where(ok, 100 * ~hot_ok + 10 * ~class_ok + closeness + n_inv * 1e-5 - mps * 1e-7, np.inf)
        pick = score.argmin(axis=1)
        better = score[rows, pick] < best['score']
        for key, arr in (('score', score), ('strings', strings), ('n_inv', n_inv),
                         ('dc_w', dc_w), ('ratio', ratio), ('hot_ok', hot_ok)):
            values = np.broadcast_to(arr, score.shape)[rows, pick]
            best[key] = np.where(better, values, best[key])
        best['mps'] = np.where(better, mps, best['mps'])
    best['class_ok'] = np.broadcast_to(class_ok, (count, 1))[:, 0]
    return pd.DataFrame(best)


def recommend(kind, module, inverter, opts, limit=8):
    """`kind` is what to look for. The other component must be given.
    opts: target_kwp, target_dcac, t_min, system_voltage, mppt_high_min,
    size_min and size_max (W), and isc_max (modules, optional)."""
    df = _table(kind)
    size = 'paco' if kind == 'inverter' else 'pmax'
    in_range = df[size].between(opts['size_min'], opts['size_max'])
    if kind == 'module' and opts.get('isc_max'):
        in_range &= df['isc'] <= opts['isc_max']

    def search(mask):
        sub = df[mask]
        mod = module if kind == 'inverter' else sub
        inv = inverter if kind == 'module' else sub
        found = _best_designs(mod, inv, len(sub), opts).set_index(sub.index)
        return sub.join(found[np.isfinite(found['score'])], how='inner')

    matches = search(in_range)
    # The voltage class belongs to the inverter, so it can't be improved by
    # looking at more modules.
    good = matches['hot_ok'].astype(bool) & (matches['class_ok'] | (kind == 'module'))
    widened = int(good.sum()) < MIN_GOOD
    if widened:
        matches = search(df[size].between(opts['size_min'] * WIDEN[0], opts['size_max'] * WIDEN[1]))
    matches = matches.assign(in_range=in_range[matches.index])
    matches['score'] += 1.0 * ~matches['in_range']

    if kind == 'module':
        # Many modules fit equally well: prefer efficiency, one per maker.
        matches['score'] -= matches['pmax'] / matches['area'].where(matches['area'] > 0, np.inf) * 1e-5
        key = matches.index.str.split('_').str[0].str.lower()
    else:
        # Voltage variants and rebrands share the same ratings.
        key = pd.MultiIndex.from_frame(matches[['paco', 'mppt_low', 'mppt_high']].round(0))
    matches = matches.assign(key=list(key)).sort_values('score', kind='stable')
    similar = matches.groupby('key')['score'].transform('size') - 1
    top = matches.assign(similar=similar).drop_duplicates('key').head(limit)

    results = []
    for name, r in top.iterrows():
        paco = r['paco'] if kind == 'inverter' else inverter['paco']
        results.append({
            'name': name,
            'size_W': round(float(r[size]), 1),
            'mps': int(r['mps']),
            'strings_per_inv': int(r['strings']),
            'n_inverters': int(r['n_inv']),
            'dc_kwp': round(float(r['dc_w']) / 1000, 1),
            'ac_kw': round(float(r['n_inv'] * paco) / 1000, 1),
            'dc_ac': round(float(r['ratio']), 2),
            'hot_ok': bool(r['hot_ok']),
            'class_ok': bool(r['class_ok']),
            'in_range': bool(r['in_range']),
            'similar': int(r['similar']),
        })
    return {'kind': kind, 'results': results, 'widened': widened}
