import secrets
import time
from .packages import build_included_services_snapshot
from django.conf import settings
from django.db import transaction
from django.db.models import Prefetch
from django.shortcuts import get_object_or_404
from rest_framework import generics, serializers, status
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from .models import RoomTypeImage, RoomTypeIncludedService, Service
from .serializers import ServiceSerializer
from .models import HotelAmenity
from .serializers import HotelAmenitySerializer

from website.forms import BookingRequestForm, RoomSearchForm
from website.demo_payments import DemoPaymentForm, RESULTS as DEMO_PAYMENT_RESULTS

from .availability import (
    get_available_room_count,
    get_available_room_counts,
)
from .models import BookingRequest, RoomType,BookingServiceUsage
from .operations import get_booking_estimated_total, get_checkout_summary
from .serializers import BookingSerializer, RoomTypeSerializer
from website.notifications import send_booking_email


class RoomTypeListAPIView(generics.ListAPIView):
    serializer_class = RoomTypeSerializer
    permission_classes = [AllowAny]

    def get_queryset(self):
        form = RoomSearchForm(self.request.query_params)

        if not form.is_valid():
            raise ValidationError({
                field: list(errors)
                for field, errors in form.errors.items()
            })

        room_types = RoomType.objects.prefetch_related(
            Prefetch(
                "included_services",
                queryset=RoomTypeIncludedService.objects.select_related(
                    "service"
                ).filter(service__is_available=True).order_by("pk"),
            ),
            Prefetch(
                "gallery_images",
                queryset=RoomTypeImage.objects.order_by("sort_order", "pk"),
            ),
        ).order_by(
            "price_per_night",
            "name",
        )

        guest_count = form.cleaned_data.get("guest_count")
        check_in = form.cleaned_data.get("check_in")
        check_out = form.cleaned_data.get("check_out")

        if guest_count:
            room_types = room_types.filter(
                capacity__gte=guest_count
            )

        if check_in and check_out:
            room_types = list(room_types)

            available_counts = get_available_room_counts(
                room_types,
                check_in,
                check_out,
            )

            return [
                room_type
                for room_type in room_types
                if available_counts.get(room_type.pk, 0) > 0
            ]

        return room_types
class BookingExtraServiceInputSerializer(serializers.Serializer):
    service = serializers.PrimaryKeyRelatedField(
        queryset=Service.objects.filter(is_available=True),
    )
    quantity = serializers.IntegerField(
        min_value=1,
        max_value=2147483647,
    )
class BookingRoomInputSerializer(serializers.Serializer):
    room_type = serializers.PrimaryKeyRelatedField(
        queryset=RoomType.objects.all(),
    )
    extra_services = BookingExtraServiceInputSerializer(
        many=True,
        required=False,
        default=list,
    )

    def validate_extra_services(self, items):
        service_ids = [item["service"].pk for item in items]

        if len(service_ids) != len(set(service_ids)):
            raise serializers.ValidationError(
                "Mỗi dịch vụ chỉ được chọn một lần. "
                "Hãy tăng số lượng nếu cần."
            )

        return items

