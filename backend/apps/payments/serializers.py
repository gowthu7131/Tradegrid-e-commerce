from rest_framework import serializers


class CreatePaymentOrderSerializer(serializers.Serializer):
    master_order_id = serializers.UUIDField()


class VerifyPaymentSerializer(serializers.Serializer):
    razorpay_order_id = serializers.CharField(max_length=100)
    razorpay_payment_id = serializers.CharField(max_length=100)
    razorpay_signature = serializers.CharField(max_length=255)


class SimulatePaymentSuccessSerializer(serializers.Serializer):
    master_order_id = serializers.UUIDField()
