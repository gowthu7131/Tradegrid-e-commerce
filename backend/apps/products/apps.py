from django.apps import AppConfig


class ProductsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.products"
    verbose_name = "Catalog & Inventory"

    def ready(self) -> None:
        from . import signals  # noqa: F401
