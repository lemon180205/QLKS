from rest_framework import serializers
from .models import (
    BookingRequest,
    RoomType,
    RoomTypeIncludedService,
    Service,
    HotelAmenity,
    RoomTypeImage,
)
from .operations import get_booking_estimated_total

class IncludedServiceSerializer(serializers.ModelSerializer):
    service_name = serializers.CharField(
        source="service.name",
        read_only=True,
    )
    allowance_scope_display = serializers.CharField(
        source="get_allowance_scope_display",
        read_only=True,
    )

    class Meta:
        model = RoomTypeIncludedService
        fields = (
            "service",
            "service_name",
            "quantity",
            "allowance_scope",
            "allowance_scope_display",
        )
        read_only_fields = fields

class RoomTypeImageSerializer(serializers.ModelSerializer):
    class Meta:
        model = RoomTypeImage
        fields = (
            "id",
            "image",
            "caption",
            "sort_order",
        )
        read_only_fields = fields
class RoomTypeSerializer(serializers.ModelSerializer):
    tier_display = serializers.CharField(
        source="get_tier_display",
        read_only=True,
    )
    included_services = IncludedServiceSerializer(
        many=True,
        read_only=True,
    )
    gallery_images = RoomTypeImageSerializer(
        many=True,
        read_only=True,
    )
    class Meta:
        model = RoomType
        fields = (
            "id",
            "name",
            "tier",
            "tier_display",
            "capacity",
            "price_per_night",
            "description",
            "image",
            "included_services",
            "gallery_images",
        )
        read_only_fields = fields
class BookingSerializer(serializers.ModelSerializer):
    estimated_total = serializers.SerializerMethodField()
    reference_code = serializers.UUIDField(read_only=True)
    code = serializers.CharField(
        source="display_code",
        read_only=True,
    )

    room_type_name = serializers.CharField(
        source="room_type.name",
        read_only=True,
    )

    status_display = serializers.CharField(
        source="get_status_display",
        read_only=True,
    )

    payment_status_display = serializers.CharField(
        source="get_payment_status_display",
        read_only=True,
    )

    class Meta:
        model = BookingRequest

        fields = (
            "id",
            "reference_code",
            "code",
            "room_type",
            "room_type_name",
            "included_services_snapshot",
            "guest_name",
            "email",
            "phone",
            "check_in",
            "check_out",
            "guest_count",
            "nightly_rate",
            "total_price",
            "estimated_total",
            "status",
            "status_display",
            "payment_status",
            "payment_status_display",
            "created_at",
        )

        read_only_fields = fields

    def get_estimated_total(self, booking):
        return get_booking_estimated_total(booking)

class ServiceSerializer(serializers.ModelSerializer):
    category_display = serializers.CharField(
        source="get_category_display",
        read_only=True,
    )

    class Meta:
        model = Service

        fields = (
            "id",
            "name",
            "category",
            "category_display",
            "description",
            "price",
        )
        read_only_fields = fields

class HotelAmenitySerializer(serializers.ModelSerializer):
    category_display = serializers.CharField(
        source="get_category_display",
        read_only=True,
    )
    fee_policy_display = serializers.CharField(
        source="get_fee_policy_display",
        read_only=True,
    )

    class Meta:
        model = HotelAmenity
        fields = (
            "id",
            "name",
            "category",
            "category_display",
            "fee_policy",
            "fee_policy_display",
            "description",
            "linked_service",
            "is_featured",
            "sort_order",
        )
        read_only_fields = fields