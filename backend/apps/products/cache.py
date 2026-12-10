from django.core.cache import cache

CATALOG_CACHE_VERSION_KEY = "products:catalog_version"


def get_catalog_cache_version() -> int:
    version = cache.get(CATALOG_CACHE_VERSION_KEY)
    if version is None:
        cache.set(CATALOG_CACHE_VERSION_KEY, 1, timeout=None)
        return 1
    return int(version)


def bump_catalog_cache_version() -> int:
    try:
        return int(cache.incr(CATALOG_CACHE_VERSION_KEY))
    except ValueError:
        cache.set(CATALOG_CACHE_VERSION_KEY, 2, timeout=None)
        return 2