class BookingCreateAPIView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        room_input = BookingRoomInputSerializer(data=request.data)
        room_input.is_valid(raise_exception=True)

        room_type = room_input.validated_data["room_type"]

        # Dùng lại các kiểm tra ngày, sức chứa và phòng trống.
        form = BookingRequestForm(
            data=request.data,
            room_type=room_type,
        )

        if not form.is_valid():
            raise ValidationError({
                field: list(errors)
                for field, errors in form.errors.items()
            })

        with transaction.atomic():
            room_type = RoomType.objects.select_for_update().get(
                pk=room_type.pk
            )

            available_count = get_available_room_count(
                room_type,
                form.cleaned_data["check_in"],
                form.cleaned_data["check_out"],
            )

            if available_count < 1:
                raise ValidationError({
                    "detail": (
                        "Phòng vừa hết chỗ trong thời gian đã chọn. "
                        "Vui lòng tìm lại."
                    )
                })

            form.room_type = room_type
            booking = form.save(commit=False)

            # Tài khoản lấy từ JWT khi có; khách vãng lai vẫn đặt được.
            booking.customer = (
                request.user if request.user.is_authenticated else None
            )
            booking.channel = BookingRequest.Channel.WEBSITE
            booking.status = BookingRequest.Status.PENDING
            booking.payment_status = BookingRequest.PaymentStatus.UNPAID

            booking.included_services_snapshot = (
                build_included_services_snapshot(
                    room_type=room_type,
                    check_in=booking.check_in,
                    check_out=booking.check_out,
                    guest_count=booking.guest_count,
                )
            )

            booking.save()
            extra_services = room_input.validated_data["extra_services"]
            selected_ids = [
                item["service"].pk
                for item in extra_services
            ]

            # Lấy lại và khóa dịch vụ để dùng giá hiện tại
            # ngay tại thời điểm tạo đơn.
            locked_services = {
                service.pk: service
                for service in (
                    Service.objects.select_for_update()
                    .filter(pk__in=selected_ids)
                    .order_by("pk")
                )
            }

            usages = []

            for item in extra_services:
                service = locked_services.get(item["service"].pk)

                if service is None or not service.is_available:
                    raise ValidationError({
                        "extra_services": (
                            "Một dịch vụ vừa ngừng phục vụ. "
                            "Vui lòng chọn lại."
                        )
                    })

                usages.append(
                    BookingServiceUsage(
                        booking=booking,
                        service=service,
                        quantity=item["quantity"],
                        unit_price=service.price,
                        source=BookingServiceUsage.Source.BOOKING,
                    )
                )

            BookingServiceUsage.objects.bulk_create(usages)

        email_sent = send_booking_email(
            booking,
            "Khách sạn đã nhận yêu cầu đặt phòng",
            (
                f"Xin chào {booking.guest_name},\n\n"
                f"Mã đặt phòng: {booking.display_code}\n"
                f"Loại phòng: {booking.room_type}\n"
                f"Thời gian: {booking.check_in} - {booking.check_out}\n"
                f"Trạng thái: {booking.get_status_display()}\n"
                "Tổng tiền dự kiến: "
                f"{get_booking_estimated_total(booking):,.0f} VNĐ.\n\n"
                "Yêu cầu đang chờ khách sạn xác nhận và chưa phải là "
                "xác nhận giữ phòng hoặc thanh toán thành công."
            ),
        )
        response_data = BookingSerializer(
            booking,
            context={"request": request},
        ).data
        response_data["email_sent"] = email_sent

        return Response(
            response_data,
            status=status.HTTP_201_CREATED,
        )


class PublicBookingStatusAPIView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, reference_code):
        booking = get_object_or_404(
            BookingRequest.objects
            .select_related("room_type")
            .prefetch_related("service_usages"),
            reference_code=reference_code,
        )
        return Response({
            "code": booking.display_code,
            "room_type_name": booking.room_type.name,
            "check_in": booking.check_in,
            "check_out": booking.check_out,
            "guest_count": booking.guest_count,
            "status": booking.status,
            "status_display": booking.get_status_display(),
            "total_price": booking.total_price,
            "estimated_total": get_booking_estimated_total(booking),
        })


class MyBookingListAPIView(generics.ListAPIView):
    serializer_class = BookingSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return (
            BookingRequest.objects
            .filter(customer=self.request.user)
            .select_related("room_type")
            .prefetch_related("service_usages")
            .order_by("-created_at", "-pk")
        )
class BookingCancelAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        with transaction.atomic():
            booking = get_object_or_404(
                BookingRequest.objects.select_for_update(),
                pk=pk,
                customer=request.user,
            )

            if booking.status not in (
                BookingRequest.Status.PENDING,
                BookingRequest.Status.CONFIRMED,
            ):
                raise ValidationError({
                    "detail": "Đơn này không còn được phép hủy."
                })

            payment_blocked = (
                booking.payment_status in (
                    BookingRequest.PaymentStatus.PENDING,
                    BookingRequest.PaymentStatus.PARTIAL,
                    BookingRequest.PaymentStatus.PAID,
                )
                or booking.payment_attempts.filter(
                    status="pending"
                ).exists()
            )

            if payment_blocked:
                raise ValidationError({
                    "detail": (
                        "Đơn đang xử lý thanh toán hoặc đã thanh toán. "
                        "Vui lòng liên hệ khách sạn để được hỗ trợ."
                    )
                })

            booking.status = BookingRequest.Status.CANCELLED
            booking.save(update_fields=("status",))

        return Response(
            BookingSerializer(
                booking,
                context={"request": request},
            ).data
        )
class RoomTypeDetailAPIView(generics.RetrieveAPIView):
    queryset = RoomType.objects.prefetch_related(
        Prefetch(
            "included_services",
            queryset=RoomTypeIncludedService.objects.select_related(
                "service"
            ).filter(service__is_available=True).order_by("pk"),
        ),
        Prefetch(
            "gallery_images",
            queryset=RoomTypeImage.objects.order_by("sort_order", "pk"),
        ),
    )
    serializer_class = RoomTypeSerializer
    permission_classes = [AllowAny]

class ServiceListAPIView(generics.ListAPIView):
    queryset = Service.objects.filter(
        is_available=True,
    ).order_by("category", "name")

    serializer_class = ServiceSerializer
    permission_classes = [AllowAny]

