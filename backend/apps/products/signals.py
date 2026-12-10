from django.db.models.signals import post_delete, post_save
from django.dispatch import receiver

from .cache import bump_catalog_cache_version
from .models import Category, Product, ProductImage, ProductVariant


@receiver([post_save, post_delete], sender=Category)
@receiver([post_save, post_delete], sender=Product)
@receiver([post_save, post_delete], sender=ProductVariant)
@receiver([post_save, post_delete], sender=ProductImage)
def invalidate_catalog_cache(**kwargs) -> None:
    bump_catalog_cache_version()
