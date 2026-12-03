import hashlib
import hmac
import json
import re
from datetime import datetime, timedelta
from decimal import Decimal
from unittest.mock import patch

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core import mail
from django.db import connection
from django.test import SimpleTestCase, TestCase
from django.test import override_settings
from django.test.utils import CaptureQueriesContext
from django.urls import Resolver404, get_resolver, reverse
from django.utils import timezone

from rooms.availability import get_available_room_count
from rooms.reporting import build_monthly_revenue_report
from rooms.models import (
    BookingPayment,
    BookingRequest,
    BookingServiceUsage,
    Room,
    RoomType,
    RoomTypeIncludedService,
    Service,
)
from website.react_app import react_app


class ProductionFrontendRouteTests(SimpleTestCase):
    def test_backend_namespaces_do_not_fall_through_to_react(self):
        resolver = get_resolver("website.production_urls")

        for path in ("/api/unknown/", "/media/missing.jpg", "/static/missing.js"):
            with self.subTest(path=path):
                with self.assertRaises(Resolver404):
                    resolver.resolve(path)

    def test_unknown_frontend_route_resolves_to_react_app(self):
        match = get_resolver("website.production_urls").resolve(
            "/rooms/not-found/"
        )

        self.assertEqual(match.func, react_app)


def momo_signature(data, fields):
    raw = "&".join(
        f"{key}={settings.MOMO_ACCESS_KEY if key == 'accessKey' else data.get(key, '')}"
        for key in fields
    )
    return hmac.new(
        settings.MOMO_SECRET_KEY.encode(),
        raw.encode(),
        hashlib.sha256,
    ).hexdigest()


class FakeGatewayResponse:
    def __init__(self, data):
        self.data = json.dumps(data).encode()

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return None

    def read(self):
        return self.data


