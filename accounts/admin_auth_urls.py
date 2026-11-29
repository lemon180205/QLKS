from django.urls import path

from .admin_auth_api import (
    StaffCsrfTokenAPIView,
    StaffSessionLoginAPIView,
    StaffSessionLogoutAPIView,
    StaffSessionRefreshAPIView,
)

urlpatterns = [
    path("csrf/", StaffCsrfTokenAPIView.as_view(), name="admin-csrf"),
    path("login/", StaffSessionLoginAPIView.as_view(), name="admin-login"),
    path("refresh/", StaffSessionRefreshAPIView.as_view(), name="admin-refresh"),
    path("logout/", StaffSessionLogoutAPIView.as_view(), name="admin-logout"),
]
