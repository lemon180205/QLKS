"""
URL configuration for config project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/5.2/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path, re_path
from django.views.static import serve
from rest_framework_simplejwt.views import (
    TokenObtainPairView,
    TokenRefreshView,
)

admin.site.site_header = "An Nhiên Hotel | Quản trị"
admin.site.site_title = "Quản trị An Nhiên Hotel"
admin.site.index_title = "Bảng điều khiển"
admin.site.index_template = "rooms/admin/index.html"

urlpatterns = [
    path("admin/", admin.site.urls),
    path("tai-khoan/", include("accounts.urls")),
    path("api/auth/", include("accounts.api_urls")),
    path("api/admin/auth/", include("accounts.admin_auth_urls")),
    path("api/admin/", include("rooms.admin_api_urls")),
    path("api/", include("rooms.api_urls")),
    path(
        "api/auth/token/",
        TokenObtainPairView.as_view(),
        name="token_obtain_pair",
    ),
    path(
        "api/auth/token/refresh/",
        TokenRefreshView.as_view(),
        name="token_refresh",
    ),
]

if settings.DEBUG:
    urlpatterns += static(
        settings.MEDIA_URL,
        document_root=settings.MEDIA_ROOT,
    )
else:
    urlpatterns += [
        re_path(
            r"^media/(?P<path>.*)$",
            serve,
            {"document_root": settings.MEDIA_ROOT},
        )
    ]

urlpatterns += [
    path(
        "",
        include(
            (
                "website.production_urls"
                if settings.SERVE_REACT_APP
                else "website.urls"
            )
        ),
    )
]