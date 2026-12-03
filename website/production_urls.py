from django.urls import path, re_path

from . import views
from .react_app import react_app

app_name = "website"

urlpatterns = [
    path(
        "thanh-toan/momo/<int:pk>/",
        views.initiate_momo_payment,
        name="initiate_momo_payment",
    ),
    path(
        "thanh-toan/momo/return/",
        views.momo_return,
        name="momo_return",
    ),
    path(
        "thanh-toan/momo/ipn/",
        views.momo_ipn,
        name="momo_ipn",
    ),
    path("", react_app, name="room_list"),
    re_path(
        r"^(?!(?:api|media|static)(?:/|$)|thanh-toan/momo/).*$",
        react_app,
        name="react-spa",
    ),
]
