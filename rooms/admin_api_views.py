import re
from decimal import Decimal, InvalidOperation
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.db.models import Case, IntegerField, Prefetch, Q, Value, When
from django.db.models.deletion import ProtectedError
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, serializers, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from datetime import timedelta
from .room_map import build_room_map
from .packages import build_included_services_snapshot

from .allocation import find_available_room, get_room_assignment_conflicts
from .models import (
    BookingCounterPayment,
    BookingRequest,
    BookingServiceUsage,
    Room,
    RoomType,
    Service,
    RoomTypeIncludedService,
    HotelAmenity,
    RoomTypeImage,
)
from .operations import (
    check_in_booking,
    check_out_booking,
    finish_room_cleaning,
    get_checkout_summary,
    get_booking_estimated_total,
    sync_booking_payment_status,
)
from .reporting import build_monthly_revenue_report
from .availability import (
    get_available_room_count,
    get_reserving_bookings,
)
from website.notifications import send_booking_email


class StaffModelPermission(BasePermission):
    permission_map = {
        "GET": "view",
        "HEAD": "view",
        "OPTIONS": "view",
        "POST": "add",
        "PUT": "change",
        "PATCH": "change",
        "DELETE": "delete",
    }

    def has_permission(self, request, view):
        user = request.user
        if not user.is_authenticated or not user.is_staff:
            return False
        model = getattr(view, "model", None)
        action = self.permission_map.get(request.method)
        if model is None or action is None:
            return True
        return user.has_perm(
            f"{model._meta.app_label}.{action}_{model._meta.model_name}"
        )


class AdminAPIView(APIView):
    permission_classes = [IsAuthenticated, StaffModelPermission]

    def require_permission(self, request, action, model):
        if not request.user.has_perm(
            f"{model._meta.app_label}.{action}_{model._meta.model_name}"
        ):
            raise PermissionDenied("Bạn không có quyền thực hiện thao tác này.")

class AdminIncludedServiceSerializer(serializers.ModelSerializer):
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
            "id",
            "service",
            "service_name",
            "quantity",
            "allowance_scope",
            "allowance_scope_display",
        )
        read_only_fields = fields
class AdminRoomTypeSerializer(serializers.ModelSerializer):
    tier_display = serializers.CharField(source="get_tier_display", read_only=True)
    included_services = AdminIncludedServiceSerializer(
        many=True,
        read_only=True,
    )
    class Meta:
        model = RoomType
        fields = (
            "id", "name", "tier", "tier_display", "capacity",
            "price_per_night", "description", "image",
            "included_services",
        )

class ProtectedDeleteAPIViewMixin:
    def perform_destroy(self, instance):
        try:
            instance.delete()
        except ProtectedError as exc:
            raise ValidationError({
                "detail": (
                    "Không thể xóa vì dữ liệu này đang được đơn đặt phòng "
                    "hoặc cấu hình khác sử dụng. Hãy ngừng phục vụ thay vì xóa."
                )
            }) from exc


