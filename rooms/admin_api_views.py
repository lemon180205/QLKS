import re
from decimal import Decimal, InvalidOperation

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, serializers, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .allocation import find_available_room, get_room_assignment_conflicts
from .models import (
    BookingCounterPayment,
    BookingRequest,
    BookingServiceUsage,
    Room,
    RoomType,
    Service,
)
from .operations import (
    check_in_booking,
    check_out_booking,
    finish_room_cleaning,
    get_checkout_summary,
    sync_booking_payment_status,
)
from .reporting import build_monthly_revenue_report
from .availability import get_available_room_count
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


class AdminRoomTypeSerializer(serializers.ModelSerializer):
    tier_display = serializers.CharField(source="get_tier_display", read_only=True)

    class Meta:
        model = RoomType
        fields = (
            "id", "name", "tier", "tier_display", "capacity",
            "price_per_night", "description", "image",
        )


class AdminRoomSerializer(serializers.ModelSerializer):
    room_type_name = serializers.CharField(source="room_type.name", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = Room
        fields = (
            "id", "number", "room_type", "room_type_name", "floor",
            "status", "status_display",
        )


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


class AdminBookingSerializer(serializers.ModelSerializer):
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
            "check_out", "guest_count", "nightly_rate", "total_price", "status",
            "status_display", "payment_status", "payment_status_display",
            "channel", "channel_display", "created_at",
        )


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

    class Meta:
        model = BookingServiceUsage
        fields = ("id", "service", "service_name", "quantity", "unit_price", "total", "used_at")
        read_only_fields = ("unit_price", "used_at")

    def get_total(self, usage):
        return usage.unit_price * usage.quantity

    def create(self, validated_data):
        validated_data["unit_price"] = validated_data["service"].price
        return super().create(validated_data)


class AdminRoomTypeListAPIView(generics.ListCreateAPIView):
    model = RoomType
    queryset = RoomType.objects.all()
    serializer_class = AdminRoomTypeSerializer
    permission_classes = [IsAuthenticated, StaffModelPermission]


class AdminRoomTypeDetailAPIView(generics.RetrieveUpdateDestroyAPIView):
    model = RoomType
    queryset = RoomType.objects.all()
    serializer_class = AdminRoomTypeSerializer
    permission_classes = [IsAuthenticated, StaffModelPermission]


class AdminRoomListAPIView(generics.ListCreateAPIView):
    model = Room
    queryset = Room.objects.select_related("room_type").all()
    serializer_class = AdminRoomSerializer
    permission_classes = [IsAuthenticated, StaffModelPermission]


class AdminRoomDetailAPIView(generics.RetrieveUpdateDestroyAPIView):
    model = Room
    queryset = Room.objects.select_related("room_type").all()
    serializer_class = AdminRoomSerializer
    permission_classes = [IsAuthenticated, StaffModelPermission]


class AdminServiceListAPIView(generics.ListCreateAPIView):
    model = Service
    queryset = Service.objects.all()
    serializer_class = AdminServiceSerializer
    permission_classes = [IsAuthenticated, StaffModelPermission]


class AdminServiceDetailAPIView(generics.RetrieveUpdateDestroyAPIView):
    model = Service
    queryset = Service.objects.all()
    serializer_class = AdminServiceSerializer
    permission_classes = [IsAuthenticated, StaffModelPermission]


class AdminStaffProfileAPIView(AdminAPIView):
    def get(self, request):
        user = request.user
        if not user.is_staff:
            raise PermissionDenied("Tài khoản không có quyền nhân viên.")
        return Response({
            "id": user.pk,
            "username": user.get_username(),
            "first_name": user.first_name,
            "last_name": user.last_name,
            "is_superuser": user.is_superuser,
        })


class AdminDashboardAPIView(AdminAPIView):
    def get(self, request):
        self.require_permission(request, "view", BookingRequest)
        self.require_permission(request, "view", Room)
        today = timezone.localdate()
        bookings = BookingRequest.objects.all()
        return Response({
            "room_count": Room.objects.count(),
            "ready_rooms": Room.objects.filter(status=Room.Status.READY).count(),
            "cleaning_rooms": Room.objects.filter(status=Room.Status.CLEANING).count(),
            "maintenance_rooms": Room.objects.filter(status=Room.Status.MAINTENANCE).count(),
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
                f"Tổng tiền dự kiến: {booking.total_price:,.0f} VNĐ."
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
        )
        status_filter = request.query_params.get("status")
        search = request.query_params.get("search", "").strip()
        if status_filter:
            bookings = bookings.filter(status=status_filter)
        if search:
            search_query = (
                Q(guest_name__icontains=search)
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
        return Response(AdminBookingSerializer(
            bookings.order_by("-created_at", "-pk")[:250],
            many=True,
        ).data)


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
