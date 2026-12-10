import uuid

from rest_framework import serializers


class AddCartItemSerializer(serializers.Serializer):
    variant_id = serializers.UUIDField()
    quantity = serializers.IntegerField(min_value=1, default=1)


class UpdateCartItemSerializer(serializers.Serializer):
    quantity = serializers.IntegerField(min_value=0)


class MergeCartSerializer(serializers.Serializer):
    guest_token = serializers.CharField(
        required=False, allow_blank=True, allow_null=True, default=None
    )

    def validate_guest_token(self, value: str | None) -> uuid.UUID | None:
        if not value or str(value).strip().lower() in {"", "null", "none", "undefined"}:
            return None
        try:
            return uuid.UUID(str(value).strip())
        except ValueError as exc:
            raise serializers.ValidationError("Invalid guest_token UUID format.") from exc
