from django.contrib import admin

from .models import MasterOrder, OrderItem, SubOrder


class SubOrderInline(admin.TabularInline):
    model = SubOrder
    extra = 0
    readonly_fields = ("sub_order_number", "vendor", "subtotal_amount", "gst_amount", "total_amount", "status")


class OrderItemInline(admin.TabularInline):
    model = OrderItem
    extra = 0


@admin.register(MasterOrder)
class MasterOrderAdmin(admin.ModelAdmin):
    list_display = ("order_number", "customer", "total_amount", "payment_status", "created_at")
    list_filter = ("payment_status", "created_at")
    search_fields = ("order_number", "customer__email")
    inlines = (SubOrderInline,)


@admin.register(SubOrder)
class SubOrderAdmin(admin.ModelAdmin):
    list_display = ("sub_order_number", "master_order", "vendor", "total_amount", "status", "tracking_id")
    list_filter = ("status", "vendor")
    search_fields = ("sub_order_number", "master_order__order_number", "tracking_id")
    inlines = (OrderItemInline,)
