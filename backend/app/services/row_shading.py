"""Row-to-row self-shading on hourly weather.

Same model as lib/rowShading.ts in the web app: direct light only, long rows on
level ground. Keep the two in step.
"""
import numpy as np


def row_layout(args):
    """(pitch, width, blocks) from the request, or None when not supplied."""
    if 'row_pitch' not in args or 'row_width' not in args:
        return None
    pitch, width = float(args['row_pitch']), float(args['row_width'])
    blocks = max(1, int(args.get('row_blocks', 3)))
    return (pitch, width, blocks) if pitch > 0 and width > 0 else None


def shaded_fraction(zenith, azimuth, facing, tilt, width, pitch, tracker=False):
    """Share of the module depth shaded by the row in front, 0 to 1.

    facing: compass direction the rows face. For a tracker, either side of the
    axis; it is assumed to follow the sun, so tilt is ignored.
    """
    zenith, azimuth = np.asarray(zenith, float), np.asarray(azimuth, float)
    up = zenith < 89.99
    tan_phi = np.tan(np.radians(np.where(up, zenith, 0))) * np.cos(np.radians(azimuth - facing))
    if tracker:
        ratio = np.hypot(1, tan_phi)
    else:
        b = np.radians(tilt)
        ratio = np.cos(b) + np.sin(b) * tan_phi
    lit = up & (ratio > 0)
    return np.where(lit, np.maximum(0, 1 - pitch / (width * np.where(lit, ratio, 1))), 0)


def beam_factor(shaded, blocks, tracker=False):
    """Share of direct-light power left. Fixed rows lose whole bypass-diode
    sections (Martinez et al. 2010); backtracking trackers lose only the light
    they turn away from."""
    if tracker:
        return 1 - shaded
    return (1 - shaded) * (1 - np.ceil(shaded * blocks - 1e-9) / (blocks + 1))


def power_factor(solpos, poa_direct, poa_global, facing, tilt, layout, tracker=False):
    """Hourly multiplier for output power."""
    pitch, width, blocks = layout
    shaded = shaded_fraction(solpos['apparent_zenith'], solpos['azimuth'],
                             facing, tilt, width, pitch, tracker)
    direct = np.nan_to_num(np.asarray(poa_direct, float))
    total = np.nan_to_num(np.asarray(poa_global, float))
    share = np.where(total > 0, direct / np.where(total > 0, total, 1), 0).clip(0, 1)
    return 1 - share * (1 - beam_factor(shaded, blocks, tracker))


def loss_pct(before, after):
    return round(max(0.0, 100 * (1 - float(after) / float(before))), 2) if before > 0 else 0.0