class RoomCatalogTests(TestCase):
    def test_room_list_displays_seeded_types_inventory_and_services(self):
        response = self.client.get(reverse("website:room_list"))

        self.assertEqual(response.status_code, 200)
        self.assertNotContains(response, "check_in=None")
        self.assertContains(response, "Phòng đơn tiêu chuẩn")
        self.assertContains(response, "Phòng Suite VIP")
        self.assertContains(response, "Phòng VIP")
        self.assertContains(response, "Bữa sáng")
        self.assertEqual(response.content.decode().count("10 phòng"), 5)

    def test_room_detail_displays_tier_and_nightly_price(self):
        room_type = RoomType.objects.get(name="Phòng Suite VIP")

        response = self.client.get(
            reverse("website:room_detail", args=[room_type.pk])
        )

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "Phòng VIP")
        self.assertContains(response, "2200000")

    def test_search_shows_matching_available_room_types(self):
        check_in = timezone.localdate() + timedelta(days=7)
        check_out = check_in + timedelta(days=2)

        response = self.client.get(
            reverse("website:room_list"),
            {
                "check_in": check_in.isoformat(),
                "check_out": check_out.isoformat(),
                "guest_count": 2,
            },
        )

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "Phòng còn trống theo ngày")
        self.assertContains(response, "10 phòng còn trống")
        self.assertNotContains(response, "Phòng đơn tiêu chuẩn")

    def test_search_rejects_checkout_before_checkin(self):
        check_in = timezone.localdate() + timedelta(days=5)

        response = self.client.get(
            reverse("website:room_list"),
            {
                "check_in": check_in.isoformat(),
                "check_out": check_in.isoformat(),
                "guest_count": 2,
            },
        )

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "Ngày trả phòng phải sau ngày nhận phòng.")

    def test_search_counts_cleaning_rooms_only_for_future_arrivals(self):
        room_type = RoomType.objects.get(name="Phòng đôi tiêu chuẩn")
        Room.objects.create(
            number="901",
            room_type=room_type,
            status=Room.Status.CLEANING,
        )
        Room.objects.create(
            number="902",
            room_type=room_type,
            status=Room.Status.MAINTENANCE,
        )
        today = timezone.localdate()

        today_count = get_available_room_count(
            room_type,
            today,
            today + timedelta(days=1),
        )
        future_count = get_available_room_count(
            room_type,
            today + timedelta(days=3),
            today + timedelta(days=4),
        )

        self.assertEqual(today_count, 10)
        self.assertEqual(future_count, 11)

    def test_pending_requests_reserve_only_while_payment_is_pending(self):
        room_type = RoomType.objects.get(name="Phòng đôi tiêu chuẩn")
        check_in = timezone.localdate() + timedelta(days=7)
        check_out = check_in + timedelta(days=2)
        bookings = [
            BookingRequest.objects.create(
                room_type=room_type,
                guest_name=f"Pending guest {index}",
                phone="0900000000",
                check_in=check_in,
                check_out=check_out,
                guest_count=1,
                nightly_rate=room_type.price_per_night,
                total_price=room_type.price_per_night * 2,
            )
            for index in range(10)
        ]
        params = {
            "check_in": check_in.isoformat(),
            "check_out": check_out.isoformat(),
            "guest_count": "2",
        }

        response = self.client.get(reverse("website:room_list"), params)
        self.assertContains(response, "10 phòng còn trống")

        booking = bookings[0]
        booking.payment_status = BookingRequest.PaymentStatus.PENDING
        booking.save(update_fields=("payment_status",))
        BookingPayment.objects.create(
            booking=booking,
            amount=booking.total_price,
            status=BookingPayment.Status.PENDING,
        )
        response = self.client.get(reverse("website:room_list"), params)
        self.assertContains(response, "9 phòng còn trống")

        bookings[1].status = BookingRequest.Status.CONFIRMED
        bookings[1].save(update_fields=("status",))
        response = self.client.get(reverse("website:room_list"), params)
        self.assertContains(response, "8 phòng còn trống")

    def test_availability_uses_maximum_simultaneous_reservations(self):
        room_type = RoomType.objects.get(name="Phòng đôi tiêu chuẩn")
        check_in = timezone.localdate() + timedelta(days=7)
        middle = check_in + timedelta(days=1)
        check_out = middle + timedelta(days=1)
        for index, stay_start, stay_end in (
            (1, check_in, middle),
            (2, middle, check_out),
        ):
            BookingRequest.objects.create(
                room_type=room_type,
                guest_name=f"Confirmed guest {index}",
                phone="0900000000",
                check_in=stay_start,
                check_out=stay_end,
                guest_count=1,
                nightly_rate=room_type.price_per_night,
                total_price=room_type.price_per_night,
                status=BookingRequest.Status.CONFIRMED,
            )

        available = get_available_room_count(
            room_type,
            check_in,
            check_out,
        )

        self.assertEqual(available, 9)

    def test_availability_search_uses_grouped_queries(self):
        check_in = timezone.localdate() + timedelta(days=7)
        with CaptureQueriesContext(connection) as unfiltered_queries:
            unfiltered_response = self.client.get(reverse("website:room_list"))
        with CaptureQueriesContext(connection) as captured:
            response = self.client.get(
                reverse("website:room_list"),
                {
                    "check_in": check_in.isoformat(),
                    "check_out": (check_in + timedelta(days=2)).isoformat(),
                    "guest_count": "2",
                },
            )

        self.assertEqual(unfiltered_response.status_code, 200)
        self.assertEqual(len(unfiltered_queries), 2)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(RoomType.objects.count(), 5)
        self.assertEqual(Room.objects.count(), 50)
        self.assertEqual(len(captured), 4)


