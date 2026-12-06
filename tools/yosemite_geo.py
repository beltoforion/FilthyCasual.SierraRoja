"""Shared geographic transform for Yosemite elevation and land cover."""
import numpy as np
from osgeo import osr

osr.UseExceptions()

MOUTH_X, MOUTH_Y = -1350., -1010.
LON, LAT = -119.6769, 37.7154
AZIMUTH = np.deg2rad(75.)
REAL_RADIUS, LOCAL_RADIUS = 4092.83808, 276.33568
WGS84 = osr.SpatialReference()
WGS84.ImportFromEPSG(4326)
LOCAL = osr.SpatialReference()
LOCAL.ImportFromProj4(f"+proj=aeqd +lat_0={LAT} +lon_0={LON} +ellps=WGS84 +units=m +no_defs")
for crs in (LOCAL, WGS84):
    crs.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)


def project(x, y, source, target):
    x, y = np.broadcast_arrays(np.asarray(x, dtype=float), np.asarray(y, dtype=float))
    points = np.column_stack((x.ravel(), y.ravel()))
    out = np.asarray(osr.CoordinateTransformation(source, target).TransformPoints(points))
    if x.ndim == 0:
        return float(out[0, 0]), float(out[0, 1])
    return out[:, 0].reshape(x.shape), out[:, 1].reshape(x.shape)


def world_to_east_north(x, y):
    u, v = np.asarray(x) - MOUTH_X, np.asarray(y) - MOUTH_Y
    length = np.hypot(u, v)
    factor = REAL_RADIUS * np.expm1(length / LOCAL_RADIUS) / np.maximum(length, 1e-12)
    return (np.sin(AZIMUTH)*u-np.cos(AZIMUTH)*v)*factor, (np.cos(AZIMUTH)*u+np.sin(AZIMUTH)*v)*factor


def world_to_lonlat(x, y):
    return project(*world_to_east_north(x, y), LOCAL, WGS84)


def lonlat_to_world(lon, lat):
    east, north = project(lon, lat, WGS84, LOCAL)
    length = np.hypot(east, north)
    factor = LOCAL_RADIUS*np.log1p(length/REAL_RADIUS)/np.maximum(length, 1e-12)
    return (MOUTH_X+(np.sin(AZIMUTH)*east+np.cos(AZIMUTH)*north)*factor,
            MOUTH_Y+(-np.cos(AZIMUTH)*east+np.sin(AZIMUTH)*north)*factor)
