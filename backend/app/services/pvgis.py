import pandas as pd
import pvlib

PVGIS_BASE = 'https://re.jrc.ec.europa.eu/api/v5_2'

_SAM_CACHE = {}


def get_sam(key):
    if key not in _SAM_CACHE:
        _SAM_CACHE[key] = pvlib.pvsystem.retrieve_sam(key)
    return _SAM_CACHE[key]


def fetch_hourly(lat, lon, tilt, az_pvlib, tracking, peakpower, loss, pvtech,
                 start, end, usehorizon=True, components=False):
    """components=True splits poa_global into direct, sky and ground parts."""
    return pvlib.iotools.get_pvgis_hourly(
        latitude=lat, longitude=lon,
        start=start, end=end,
        surface_tilt=tilt, surface_azimuth=az_pvlib,
        trackingtype=tracking,
        components=components,
        pvcalculation=True,
        peakpower=peakpower, loss=loss, pvtechchoice=pvtech,
        map_variables=True,
        usehorizon=usehorizon,
    )


def fetch_tmy(lat, lon, usehorizon=True):
    """PVGIS typical year, stamped with the time its sunlight values apply to.

    PVGIS stamps every row on the hour but reports the true time separately, as
    `irradiance_time_offset` in hours (0.5 for ERA5, about 0.2 for SARAH). With
    ERA5 its direct normal values are also derived from the sun position on the
    hour, which gives impossible peaks at sunrise, so they are rebuilt here from
    global and diffuse light.
    """
    weather, meta = pvlib.iotools.get_pvgis_tmy(lat, lon, map_variables=True, usehorizon=usehorizon)
    weather = weather.copy()
    if weather.index.tz is None:
        weather.index = weather.index.tz_localize('UTC')
    offset = meta.get('inputs', {}).get('location', {}).get('irradiance_time_offset') or 0
    weather.index = weather.index + pd.Timedelta(hours=float(offset)).round('min')
    zenith = pvlib.solarposition.get_solarposition(weather.index, lat, lon)['zenith']
    weather['dni'] = pvlib.irradiance.dni(weather['ghi'], weather['dhi'], zenith).fillna(0)
    return weather