@override_settings(
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
)
class BookingRequestTests(TestCase):
    def setUp(self):
        self.room_type = RoomType.objects.get(name="Phòng đôi tiêu chuẩn")
        self.check_in = timezone.localdate() + timedelta(days=14)
        self.check_out = self.check_in + timedelta(days=3)
        self.url = reverse(
            "website:booking_request",
            args=[self.room_type.pk],
        )
        self.customer = get_user_model().objects.create_user(
            username="guest",
            email="guest@example.com",
            phone="0900000000",
            password="test-password",
        )
        self.client.force_login(self.customer)

    def booking_data(self, **overrides):
        data = {
            "guest_name": "Nguyen Van A",
            "email": "guest@example.com",
            "phone": "0900000000",
            "check_in": self.check_in.isoformat(),
            "check_out": self.check_out.isoformat(),
            "guest_count": 2,
        }
        data.update(overrides)
        return data

    def test_customer_can_submit_booking_request(self):
        response = self.client.post(
            self.url,
            self.booking_data(),
            follow=True,
        )

        self.assertEqual(response.status_code, 200)
        booking = BookingRequest.objects.get()
        self.assertEqual(booking.status, BookingRequest.Status.PENDING)
        self.assertEqual(booking.customer, self.customer)
        self.assertEqual(booking.nightly_rate, self.room_type.price_per_night)
        self.assertEqual(
            booking.total_price,
            self.room_type.price_per_night * 3,
        )
        self.assertContains(response, str(booking.reference_code))
        self.assertContains(response, "Đặt phòng của tôi")
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn(str(booking.reference_code), mail.outbox[0].body)

    def test_legacy_booking_form_saves_included_service_benefits(self):
        service = Service.objects.get(name="Bữa sáng")
        RoomTypeIncludedService.objects.create(
            room_type=self.room_type,
            service=service,
            quantity=1,
            allowance_scope=(
                RoomTypeIncludedService.AllowanceScope.PER_GUEST_PER_NIGHT
            ),
        )

        response = self.client.post(
            self.url,
            self.booking_data(),
            follow=True,
        )

        self.assertEqual(response.status_code, 200)
        booking = BookingRequest.objects.get()
        self.assertEqual(
            booking.included_services_snapshot[0]["service_name"],
            service.name,
        )
        self.assertEqual(
            booking.included_services_snapshot[0]["total_quantity"],
            6,
        )

    def test_anonymous_guest_can_book_and_view_confirmation_without_account(self):
        self.client.logout()

        response = self.client.post(
            self.url,
            self.booking_data(),
            follow=True,
        )

        self.assertEqual(BookingRequest.objects.count(), 1)
        booking = BookingRequest.objects.get()
        confirmation_url = reverse(
            "website:booking_confirmation",
            args=[booking.reference_code],
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.request["PATH_INFO"], confirmation_url)
        self.assertIsNone(booking.customer)
        self.assertEqual(booking.status, BookingRequest.Status.PENDING)
        self.assertContains(response, str(booking.reference_code))
        self.assertContains(response, "chờ lễ tân xác nhận")
        self.assertNotContains(response, "Đặt phòng của tôi")
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn(str(booking.reference_code), mail.outbox[0].body)

    def test_confirmation_displays_room_and_service_total(self):
        booking = BookingRequest.objects.create(
            room_type=self.room_type,
            guest_name="Guest with a booking service",
            email="guest@example.com",
            phone="0900000000",
            check_in=self.check_in,
            check_out=self.check_out,
            guest_count=2,
            nightly_rate=self.room_type.price_per_night,
            total_price=self.room_type.price_per_night * 3,
        )
        service = Service.objects.create(
            name="Confirmation transfer service",
            price=350000,
        )
        booking.service_usages.create(
            service=service,
            quantity=2,
            unit_price=service.price,
        )

        response = self.client.get(
            reverse(
                "website:booking_confirmation",
                args=[booking.reference_code],
            ),
        )

        expected_total = booking.total_price + Decimal("700000")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.context["estimated_total"], expected_total)
        rendered_total = re.search(
            r"<span>Tổng dự kiến</span>\s*<strong>(.*?)</strong>",
            response.content.decode(),
        )
        self.assertIsNotNone(rendered_total)
        self.assertEqual(
            re.sub(r"\D", "", rendered_total.group(1)),
            str(int(expected_total)),
        )

    def test_booking_rejects_too_many_guests(self):
        response = self.client.post(
            self.url,
            self.booking_data(guest_count=self.room_type.capacity + 1),
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(BookingRequest.objects.count(), 0)
        self.assertContains(
            response,
            f"Loại phòng này tối đa {self.room_type.capacity} khách.",
        )

    def test_search_and_booking_respect_reserved_inventory(self):
        for index in range(10):
            BookingRequest.objects.create(
                room_type=self.room_type,
                guest_name=f"Guest {index}",
                email=f"guest{index}@example.com",
                phone="0900000000",
                check_in=self.check_in,
                check_out=self.check_out,
                guest_count=1,
                nightly_rate=Decimal("650000"),
                total_price=Decimal("1300000"),
                status=BookingRequest.Status.CONFIRMED,
            )

        search_response = self.client.get(
            reverse("website:room_list"),
            {
                "check_in": self.check_in.isoformat(),
                "check_out": self.check_out.isoformat(),
                "guest_count": 2,
            },
        )
        booking_response = self.client.post(
            self.url,
            self.booking_data(),
        )

        self.assertNotContains(search_response, "Phòng đôi tiêu chuẩn")
        self.assertEqual(booking_response.status_code, 200)
        self.assertContains(booking_response, "hiện không còn phòng trống")
        self.assertEqual(BookingRequest.objects.count(), 10)


class CustomerAccountTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(
            username="customer",
            email="customer@example.com",
            password="test-password",
        )
        self.client.force_login(self.user)
        self.room_type = RoomType.objects.get(name="Phòng đôi tiêu chuẩn")

    def create_booking(self, **overrides):
        check_in = timezone.localdate() + timedelta(days=12)
        values = {
            "room_type": self.room_type,
            "guest_name": "Customer",
            "email": "customer@example.com",
            "phone": "0911111111",
            "customer": self.user,
            "check_in": check_in,
            "check_out": check_in + timedelta(days=2),
            "guest_count": 2,
            "nightly_rate": self.room_type.price_per_night,
            "total_price": self.room_type.price_per_night * 2,
        }
        values.update(overrides)
        return BookingRequest.objects.create(**values)

    def test_account_only_lists_own_bookings(self):
        own_booking = self.create_booking()
        other_user = get_user_model().objects.create_user(
            username="other",
            email="other@example.com",
            password="test-password",
        )
        other_booking = self.create_booking(
            customer=other_user,
            guest_name="Other",
        )

        response = self.client.get(reverse("accounts:bookings"))

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, own_booking.display_code)
        self.assertNotContains(response, other_booking.display_code)
    @override_settings(
        EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    )
    def test_customer_can_cancel_unpaid_booking(self):
        booking = self.create_booking()

        response = self.client.post(
            reverse("accounts:cancel_booking", args=[booking.pk])
        )

        booking.refresh_from_db()
        self.assertRedirects(response, reverse("accounts:bookings"))
        self.assertEqual(booking.status, BookingRequest.Status.CANCELLED)
        self.assertEqual(len(mail.outbox), 1)

    def test_customer_cannot_cancel_paid_booking(self):
        booking = self.create_booking(
            payment_status=BookingRequest.PaymentStatus.PAID,
        )

        self.client.post(reverse("accounts:cancel_booking", args=[booking.pk]))

        booking.refresh_from_db()
        self.assertEqual(booking.status, BookingRequest.Status.PENDING)

    def test_customer_cannot_cancel_booking_with_payment_in_progress(self):
        booking = self.create_booking(
            payment_status=BookingRequest.PaymentStatus.PENDING,
        )
        BookingPayment.objects.create(
            booking=booking,
            amount=booking.total_price,
        )

        self.client.post(reverse("accounts:cancel_booking", args=[booking.pk]))

        booking.refresh_from_db()
        self.assertEqual(booking.status, BookingRequest.Status.PENDING)


