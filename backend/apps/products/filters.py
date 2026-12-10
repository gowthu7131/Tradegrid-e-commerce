import django_filters
from django.db.models import Q

from .models import Category, Product


class ProductFilter(django_filters.FilterSet):
    """FilterSet supporting hierarchical category slugs, price range, vendor status, and stock."""

    category = django_filters.CharFilter(method="filter_by_category")
    min_price = django_filters.NumberFilter(method="filter_min_price")
    max_price = django_filters.NumberFilter(method="filter_max_price")
    verified_only = django_filters.BooleanFilter(method="filter_verified_only")
    in_stock = django_filters.BooleanFilter(method="filter_in_stock")
    vendor = django_filters.CharFilter(field_name="vendor__slug", lookup_expr="iexact")

    class Meta:
        model = Product
        fields = ("category", "min_price", "max_price", "verified_only", "in_stock", "vendor")

    def filter_min_price(self, queryset, name: str, value):
        return queryset.filter(variants__retail_price__gte=value).distinct()

    def filter_max_price(self, queryset, name: str, value):
        return queryset.filter(variants__retail_price__lte=value).distinct()

    def filter_by_category(self, queryset, name: str, value: str):
        category = Category.objects.filter(slug__iexact=value.strip(), is_active=True).first()
        if category is None:
            return queryset.none()
        descendant_ids = Category.get_descendant_ids(category.id)
        return queryset.filter(category_id__in=descendant_ids)

    def filter_verified_only(self, queryset, name: str, value: bool):
        if value is True:
            return queryset.filter(vendor__is_verified=True)
        return queryset

    def filter_in_stock(self, queryset, name: str, value: bool):
        if value is True:
            return queryset.filter(variants__stock_quantity__gt=0).distinct()
        if value is False:
            return queryset.filter(Q(variants__stock_quantity=0) | Q(variants__isnull=True)).distinct()
        return queryset