class AdminRoomSerializer(serializers.ModelSerializer):
    room_type_name = serializers.CharField(source="room_type.name", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = Room
        fields = (
            "id", "number", "room_type", "room_type_name", "floor",
            "status", "status_display",
        )

    def validate(self, attrs):
        attrs = super().validate(attrs)
        if (
            self.instance
            and "room_type" in attrs
            and attrs["room_type"].pk != self.instance.room_type_id
        ):
            today = timezone.localdate()
            has_reservations = BookingRequest.objects.filter(
                assigned_room=self.instance,
            ).filter(
                Q(status=BookingRequest.Status.CHECKED_IN)
                | Q(
                    status__in=(
                        BookingRequest.Status.PENDING,
                        BookingRequest.Status.CONFIRMED,
                    ),
                    check_out__gt=today,
                )
            ).exists()
            if has_reservations:
                raise serializers.ValidationError({
                    "room_type": (
                        "Không thể đổi loại phòng khi phòng đang có khách "
                        "hoặc đã được gán cho đơn đặt phòng sắp tới."
                    )
                })
        return attrs


class AdminServiceSerializer(serializers.ModelSerializer):
    category_display = serializers.CharField(
        source="get_category_display",
        read_only=True,
    )

    class Meta:
        model = Service
        fields = (
            "id", "name", "category", "category_display",
            "description", "price", "is_available",
        )

    def validate_is_available(self, is_available):
        if (
            not is_available
            and self.instance
            and self.instance.included_in_room_types.exists()
        ):
            raise serializers.ValidationError(
                "Hãy gỡ dịch vụ khỏi các gói phòng trước khi ngừng phục vụ."
            )
        return is_available


class AdminBookingSerializer(serializers.ModelSerializer):
    estimated_total = serializers.SerializerMethodField()
    code = serializers.CharField(source="display_code", read_only=True)
    room_type_name = serializers.CharField(source="room_type.name", read_only=True)
    assigned_room_number = serializers.CharField(
        source="assigned_room.number",
        read_only=True,
        allow_null=True,
    )
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    payment_status_display = serializers.CharField(
        source="get_payment_status_display",
        read_only=True,
    )
    channel_display = serializers.CharField(source="get_channel_display", read_only=True)

    class Meta:
        model = BookingRequest
        fields = (
            "id", "code", "room_type", "room_type_name", "assigned_room",
            "assigned_room_number", "guest_name", "email", "phone", "check_in",
            "check_out", "guest_count", "nightly_rate", "total_price",
            "estimated_total", "status",
            "status_display", "payment_status", "payment_status_display",
            "channel", "channel_display", "created_at","included_services_snapshot",
        )
        read_only_fields = ("included_services_snapshot",)

    def get_estimated_total(self, booking):
        return get_booking_estimated_total(booking)


class AdminBookingCreateSerializer(serializers.Serializer):
    room_type = serializers.PrimaryKeyRelatedField(queryset=RoomType.objects.all())
    guest_name = serializers.CharField(max_length=120)
    email = serializers.EmailField(required=False, allow_blank=True)
    phone = serializers.CharField(max_length=20)
    check_in = serializers.DateField()
    check_out = serializers.DateField()
    guest_count = serializers.IntegerField(min_value=1)

    def validate(self, attrs):
        if attrs["check_in"] < timezone.localdate():
            raise serializers.ValidationError({
                "check_in": "Ngày nhận phòng không thể ở quá khứ."
            })
        if attrs["check_out"] <= attrs["check_in"]:
            raise serializers.ValidationError({
                "check_out": "Ngày trả phòng phải sau ngày nhận phòng."
            })
        if attrs["guest_count"] > attrs["room_type"].capacity:
            raise serializers.ValidationError({
                "guest_count": f"Loại phòng này tối đa {attrs['room_type'].capacity} khách."
            })
        return attrs


class AdminServiceUsageSerializer(serializers.ModelSerializer):
    service_name = serializers.CharField(source="service.name", read_only=True)
    total = serializers.SerializerMethodField()

    source_display = serializers.CharField(
        source="get_source_display",
        read_only=True,
    )
    class Meta:
        model = BookingServiceUsage
        fields = ("id", "service", "service_name", "quantity", "unit_price", "total", "used_at","source","source_display",)
        read_only_fields = ("unit_price", "used_at","source")

    def get_total(self, usage):
        return usage.unit_price * usage.quantity

    def create(self, validated_data):
        validated_data["unit_price"] = validated_data["service"].price
        return super().create(validated_data)

class AdminRoomTypeListAPIView(generics.ListCreateAPIView):
    model = RoomType
    queryset = RoomType.objects.prefetch_related(
        Prefetch(
            "included_services",
            queryset=RoomTypeIncludedService.objects.select_related(
                "service"
            ).order_by("pk"),
        ),
    )
    serializer_class = AdminRoomTypeSerializer
    permission_classes = [IsAuthenticated, StaffModelPermission]


class AdminRoomTypeDetailAPIView(
    ProtectedDeleteAPIViewMixin,
    generics.RetrieveUpdateDestroyAPIView,
):
    model = RoomType
    queryset = RoomType.objects.prefetch_related(
        Prefetch(
            "included_services",
            queryset=RoomTypeIncludedService.objects.select_related(
                "service"
            ).order_by("pk"),
        ),
    )
    serializer_class = AdminRoomTypeSerializer
    permission_classes = [IsAuthenticated, StaffModelPermission]


class AdminRoomListAPIView(generics.ListCreateAPIView):
    model = Room
    queryset = Room.objects.select_related("room_type").all()
    serializer_class = AdminRoomSerializer
    permission_classes = [IsAuthenticated, StaffModelPermission]


class AdminRoomDetailAPIView(
    ProtectedDeleteAPIViewMixin,
    generics.RetrieveUpdateDestroyAPIView,
):
    model = Room
    queryset = Room.objects.select_related("room_type").all()
    serializer_class = AdminRoomSerializer
    permission_classes = [IsAuthenticated, StaffModelPermission]


class AdminServiceListAPIView(generics.ListCreateAPIView):
    model = Service
    queryset = Service.objects.all()
    serializer_class = AdminServiceSerializer
    permission_classes = [IsAuthenticated, StaffModelPermission]


class AdminServiceDetailAPIView(
    ProtectedDeleteAPIViewMixin,
    generics.RetrieveUpdateDestroyAPIView,
):
    model = Service
    queryset = Service.objects.all()
    serializer_class = AdminServiceSerializer
    permission_classes = [IsAuthenticated, StaffModelPermission]


class AdminStaffProfileAPIView(AdminAPIView):
    def get(self, request):
        user = request.user
        if not user.is_staff:
            raise PermissionDenied("Tài khoản không có quyền nhân viên.")
        models = (Room, RoomType, Service, BookingRequest, HotelAmenity)
        permissions = {
            f"{model._meta.model_name}_{action}": user.has_perm(
                f"{model._meta.app_label}.{action}_{model._meta.model_name}"
            )
            for model in models
            for action in ("view", "add", "change", "delete")
        }
        return Response({
            "id": user.pk,
            "username": user.get_username(),
            "first_name": user.first_name,
            "last_name": user.last_name,
            "is_superuser": user.is_superuser,
            "permissions": permissions,
        })


class AdminDashboardAPIView(AdminAPIView):
    def get(self, request):
        self.require_permission(request, "view", BookingRequest)
        self.require_permission(request, "view", Room)
        today = timezone.localdate()
        room_map = build_room_map()
        room_counts = {
            item["state"]: item["count"]
            for item in room_map["legend"]
        }
        bookings = BookingRequest.objects.all()
        return Response({
            "room_count": Room.objects.count(),
            "ready_rooms": room_counts["available"],
            "cleaning_rooms": room_counts["cleaning"],
            "maintenance_rooms": room_counts["maintenance"],
            "occupied_rooms": room_counts["occupied"],
            "reserved_rooms": room_counts["reserved"],
            "today_checkins": bookings.filter(
                check_in=today,
                status=BookingRequest.Status.CONFIRMED,
            ).count(),
            "today_checkouts": bookings.filter(
                check_out=today,
                status=BookingRequest.Status.CHECKED_IN,
            ).count(),
            "pending_bookings": bookings.filter(
                status=BookingRequest.Status.PENDING,
            ).count(),
            "recent_bookings": AdminBookingSerializer(
                bookings.select_related("room_type", "assigned_room")
                .prefetch_related("service_usages")
                .order_by("-created_at")[:8],
                many=True,
            ).data,
        })


class AdminBookingListAPIView(AdminAPIView):
    model = BookingRequest

    def post(self, request):
        serializer = AdminBookingCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        values = serializer.validated_data
        with transaction.atomic():
            room_type = RoomType.objects.select_for_update().get(
                pk=values["room_type"].pk,
            )
            available_count = get_available_room_count(
                room_type,
                values["check_in"],
                values["check_out"],
            )
            if available_count < 1:
                raise ValidationError({
                    "detail": "Không còn phòng trống cho khoảng ngày đã chọn."
                })
            nights = (values["check_out"] - values["check_in"]).days
            booking = BookingRequest.objects.create(
                room_type=room_type,
                guest_name=values["guest_name"],
                email=values.get("email", ""),
                phone=values["phone"],
                check_in=values["check_in"],
                check_out=values["check_out"],
                guest_count=values["guest_count"],
                nightly_rate=room_type.price_per_night,
                total_price=room_type.price_per_night * nights,
                status=BookingRequest.Status.PENDING,
                payment_status=BookingRequest.PaymentStatus.UNPAID,
                channel=BookingRequest.Channel.STAFF,
                created_by=request.user,
                included_services_snapshot=(
                    build_included_services_snapshot(
                        room_type=room_type,
                        check_in=values["check_in"],
                        check_out=values["check_out"],
                        guest_count=values["guest_count"],
                    )
                ),
            )
        email_sent = send_booking_email(
            booking,
            "Khách sạn đã tạo đặt phòng cho bạn",
            (
                f"Xin chào {booking.guest_name},\n\n"
                f"Mã đặt phòng: {booking.display_code}\n"
                f"Loại phòng: {booking.room_type}\n"
                f"Thời gian: {booking.check_in} - {booking.check_out}\n"
                f"Trạng thái: {booking.get_status_display()}\n"
                "Tổng tiền dự kiến: "
                f"{get_booking_estimated_total(booking):,.0f} VNĐ."
            ),
        )
        return Response(
            {
                "booking": AdminBookingSerializer(booking).data,
                "email_sent": email_sent,
            },
            status=status.HTTP_201_CREATED,
        )

    def get(self, request):
        self.require_permission(request, "view", BookingRequest)
        bookings = BookingRequest.objects.select_related(
            "room_type", "assigned_room",
        ).prefetch_related("service_usages")
        active_only = request.query_params.get("scope") == "active"

        if active_only:
            bookings = bookings.filter(
                status__in=(
                    BookingRequest.Status.CHECKED_IN,
                    BookingRequest.Status.CONFIRMED,
                    BookingRequest.Status.PENDING,
                )
            )
        status_filter = request.query_params.get("status")
        search = request.query_params.get("search", "").strip()
        if status_filter:
            bookings = bookings.filter(status=status_filter)
        if search:
            search_query = (
                Q(assigned_room__number__iexact=search)
                | Q(guest_name__icontains=search)
                | Q(email__icontains=search)
                | Q(phone__icontains=search)
                | Q(reference_code__icontains=search)
            )
            match = re.fullmatch(r"([A-Z]+)([0-9]{1,18})", search.upper())
            if match:
                booking_id = int(match.group(2))
                candidate = BookingRequest.objects.select_related(
                    "room_type",
                ).filter(pk=booking_id).first()
                if candidate and candidate.display_code == search.upper():
                    search_query |= Q(pk=booking_id)
            bookings = bookings.filter(search_query)
        if active_only:
            bookings = bookings.annotate(
                search_priority=Case(
                    When(
                        status=BookingRequest.Status.CHECKED_IN,
                        then=Value(0),
                    ),
                    When(
                        status=BookingRequest.Status.CONFIRMED,
                        then=Value(1),
                    ),
                    default=Value(2),
                    output_field=IntegerField(),
                )
            ).order_by("search_priority", "-created_at", "-pk")
        else:
            bookings = bookings.order_by("-created_at", "-pk")

        return Response(
            AdminBookingSerializer(bookings[:250], many=True).data
        )


class AdminBookingDetailAPIView(AdminAPIView):
    model = BookingRequest

    def get(self, request, pk):
        self.require_permission(request, "view", BookingRequest)
        booking = get_object_or_404(
            BookingRequest.objects.select_related("room_type", "assigned_room"),
            pk=pk,
        )
        summary = get_checkout_summary(booking)
        usages = AdminServiceUsageSerializer(
            booking.service_usages.select_related("service").all(),
            many=True,
        ).data
        return Response({
            "booking": AdminBookingSerializer(booking).data,
            "service_usages": usages,
            "checkout": summary,
            "rooms": AdminRoomSerializer(
                Room.objects.filter(room_type=booking.room_type)
                .order_by("floor", "number"),
                many=True,
            ).data,
            "available_services": AdminServiceSerializer(
                Service.objects.filter(is_available=True),
                many=True,
            ).data,
        })


class AdminBookingActionAPIView(AdminAPIView):
    def post(self, request, pk):
        self.require_permission(request, "change", BookingRequest)
        action = request.data.get("action")
        if action == "check_in":
            try:
                booking = check_in_booking(pk)
            except (BookingRequest.DoesNotExist, DjangoValidationError) as exc:
                messages = exc.messages if isinstance(exc, DjangoValidationError) else [str(exc)]
                raise ValidationError({"detail": messages})
        elif action == "check_out":
            try:
                expected_amount = Decimal(str(request.data.get("expected_amount")))
            except (InvalidOperation, TypeError, ValueError):
                raise ValidationError({"expected_amount": "Số tiền xác nhận không hợp lệ."})
            try:
                booking = check_out_booking(
                    pk,
                    payment_method=request.data.get("payment_method") or None,
                    expected_amount=expected_amount,
                    received_by=request.user,
                )
            except (BookingRequest.DoesNotExist, DjangoValidationError) as exc:
                messages = exc.messages if isinstance(exc, DjangoValidationError) else [str(exc)]
                raise ValidationError({"detail": messages})
        elif action in ("confirm", "cancel"):
            with transaction.atomic():
                booking = get_object_or_404(
                    BookingRequest.objects.select_for_update().select_related("room_type"),
                    pk=pk,
                )
                if action == "confirm":
                    if booking.status != BookingRequest.Status.PENDING:
                        raise ValidationError({"detail": "Chỉ xác nhận đơn đang chờ."})
                    if not booking.assigned_room_id:
                        room = find_available_room(
                            booking.room_type,
                            booking.check_in,
                            booking.check_out,
                            booking_id=booking.pk,
                        )
                        if room is None:
                            raise ValidationError({"detail": "Không tìm được phòng trống phù hợp."})
                        booking.assigned_room = room
                    else:
                        room = get_object_or_404(
                            Room.objects.select_for_update(),
                            pk=booking.assigned_room_id,
                        )
                        if room.room_type_id != booking.room_type_id:
                            raise ValidationError({"detail": "Phòng được gán không đúng loại phòng."})
                        if room.status == Room.Status.MAINTENANCE:
                            raise ValidationError({"detail": "Không thể xác nhận phòng đang bảo trì."})
                        conflict = get_room_assignment_conflicts(
                            room.pk,
                            booking.check_in,
                            booking.check_out,
                            booking_id=booking.pk,
                        ).exists()
                        if conflict:
                            raise ValidationError({"detail": "Phòng đã được gán trong khoảng ngày này."})
                    booking.status = BookingRequest.Status.CONFIRMED
                else:
                    if booking.status not in (
                        BookingRequest.Status.PENDING,
                        BookingRequest.Status.CONFIRMED,
                    ):
                        raise ValidationError({"detail": "Không thể hủy đơn ở trạng thái này."})
                    if (
                        booking.payment_status in (
                            BookingRequest.PaymentStatus.PENDING,
                            BookingRequest.PaymentStatus.PARTIAL,
                            BookingRequest.PaymentStatus.PAID,
                        )
                        or booking.payment_attempts.filter(status="pending").exists()
                    ):
                        raise ValidationError({"detail": "Đơn có thanh toán đang xử lý/đã trả; cần đối soát trước khi hủy."})
                    booking.status = BookingRequest.Status.CANCELLED
                booking.save(update_fields=("assigned_room", "status"))
        elif action == "assign_room":
            room_id = request.data.get("room_id")
            with transaction.atomic():
                booking = get_object_or_404(
                    BookingRequest.objects.select_for_update(),
                    pk=pk,
                )
                if booking.status in (
                    BookingRequest.Status.CHECKED_IN,
                    BookingRequest.Status.CHECKED_OUT,
                ):
                    raise ValidationError({"detail": "Không thể đổi phòng cho đơn đã nhận/trả phòng."})
                room = get_object_or_404(
                    Room.objects.select_for_update(),
                    pk=room_id,
                    room_type_id=booking.room_type_id,
                )
                if room.status == Room.Status.MAINTENANCE:
                    raise ValidationError({"detail": "Không thể gán phòng đang bảo trì."})
                conflict = get_room_assignment_conflicts(
                    room.pk,
                    booking.check_in,
                    booking.check_out,
                    booking_id=booking.pk,
                ).exists()
                if conflict:
                    raise ValidationError({"detail": "Phòng đã được gán trong khoảng ngày này."})
                booking.assigned_room = room
                booking.save(update_fields=("assigned_room",))
        else:
            raise ValidationError({"action": "Thao tác không được hỗ trợ."})
        booking.refresh_from_db()
        return Response(AdminBookingSerializer(booking).data)


class AdminServiceUsageListAPIView(AdminAPIView):
    def post(self, request, pk):
        self.require_permission(request, "change", BookingRequest)
        serializer = AdminServiceUsageSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        with transaction.atomic():
            booking = get_object_or_404(
                BookingRequest.objects.select_for_update(),
                pk=pk,
            )
            if booking.status != BookingRequest.Status.CHECKED_IN:
                raise ValidationError({
                    "detail": "Chỉ ghi nhận dịch vụ khi khách đang lưu trú."
                })
            service = serializer.validated_data["service"]
            if not service.is_available:
                raise ValidationError({
                    "service": "Dịch vụ hiện không còn phục vụ."
                })
            usage = serializer.save(booking=booking)
            sync_booking_payment_status(booking)
        return Response(
            AdminServiceUsageSerializer(usage).data,
            status=status.HTTP_201_CREATED,
        )


class AdminRoomActionAPIView(AdminAPIView):
    def post(self, request, pk):
        self.require_permission(request, "change", Room)
        if request.data.get("action") != "finish_cleaning":
            raise ValidationError({"action": "Thao tác không được hỗ trợ."})
        try:
            room = finish_room_cleaning(pk)
        except (Room.DoesNotExist, DjangoValidationError) as exc:
            messages = exc.messages if isinstance(exc, DjangoValidationError) else [str(exc)]
            raise ValidationError({"detail": messages})
        return Response(AdminRoomSerializer(room).data)


class AdminMonthlyRevenueAPIView(AdminAPIView):
    model = BookingRequest

    def get(self, request):
        self.require_permission(request, "view", BookingRequest)
        today = timezone.localdate()
        try:
            year = int(request.query_params.get("year", today.year))
            month = int(request.query_params.get("month", today.month))
            if not 2000 <= year <= 9998 or not 1 <= month <= 12:
                raise ValueError
        except (TypeError, ValueError):
            raise ValidationError({"detail": "Tháng hoặc năm không hợp lệ."})

        report = build_monthly_revenue_report(year, month)
        failed = [{
            "booking_code": payment.booking.display_code,
            "guest_name": payment.booking.guest_name,
            "amount": payment.amount,
            "created_at": payment.created_at,
            "failed_at": payment.failed_at,
        } for payment in report["failed_transactions"]]
        unpaid = [{
            "booking_code": item["booking"].display_code,
            "guest_name": item["booking"].guest_name,
            "check_in": item["booking"].check_in,
            "amount_due": item["amount_due"],
        } for item in report["unpaid_bookings"][:100]]
        return Response({
            "year": year,
            "month": month,
            "room_revenue": report["room_revenue"],
            "service_revenue": report["service_revenue"],
            "total_revenue": report["total_revenue"],
            "momo_revenue": report["momo_revenue"],
            "counter_revenue": report["counter_revenue"],
            "failed_transactions": failed,
            "unpaid_bookings": unpaid,
        })
class AdminServiceUsageDetailAPIView(AdminAPIView):
    def patch(self, request, pk, usage_pk):
        return self.update_usage(request, pk, usage_pk)

    def delete(self, request, pk, usage_pk):
        return self.update_usage(
            request, pk, usage_pk, delete=True,
        )

    def update_usage(self, request, pk, usage_pk, delete=False):
        self.require_permission(request, "change", BookingRequest)

        with transaction.atomic():
            booking = get_object_or_404(
                BookingRequest.objects.select_for_update(),
                pk=pk,
            )

            if booking.status != BookingRequest.Status.CHECKED_IN:
                raise ValidationError({
                    "detail": (
                        "Chỉ được sửa hoặc xóa dịch vụ "
                        "khi khách đang lưu trú."
                    )
                })

            summary = get_checkout_summary(booking)

            if (
                summary["has_pending_momo"]
                or booking.payment_status
                == BookingRequest.PaymentStatus.PENDING
            ):
                raise ValidationError({
                    "detail": (
                        "Đang xử lý thanh toán. "
                        "Vui lòng chờ giao dịch hoàn tất."
                    )
                })

            usage = get_object_or_404(
                BookingServiceUsage.objects.select_for_update(),
                pk=usage_pk,
                booking=booking,
            )

            if delete:
                usage.delete()
            else:
                quantity = serializers.IntegerField(
                    min_value=1,
                ).run_validation(
                    request.data.get("quantity")
                )

                usage.quantity = quantity
                usage.save(update_fields=("quantity",))

            updated_summary = get_checkout_summary(booking)

            if (
                updated_summary["paid_total"]
                > updated_summary["total"]
            ):
                raise ValidationError({
                    "detail": (
                        "Thay đổi làm tổng hóa đơn thấp hơn "
                        "số tiền đã thu. Cần đối soát hoàn tiền."
                    )
                })

            sync_booking_payment_status(booking)

        return Response({
            "detail": (
                "Đã xóa dịch vụ."
                if delete
                else "Đã cập nhật số lượng."
            )
        })
class AdminRoomMapAPIView(AdminAPIView):
    def get(self, request):
        self.require_permission(request, "view", Room)
        self.require_permission(request, "view", BookingRequest)

        room_map = build_room_map()
        today = room_map["today"]

        active_bookings = (
            get_reserving_bookings(
                today,
                today + timedelta(days=1),
            )
            .exclude(assigned_room_id=None)
            .select_related("room_type")
            .order_by("check_in", "pk")
        )

        bookings_by_room = {}

        for booking in active_bookings:
            bookings_by_room.setdefault(
                booking.assigned_room_id, []
            ).append({
                "id": booking.pk,
                "code": booking.display_code,
                "status": booking.status,
                "status_display": booking.get_status_display(),
            })

        floors = []

        for floor, items in sorted(room_map["floors"].items()):
            rooms = []

            for item in items:
                room = item["room"]

                rooms.append({
                    "id": room.pk,
                    "number": room.number,
                    "room_type_name": room.room_type.name,
                    "state": item["state"],
                    "label": item["label"],
                    "warning": item["warning"],
                    "bookings": bookings_by_room.get(room.pk, []),
                })

            floors.append({
                "floor": floor,
                "rooms": rooms,
            })

        return Response({
            "today": today,
            "floors": floors,
            "legend": room_map["legend"],
            "unassigned_count": room_map["unassigned_count"],
            "total_rooms": room_map["total_rooms"],
        })
class IncludedServiceInputSerializer(serializers.Serializer):
    service = serializers.PrimaryKeyRelatedField(
        queryset=Service.objects.filter(is_available=True),
    )
    quantity = serializers.IntegerField(
        min_value=1,
        max_value=2147483647,
    )
    allowance_scope = serializers.ChoiceField(
        choices=RoomTypeIncludedService.AllowanceScope.choices,
    )


class AdminRoomTypeIncludedServicesAPIView(AdminAPIView):
    def put(self, request, pk):
        self.require_permission(request, "change", RoomType)

        serializer = IncludedServiceInputSerializer(
            data=request.data,
            many=True,
        )
        serializer.is_valid(raise_exception=True)

        items = serializer.validated_data
        service_ids = [item["service"].pk for item in items]

        if len(service_ids) != len(set(service_ids)):
            raise ValidationError({
                "detail": (
                    "Mỗi dịch vụ chỉ được thêm một lần "
                    "trong cùng loại phòng."
                )
            })

        with transaction.atomic():
            room_type = get_object_or_404(
                RoomType.objects.select_for_update(),
                pk=pk,
            )

            room_type.included_services.all().delete()

            RoomTypeIncludedService.objects.bulk_create([
                RoomTypeIncludedService(
                    room_type=room_type,
                    service=item["service"],
                    quantity=item["quantity"],
                    allowance_scope=item["allowance_scope"],
                )
                for item in items
            ])

            result = AdminIncludedServiceSerializer(
                room_type.included_services.select_related(
                    "service"
                ).order_by("pk"),
                many=True,
            ).data

        return Response(result)
class AdminHotelAmenitySerializer(serializers.ModelSerializer):
    category_display = serializers.CharField(
        source="get_category_display",
        read_only=True,
    )
    fee_policy_display = serializers.CharField(
        source="get_fee_policy_display",
        read_only=True,
    )
    linked_service_name = serializers.CharField(
        source="linked_service.name",
        read_only=True,
        allow_null=True,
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
            "linked_service_name",
            "is_featured",
            "is_available",
            "sort_order",
        )

    def validate(self, attrs):
        linked_service = attrs.get(
            "linked_service",
            self.instance.linked_service if self.instance else None,
        )
        fee_policy = attrs.get(
            "fee_policy",
            (
                self.instance.fee_policy
                if self.instance
                else HotelAmenity.FeePolicy.CONDITIONAL
            ),
        )

        if (
            linked_service
            and fee_policy == HotelAmenity.FeePolicy.FREE
        ):
            raise serializers.ValidationError({
                "fee_policy": (
                    "Tiện nghi liên kết dịch vụ tính phí không nên "
                    "ghi miễn phí. Hãy chọn Có phụ phí hoặc "
                    "Theo điều kiện áp dụng."
                )
            })

        return attrs


class AdminHotelAmenityListAPIView(generics.ListCreateAPIView):
    model = HotelAmenity
    queryset = HotelAmenity.objects.select_related(
        "linked_service"
    ).all()
    serializer_class = AdminHotelAmenitySerializer
    permission_classes = [IsAuthenticated, StaffModelPermission]


class AdminHotelAmenityDetailAPIView(
    generics.RetrieveUpdateDestroyAPIView
):
    model = HotelAmenity
    queryset = HotelAmenity.objects.select_related(
        "linked_service"
    ).all()
    serializer_class = AdminHotelAmenitySerializer
    permission_classes = [IsAuthenticated, StaffModelPermission]

class AdminRoomTypeImageSerializer(serializers.ModelSerializer):
    class Meta:
        model = RoomTypeImage
        fields = (
            "id",
            "image",
            "caption",
            "sort_order",
        )
        read_only_fields = ("id",)


class AdminRoomTypeImageListAPIView(AdminAPIView):
    def get(self, request, pk):
        self.require_permission(request, "view", RoomType)

        room_type = get_object_or_404(RoomType, pk=pk)

        return Response(
            AdminRoomTypeImageSerializer(
                room_type.gallery_images.all(),
                many=True,
                context={"request": request},
            ).data
        )

    def post(self, request, pk):
        self.require_permission(request, "change", RoomType)

        files = request.FILES.getlist("images")

        if not files:
            raise ValidationError({
                "images": "Hãy chọn ít nhất một ảnh."
            })

        # Kiểm tra toàn bộ ảnh trước khi lưu.
        image_serializers = []

        for image in files:
            serializer = AdminRoomTypeImageSerializer(
                data={"image": image},
                context={"request": request},
            )
            serializer.is_valid(raise_exception=True)
            image_serializers.append(serializer)

        with transaction.atomic():
            room_type = get_object_or_404(
                RoomType.objects.select_for_update(),
                pk=pk,
            )

            last_image = (
                room_type.gallery_images
                .order_by("-sort_order", "-pk")
                .first()
            )
            next_order = (
                last_image.sort_order + 1
                if last_image
                else 0
            )

            saved_images = []

            for index, serializer in enumerate(image_serializers):
                saved_images.append(
                    serializer.save(
                        room_type=room_type,
                        sort_order=next_order + index,
                    )
                )

        return Response(
            AdminRoomTypeImageSerializer(
                saved_images,
                many=True,
                context={"request": request},
            ).data,
            status=status.HTTP_201_CREATED,
        )
class AdminRoomTypeImageDetailAPIView(AdminAPIView):
    def patch(self, request, pk, image_pk):
        self.require_permission(request, "change", RoomType)

        if "image" in request.data:
            raise ValidationError({
                "image": (
                    "Muốn thay ảnh, hãy tải ảnh mới "
                    "rồi xóa ảnh cũ."
                )
            })

        with transaction.atomic():
            room_type = get_object_or_404(
                RoomType.objects.select_for_update(),
                pk=pk,
            )
            image = get_object_or_404(
                RoomTypeImage.objects.select_for_update(),
                pk=image_pk,
                room_type=room_type,
            )

            serializer = AdminRoomTypeImageSerializer(
                image,
                data=request.data,
                partial=True,
                context={"request": request},
            )
            serializer.is_valid(raise_exception=True)
            serializer.save()

        return Response(serializer.data)

    def delete(self, request, pk, image_pk):
        self.require_permission(request, "change", RoomType)

        with transaction.atomic():
            room_type = get_object_or_404(
                RoomType.objects.select_for_update(),
                pk=pk,
            )
            image = get_object_or_404(
                RoomTypeImage.objects.select_for_update(),
                pk=image_pk,
                room_type=room_type,
            )

            image.delete()

        return Response(status=status.HTTP_204_NO_CONTENT)