@override_settings(
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    MOMO_PARTNER_CODE="TEST_PARTNER",
    MOMO_ACCESS_KEY="test-access-key",
    MOMO_SECRET_KEY="test-secret-key",
    MOMO_ENDPOINT="https://test-payment.momo.vn/v2/gateway/api/create",
    MOMO_REDIRECT_URL="https://hotel.example.test/thanh-toan/momo/return/",
    MOMO_IPN_URL="https://hotel.example.test/thanh-toan/momo/ipn/",
)
class MomoPaymentTests(TestCase):
    def setUp(self):
        self.customer = get_user_model().objects.create_user(
            username="momo-customer",
            email="momo@example.com",
            password="test-password",
        )
        self.room_type = RoomType.objects.get(name="Phòng đôi tiêu chuẩn")
        check_in = timezone.localdate() + timedelta(days=18)
        self.booking = BookingRequest.objects.create(
            room_type=self.room_type,
            guest_name="MoMo Customer",
            email="momo@example.com",
            phone="0922222222",
            customer=self.customer,
            check_in=check_in,
            check_out=check_in + timedelta(days=2),
            guest_count=2,
            nightly_rate=self.room_type.price_per_night,
            total_price=self.room_type.price_per_night * 2,
        )

    def notification_payload(self, **overrides):
        payload = {
            "partnerCode": settings.MOMO_PARTNER_CODE,
            "orderId": str(self.payment.order_id),
            "requestId": str(self.payment.request_id),
            "amount": int(self.payment.amount),
            "orderInfo": "Hotel booking",
            "orderType": "momo_wallet",
            "transId": "123456789",
            "resultCode": 0,
            "message": "Successful.",
            "payType": "qr",
            "responseTime": 1790000000000,
            "extraData": "",
        }
        payload.update(overrides)
        payload["signature"] = momo_signature(
            payload,
            (
                "accessKey",
                "amount",
                "extraData",
                "message",
                "orderId",
                "orderInfo",
                "orderType",
                "partnerCode",
                "payType",
                "requestId",
                "responseTime",
                "resultCode",
                "transId",
            ),
        )
        return payload

    def set_payment(self):
        self.payment = BookingPayment.objects.create(
            booking=self.booking,
            amount=self.booking.total_price,
        )

    def test_customer_can_pay_service_balance_after_room_payment(self):
        self.booking.status = BookingRequest.Status.CHECKED_IN
        self.booking.payment_status = BookingRequest.PaymentStatus.PAID
        self.booking.save(update_fields=("status", "payment_status"))
        BookingPayment.objects.create(
            booking=self.booking,
            amount=self.booking.total_price,
            status=BookingPayment.Status.PAID,
            paid_at=timezone.now(),
        )
        service = Service.objects.get(name="Bữa sáng")
        BookingServiceUsage.objects.create(
            booking=self.booking,
            service=service,
            quantity=2,
            unit_price=service.price,
        )
        self.client.force_login(self.customer)
        pay_url = "https://test-payment.momo.vn/pay/balance"

        with patch(
            "website.views.create_momo_payment",
            return_value=pay_url,
        ):
            response = self.client.post(
                reverse(
                    "website:initiate_momo_payment",
                    args=[self.booking.pk],
                ),
            )

        new_payment = self.booking.payment_attempts.exclude(
            status=BookingPayment.Status.PAID
        ).get()
        self.assertRedirects(
            response,
            pay_url,
            fetch_redirect_response=False,
        )
        self.assertEqual(new_payment.amount, service.price * 2)
        self.assertEqual(new_payment.room_amount, 0)
        self.assertEqual(new_payment.service_amount, service.price * 2)

    def test_partial_momo_receipts_keep_room_and_service_split_across_months(self):
        first_paid_at = timezone.make_aware(datetime(2026, 10, 30, 12))
        BookingPayment.objects.create(
            booking=self.booking,
            amount=500000,
            room_amount=500000,
            service_amount=0,
            status=BookingPayment.Status.PAID,
            paid_at=first_paid_at,
        )
        service = Service.objects.get(name="Bữa sáng")
        BookingServiceUsage.objects.create(
            booking=self.booking,
            service=service,
            quantity=2,
            unit_price=service.price,
        )
        self.client.force_login(self.customer)
        pay_url = "https://test-payment.momo.vn/pay/partial"

        with patch(
            "website.views.create_momo_payment",
            return_value=pay_url,
        ):
            response = self.client.post(
                reverse(
                    "website:initiate_momo_payment",
                    args=[self.booking.pk],
                ),
            )

        second_payment = self.booking.payment_attempts.get(
            status=BookingPayment.Status.PENDING,
        )
        self.assertRedirects(
            response,
            pay_url,
            fetch_redirect_response=False,
        )
        self.assertEqual(
            second_payment.room_amount,
            self.booking.total_price - 500000,
        )
        self.assertEqual(
            second_payment.service_amount,
            service.price * 2,
        )

        second_payment.status = BookingPayment.Status.PAID
        second_payment.paid_at = timezone.make_aware(
            datetime(2026, 11, 2, 12)
        )
        second_payment.save(update_fields=("status", "paid_at"))
        october = build_monthly_revenue_report(2026, 10)
        november = build_monthly_revenue_report(2026, 11)
        self.assertEqual(october["room_revenue"], 500000)
        self.assertEqual(october["service_revenue"], 0)
        self.assertEqual(
            november["room_revenue"],
            self.booking.total_price - 500000,
        )
        self.assertEqual(
            november["service_revenue"],
            service.price * 2,
        )

    def test_payment_callback_keeps_new_service_balance_unpaid(self):
        self.set_payment()
        self.booking.payment_status = BookingRequest.PaymentStatus.PENDING
        self.booking.save(update_fields=("payment_status",))
        service = Service.objects.get(name="Bữa sáng")
        BookingServiceUsage.objects.create(
            booking=self.booking,
            service=service,
            quantity=1,
            unit_price=service.price,
        )

        response = self.client.post(
            reverse("website:momo_ipn"),
            data=json.dumps(self.notification_payload()),
            content_type="application/json",
        )

        self.booking.refresh_from_db()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            self.booking.payment_status,
            BookingRequest.PaymentStatus.PARTIAL,
        )
        self.payment.refresh_from_db()
        self.assertEqual(self.payment.room_amount, self.booking.total_price)
        self.assertEqual(self.payment.service_amount, 0)

    def test_payment_is_rejected_when_pending_booking_has_no_inventory(self):
        self.client.force_login(self.customer)
        for index in range(self.room_type.rooms.count()):
            BookingRequest.objects.create(
                room_type=self.room_type,
                guest_name=f"Reserved guest {index}",
                email=f"reserved{index}@example.com",
                phone="0900000000",
                check_in=self.booking.check_in,
                check_out=self.booking.check_out,
                guest_count=2,
                nightly_rate=self.room_type.price_per_night,
                total_price=self.booking.total_price,
                status=BookingRequest.Status.CONFIRMED,
            )

        response = self.client.post(
            reverse("website:initiate_momo_payment", args=[self.booking.pk]),
        )

        self.assertRedirects(response, reverse("accounts:bookings"))
        self.assertFalse(self.booking.payment_attempts.exists())
        self.booking.refresh_from_db()
        self.assertEqual(
            self.booking.payment_status,
            BookingRequest.PaymentStatus.UNPAID,
        )

    def test_payment_request_uses_signed_gateway_payload(self):
        from .payments import create_momo_payment

        self.set_payment()
        response_data = {
            "partnerCode": settings.MOMO_PARTNER_CODE,
            "requestId": str(self.payment.request_id),
            "orderId": str(self.payment.order_id),
            "amount": int(self.payment.amount),
            "orderInfo": "Hotel booking",
            "orderType": "momo_wallet",
            "transId": 0,
            "resultCode": 0,
            "message": "Successful.",
            "payType": "",
            "responseTime": 1790000000000,
            "extraData": "",
            "payUrl": "https://test-payment.momo.vn/pay/example",
        }
        response_data["signature"] = momo_signature(
            response_data,
            (
                "accessKey",
                "amount",
                "extraData",
                "message",
                "orderId",
                "orderInfo",
                "orderType",
                "partnerCode",
                "payType",
                "requestId",
                "responseTime",
                "resultCode",
                "transId",
            ),
        )

        with patch(
            "website.payments.urlopen",
            return_value=FakeGatewayResponse(response_data),
        ) as gateway:
            pay_url = create_momo_payment(self.payment)

        request_payload = json.loads(gateway.call_args.args[0].data)
        self.assertEqual(pay_url, response_data["payUrl"])
        self.assertEqual(request_payload["amount"], int(self.payment.amount))
        self.assertEqual(
            request_payload["signature"],
            momo_signature(
                request_payload,
                (
                    "accessKey",
                    "amount",
                    "extraData",
                    "ipnUrl",
                    "orderId",
                    "orderInfo",
                    "partnerCode",
                    "redirectUrl",
                    "requestId",
                    "requestType",
                ),
            ),
        )

    def test_valid_signed_ipn_confirms_booking_once(self):
        self.set_payment()
        payload = self.notification_payload()

        response = self.client.post(
            reverse("website:momo_ipn"),
            data=json.dumps(payload),
            content_type="application/json",
        )
        duplicate_response = self.client.post(
            reverse("website:momo_ipn"),
            data=json.dumps(payload),
            content_type="application/json",
        )

        self.payment.refresh_from_db()
        self.booking.refresh_from_db()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(duplicate_response.status_code, 200)
        self.assertEqual(self.payment.status, BookingPayment.Status.PAID)
        self.assertEqual(
            self.booking.payment_status,
            BookingRequest.PaymentStatus.PAID,
        )
        self.assertEqual(self.booking.status, BookingRequest.Status.CONFIRMED)
        self.assertEqual(len(mail.outbox), 1)

    def test_invalid_or_mismatched_ipn_does_not_confirm_booking(self):
        self.set_payment()
        payload = self.notification_payload(amount=int(self.payment.amount) + 1)
        malformed_signature_payload = self.notification_payload()
        malformed_signature_payload["signature"] = ["not-a-signature"]

        malformed_response = self.client.post(
            reverse("website:momo_ipn"),
            data=json.dumps(malformed_signature_payload),
            content_type="application/json",
        )
        response = self.client.post(
            reverse("website:momo_ipn"),
            data=json.dumps(payload),
            content_type="application/json",
        )

        self.payment.refresh_from_db()
        self.booking.refresh_from_db()
        self.assertEqual(malformed_response.status_code, 400)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(self.payment.status, BookingPayment.Status.PENDING)
        self.assertEqual(
            self.booking.payment_status,
            BookingRequest.PaymentStatus.UNPAID,
        )

    def test_failed_momo_ipn_records_failure_time(self):
        self.set_payment()
        self.booking.payment_status = BookingRequest.PaymentStatus.PENDING
        self.booking.save(update_fields=("payment_status",))
        payload = self.notification_payload(resultCode=1006)

        response = self.client.post(
            reverse("website:momo_ipn"),
            data=json.dumps(payload),
            content_type="application/json",
        )

        self.payment.refresh_from_db()
        self.booking.refresh_from_db()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.payment.status, BookingPayment.Status.FAILED)
        self.assertIsNotNone(self.payment.failed_at)
        self.assertEqual(
            self.booking.payment_status,
            BookingRequest.PaymentStatus.FAILED,
        )