class MyBookingDetailAPIView(generics.RetrieveAPIView):
    serializer_class = BookingSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return (
            BookingRequest.objects
            .filter(customer=self.request.user)
            .select_related("room_type")
            .prefetch_related("service_usages")
        )

    def retrieve(self, request, *args, **kwargs):
        booking = self.get_object()
        data = dict(self.get_serializer(booking).data)
        data["payment_summary"] = get_checkout_summary(booking)
        data["extra_services"] = [
            {
                "id": usage.pk,
                "service_name": usage.service.name,
                "quantity": usage.quantity,
                "unit_price": usage.unit_price,
                "total": usage.unit_price * usage.quantity,
                "source": usage.source,
                "source_display": usage.get_source_display(),
            }
            for usage in (
                booking.service_usages
                .select_related("service")
                .order_by("pk")
            )
        ]
        return Response(data)


class DemoPaymentAPIView(APIView):
    permission_classes = [IsAuthenticated]
    session_key = "payment_demo"

    def get_booking(self, request, pk):
        if not settings.DEBUG:
            raise NotFound()
        booking = get_object_or_404(
            BookingRequest.objects.select_related("room_type"),
            pk=pk,
            customer=request.user,
        )
        if booking.status not in (
            BookingRequest.Status.PENDING,
            BookingRequest.Status.CONFIRMED,
            BookingRequest.Status.CHECKED_IN,
        ):
            raise ValidationError({"detail": "Đơn này không thể mở thanh toán mô phỏng."})
        if booking.payment_status not in (
            BookingRequest.PaymentStatus.UNPAID,
            BookingRequest.PaymentStatus.PARTIAL,
            BookingRequest.PaymentStatus.FAILED,
        ):
            raise ValidationError({
                "detail": (
                    "Đơn đang có thanh toán thật đang xử lý hoặc đã "
                    "hoàn tất; không thể mở thanh toán mô phỏng."
                )
            })
        if get_checkout_summary(booking)["amount_due"] <= 0:
            raise ValidationError({"detail": "Đơn này đã được thanh toán đủ."})
        return booking

    def get_attempt(self, request, booking):
        attempt = request.session.get(self.session_key)
        if not attempt or (
            attempt.get("booking_id") != booking.pk
            or attempt.get("user_id") != request.user.pk
        ):
            return None
        if (
            attempt["status"] == "pending"
            and time.time() >= attempt["expires_at"]
        ):
            attempt["status"] = "expired"
            request.session[self.session_key] = attempt
        return attempt

    def get(self, request, pk):
        booking = self.get_booking(request, pk)
        return Response({"attempt": self.get_attempt(request, booking)})

    def post(self, request, pk):
        booking = self.get_booking(request, pk)
        action = request.data.get("action")
        attempt = self.get_attempt(request, booking)

        if action == "start":
            method = request.data.get("method")
            choices = dict(DemoPaymentForm().fields["method"].choices)
            if method not in choices:
                raise ValidationError({"method": "Phương thức mô phỏng không hợp lệ."})
            attempt = {
                "booking_id": booking.pk,
                "user_id": request.user.pk,
                "token": secrets.token_urlsafe(24),
                "method": method,
                "method_label": choices[method],
                "amount": str(get_checkout_summary(booking)["amount_due"]),
                "expires_at": time.time() + 15 * 60,
                "status": "pending",
            }
            request.session[self.session_key] = attempt
        elif action == "simulate":
            valid_token = (
                attempt
                and secrets.compare_digest(
                    str(request.data.get("token", "")),
                    attempt["token"],
                )
            )
            if not valid_token:
                raise ValidationError({"detail": "Phiên demo không hợp lệ. Hãy mở lại từ đơn của bạn."})
            if attempt["status"] != "pending":
                raise ValidationError({"detail": "Phiên demo này đã kết thúc."})
            outcome = request.data.get("outcome")
            if outcome not in DEMO_PAYMENT_RESULTS:
                raise ValidationError({"outcome": "Kết quả mô phỏng không hợp lệ."})
            attempt["status"] = outcome
            request.session[self.session_key] = attempt
        elif action == "reset":
            request.session.pop(self.session_key, None)
            attempt = None
        else:
            raise ValidationError({"action": "Thao tác mô phỏng không hợp lệ."})

        return Response({"attempt": attempt})

class HotelAmenityListAPIView(generics.ListAPIView):
    permission_classes = [AllowAny]
    serializer_class = HotelAmenitySerializer

    queryset = (
        HotelAmenity.objects
        .filter(is_available=True)
        .order_by("sort_order", "name", "pk")
    )