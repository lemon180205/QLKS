from django.urls import path

from .admin_api_views import (
    AdminRoomTypeIncludedServicesAPIView,
    AdminBookingActionAPIView,
    AdminBookingDetailAPIView,
    AdminBookingListAPIView,
    AdminDashboardAPIView,
    AdminMonthlyRevenueAPIView,
    AdminRoomDetailAPIView,
    AdminRoomActionAPIView,
    AdminRoomListAPIView,
    AdminRoomTypeDetailAPIView,
    AdminRoomTypeListAPIView,
    AdminServiceDetailAPIView,
    AdminServiceListAPIView,
    AdminServiceUsageListAPIView,
    AdminStaffProfileAPIView,
    AdminServiceUsageDetailAPIView,
    AdminRoomMapAPIView,
    AdminHotelAmenityListAPIView,
    AdminHotelAmenityDetailAPIView,
    AdminRoomTypeImageListAPIView,
    AdminRoomTypeImageDetailAPIView,
)

urlpatterns = [
    path("me/", AdminStaffProfileAPIView.as_view(), name="admin-me"),
    path("dashboard/", AdminDashboardAPIView.as_view(), name="admin-dashboard"),
    path("bookings/", AdminBookingListAPIView.as_view(), name="admin-bookings"),
    path(
        "bookings/<int:pk>/",
        AdminBookingDetailAPIView.as_view(),
        name="admin-booking-detail",
    ),
    path(
        "bookings/<int:pk>/actions/",
        AdminBookingActionAPIView.as_view(),
        name="admin-booking-action",
    ),
    path(
        "bookings/<int:pk>/services/",
        AdminServiceUsageListAPIView.as_view(),
        name="admin-booking-services",
    ),
        path(
        "room-map/",
        AdminRoomMapAPIView.as_view(),
        name="admin-room-map",
    ),
    path("rooms/", AdminRoomListAPIView.as_view(), name="admin-rooms"),
    path(
        "rooms/<int:pk>/",
        AdminRoomDetailAPIView.as_view(),
        name="admin-room-detail",
    ),
    path(
        "rooms/<int:pk>/actions/",
        AdminRoomActionAPIView.as_view(),
        name="admin-room-action",
    ),
    path("room-types/", AdminRoomTypeListAPIView.as_view(), name="admin-room-types"),
    path(
        "room-types/<int:pk>/",
        AdminRoomTypeDetailAPIView.as_view(),
        name="admin-room-type-detail",
    ),
        path(
        "room-types/<int:pk>/included-services/",
        AdminRoomTypeIncludedServicesAPIView.as_view(),
        name="admin-room-type-included-services",
    ),
    path("services/", AdminServiceListAPIView.as_view(), name="admin-services"),
    path(
        "services/<int:pk>/",
        AdminServiceDetailAPIView.as_view(),
        name="admin-service-detail",
    ),
    path(
        "reports/monthly-revenue/",
        AdminMonthlyRevenueAPIView.as_view(),
        name="admin-monthly-revenue",
    ),
        path(
        "bookings/<int:pk>/services/<int:usage_pk>/",
        AdminServiceUsageDetailAPIView.as_view(),
        name="service-usage-detail",
    ),

    path(
        "amenities/",
        AdminHotelAmenityListAPIView.as_view(),
        name="admin-amenity-list",
    ),
    path(
        "amenities/<int:pk>/",
        AdminHotelAmenityDetailAPIView.as_view(),
        name="admin-amenity-detail",
    ),
    path(
        "room-types/<int:pk>/images/",
        AdminRoomTypeImageListAPIView.as_view(),
        name="admin-room-type-images",
    ),
    path(
        "room-types/<int:pk>/images/<int:image_pk>/",
        AdminRoomTypeImageDetailAPIView.as_view(),
        name="admin-room-type-image-detail",
    ),
]
