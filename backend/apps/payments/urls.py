from django.urls import path

from .views import (
    CreateRazorpayOrderView,
    RazorpayWebhookView,
    SimulatePaymentSuccessView,
    VerifyRazorpayPaymentView,
)

app_name = "payments"

urlpatterns = [
    path("create-order/", CreateRazorpayOrderView.as_view(), name="create-order"),
    path("verify/", VerifyRazorpayPaymentView.as_view(), name="verify-payment"),
    path("webhook/", RazorpayWebhookView.as_view(), name="webhook"),
    path("simulate-success/", SimulatePaymentSuccessView.as_view(), name="simulate-success"),
]
