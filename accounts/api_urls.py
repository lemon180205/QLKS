from django.urls import path

from .api_views import CurrentUserAPIView, RegisterAPIView
from .session_api import (
    CsrfTokenAPIView,
    SessionLoginAPIView,
    SessionRefreshAPIView,
    SessionLogoutAPIView,
)

app_name = "accounts_api"

urlpatterns = [
    path("csrf/", CsrfTokenAPIView.as_view(), name="csrf"),
    path("session/login/", SessionLoginAPIView.as_view(), name="session_login"),
    path("session/refresh/", SessionRefreshAPIView.as_view(), name="session_refresh"),
    path("session/logout/", SessionLogoutAPIView.as_view(), name="session_logout"),

    path(
        "me/",
        CurrentUserAPIView.as_view(),
        name="current-user",
    ),
    path(
        "register/",
        RegisterAPIView.as_view(),
        name="register",
    ),
]