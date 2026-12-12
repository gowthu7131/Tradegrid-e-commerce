from django.shortcuts import get_object_or_404
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import permissions, status
from rest_framework.exceptions import ValidationError
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.products.models import ProductVariant

from .models import Cart, CartItem
from .serializers import AddCartItemSerializer, MergeCartSerializer, UpdateCartItemSerializer
from .services import build_cart_payload, merge_guest_cart, parse_guest_token, resolve_cart


class CartDetailView(APIView):
    """Retrieve or clear the current user or guest cart with vendor splits and GST breakdown."""

    permission_classes = (permissions.AllowAny,)

    @extend_schema(responses={200: OpenApiTypes.OBJECT})
    def get(self, request: Request) -> Response:
        cart = resolve_cart(request, create=False)
        guest_token = request.headers.get("X-Guest-Cart-Token")
        return Response(build_cart_payload(cart, fallback_guest_token=guest_token), status=status.HTTP_200_OK)

    @extend_schema(responses={200: OpenApiTypes.OBJECT})
    def delete(self, request: Request) -> Response:
        cart = resolve_cart(request, create=False)
        if cart is not None:
            cart.items.all().delete()
            if cart.user_id is None:
                cart.delete()
                cart = None

        # Also delete any unmerged guest cart referenced by X-Guest-Cart-Token so
        # items cannot reappear after sign-out or cache invalidation.
        guest_uuid = parse_guest_token(request.headers.get("X-Guest-Cart-Token"))
        if guest_uuid is not None:
            Cart.objects.filter(guest_token=guest_uuid, user__isnull=True).delete()

        return Response(build_cart_payload(cart), status=status.HTTP_200_OK)


class CartItemAddView(APIView):
    """Adds a variant SKU to the active cart or increments its quantity up to available stock."""

    permission_classes = (permissions.AllowAny,)
    serializer_class = AddCartItemSerializer

    @extend_schema(request=AddCartItemSerializer, responses={200: OpenApiTypes.OBJECT})
    def post(self, request: Request) -> Response:
        serializer = AddCartItemSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        variant = get_object_or_404(
            ProductVariant.objects.select_related("product", "product__vendor"),
            id=serializer.validated_data["variant_id"],
            product__is_active=True,
            product__vendor__is_verified=True,
        )
        quantity = serializer.validated_data["quantity"]

        cart = resolve_cart(request, create=True)
        existing = CartItem.objects.filter(cart=cart, variant=variant).first()
        target_quantity = (existing.quantity if existing else 0) + quantity

        if target_quantity > variant.stock_quantity:
            raise ValidationError(
                {
                    "quantity": (
                        f"Requested quantity ({target_quantity}) exceeds available stock "
                        f"({variant.stock_quantity}) for SKU {variant.sku}."
                    )
                }
            )

        if existing:
            existing.quantity = target_quantity
            existing.save(update_fields=["quantity", "updated_at"])
        else:
            CartItem.objects.create(cart=cart, variant=variant, quantity=target_quantity)

        return Response(build_cart_payload(cart), status=status.HTTP_200_OK)


class CartItemDetailView(APIView):
    """Updates quantity (deleting when 0) or removes a cart item."""

    permission_classes = (permissions.AllowAny,)
    serializer_class = UpdateCartItemSerializer

    @extend_schema(request=UpdateCartItemSerializer, responses={200: OpenApiTypes.OBJECT})
    def patch(self, request: Request, item_id) -> Response:
        cart = resolve_cart(request, create=False)
        if cart is None:
            return Response({"detail": "Cart not found."}, status=status.HTTP_404_NOT_FOUND)

        item = get_object_or_404(
            CartItem.objects.select_related("variant", "variant__product"),
            id=item_id,
            cart=cart,
        )
        serializer = UpdateCartItemSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        quantity = serializer.validated_data["quantity"]

        if quantity == 0:
            item.delete()
        else:
            if quantity > item.variant.stock_quantity:
                raise ValidationError(
                    {
                        "quantity": (
                            f"Requested quantity ({quantity}) exceeds available stock "
                            f"({item.variant.stock_quantity}) for SKU {item.variant.sku}."
                        )
                    }
                )
            item.quantity = quantity
            item.save(update_fields=["quantity", "updated_at"])

        return Response(build_cart_payload(cart), status=status.HTTP_200_OK)

    @extend_schema(responses={200: OpenApiTypes.OBJECT})
    def delete(self, request: Request, item_id) -> Response:
        cart = resolve_cart(request, create=False)
        if cart is None:
            return Response({"detail": "Cart not found."}, status=status.HTTP_404_NOT_FOUND)

        item = get_object_or_404(CartItem, id=item_id, cart=cart)
        item.delete()
        return Response(build_cart_payload(cart), status=status.HTTP_200_OK)


class CartMergeView(APIView):
    """Merges a guest UUID cart into the authenticated user's cart respecting stock limits."""

    permission_classes = (permissions.IsAuthenticated,)
    serializer_class = MergeCartSerializer

    @extend_schema(request=MergeCartSerializer, responses={200: OpenApiTypes.OBJECT})
    def post(self, request: Request) -> Response:
        serializer = MergeCartSerializer(data=request.data or {})
        serializer.is_valid(raise_exception=True)

        guest_token = serializer.validated_data.get("guest_token")
        if guest_token is None:
            guest_token = parse_guest_token(request.headers.get("X-Guest-Cart-Token"))
        merged_cart = merge_guest_cart(request.user, guest_token)
        return Response(build_cart_payload(merged_cart), status=status.HTTP_200_OK)
