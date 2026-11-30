from django.urls import path

from .api_views import (
    BookingCancelAPIView,
    BookingCreateAPIView,
    DemoPaymentAPIView,
    MyBookingListAPIView,
    MyBookingDetailAPIView,
    RoomTypeListAPIView,
    RoomTypeDetailAPIView,
    PublicBookingStatusAPIView,
    ServiceListAPIView,
    HotelAmenityListAPIView,
)

app_name = "rooms_api"

urlpatterns = [
    path(
        "services/",
        ServiceListAPIView.as_view(),
        name="service-list",
    ),
    
    path(
        "room-types/",
        RoomTypeListAPIView.as_view(),
        name="room-type-list",
    ),
    path(
        "bookings/",
        BookingCreateAPIView.as_view(),
        name="booking-create",
    ),
    path(
        "bookings/status/<uuid:reference_code>/",
        PublicBookingStatusAPIView.as_view(),
        name="public-booking-status",
    ),
        path(
        "bookings/mine/",
        MyBookingListAPIView.as_view(),
        name="my-bookings",
    ),
    path(
        "bookings/<int:pk>/",
        MyBookingDetailAPIView.as_view(),
        name="my-booking-detail",
    ),
    path(
        "bookings/<int:pk>/cancel/",
        BookingCancelAPIView.as_view(),
        name="booking-cancel",
    ),
    path(
        "bookings/<int:pk>/demo-payment/",
        DemoPaymentAPIView.as_view(),
        name="booking-demo-payment",
    ),
    path(
        "room-types/<int:pk>/",
        RoomTypeDetailAPIView.as_view(),
        name="room-type-detail",
    ),
    path(
        "amenities/",
        HotelAmenityListAPIView.as_view(),
        name="hotel-amenity-list",
    ),
]