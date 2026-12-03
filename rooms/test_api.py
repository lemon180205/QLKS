from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.core import mail
from django.test import Client
from django.test import TestCase
from django.test import override_settings
from django.utils import timezone

from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from .models import BookingPayment, BookingRequest, Room, RoomType, Service


class BookingAPITests(TestCase):

    @override_settings(
        EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    )
    def test_extra_services_use_server_price_and_keep_saved_price(self):
        from .models import Service

        mail.outbox.clear()
        service = Service.objects.create(
            name="Đưa đón sân bay kiểm thử",
            price=350000,
            is_available=True,
        )

        response = self.client.post(
            "/api/bookings/",
            {
                "room_type": self.room_type.pk,
                "guest_name": "Khách kiểm thử dịch vụ",
                "email": "booking@example.com",
                "phone": "0900000000",
                "check_in": self.check_in.isoformat(),
                "check_out": self.check_out.isoformat(),
                "guest_count": 2,
                "extra_services": [
                    {
                        "service": service.pk,
                        "quantity": 2,
                        "unit_price": 1,
                    }
                ],
            },
            format="json",
        )

        self.assertEqual(response.status_code, 201)

        booking = BookingRequest.objects.get(
            pk=response.data["id"]
        )
        usage = booking.service_usages.get()

        self.assertEqual(usage.quantity, 2)
        self.assertEqual(usage.unit_price, Decimal("350000"))
        self.assertEqual(usage.source, "booking")
        expected_total = booking.total_price + Decimal("700000")
        self.assertEqual(
            response.data["total_price"],
            str(booking.total_price),
        )
        self.assertEqual(response.data["estimated_total"], expected_total)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn(
            f"Tổng tiền dự kiến: {expected_total:,.0f} VNĐ.",
            mail.outbox[0].body,
        )

        # Đổi giá danh mục không được đổi giá đơn đã đặt.
        service.price = 400000
        service.save(update_fields=("price",))

        usage.refresh_from_db()
        self.assertEqual(usage.unit_price, Decimal("350000"))

        detail = self.client.get(
            f"/api/bookings/{booking.pk}/"
        )

        self.assertEqual(detail.status_code, 200)
        self.assertEqual(
            detail.data["payment_summary"]["service_total"],
            Decimal("700000"),
        )
        self.assertEqual(
            detail.data["payment_summary"]["total"],
            expected_total,
        )
        self.assertEqual(detail.data["estimated_total"], expected_total)



    
    def setUp(self):
        User = get_user_model()

        self.user = User.objects.create_user(
            username="api-test-customer",
        )
        self.other_user = User.objects.create_user(
            username="api-test-other",
        )

        self.room_type = RoomType.objects.create(
            name="Loại phòng kiểm thử API",
            capacity=2,
            price_per_night=500000,
        )

        Room.objects.create(
            number="API001",
            room_type=self.room_type,
        )

        self.check_in = timezone.localdate() + timedelta(days=7)
        self.check_out = self.check_in + timedelta(days=1)

        self.booking = self.make_booking(self.user)
        self.other_booking = self.make_booking(self.other_user)

        self.client = APIClient()
        token = RefreshToken.for_user(self.user).access_token

        self.client.credentials(
            HTTP_AUTHORIZATION=f"Bearer {token}"
        )

    def make_booking(self, customer):
        return BookingRequest.objects.create(
            customer=customer,
            room_type=self.room_type,
            guest_name="Khách kiểm thử",
            email="guest@example.com",
            phone="0900000000",
            check_in=self.check_in,
            check_out=self.check_out,
            guest_count=2,
            nightly_rate=500000,
            total_price=500000,
        )

    def test_requires_jwt(self):
        client = APIClient()

        response = client.get("/api/bookings/mine/")

        self.assertEqual(response.status_code, 401)

    def test_only_lists_own_bookings(self):
        service = Service.objects.create(
            name="Dịch vụ trong danh sách đặt phòng",
            price=125000,
        )
        self.booking.service_usages.create(
            service=service,
            quantity=2,
            unit_price=service.price,
        )

        response = self.client.get("/api/bookings/mine/")

        self.assertEqual(response.status_code, 200)

        bookings_by_id = {
            item["id"]: item
            for item in response.data
        }

        self.assertIn(self.booking.pk, bookings_by_id)
        self.assertNotIn(self.other_booking.pk, bookings_by_id)
        self.assertEqual(
            bookings_by_id[self.booking.pk]["estimated_total"],
            Decimal("750000"),
        )

    def test_cannot_cancel_another_customers_booking(self):
        response = self.client.post(
            f"/api/bookings/{self.other_booking.pk}/cancel/"
        )

        self.assertEqual(response.status_code, 404)


    def test_can_cancel_own_unpaid_booking(self):
        response = self.client.post(
            f"/api/bookings/{self.booking.pk}/cancel/"
        )

        self.assertEqual(response.status_code, 200)

        self.booking.refresh_from_db()

        self.assertEqual(
            self.booking.status,
            BookingRequest.Status.CANCELLED,
        )

    @override_settings(
        EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    )
    def test_create_uses_server_price_and_jwt_customer(self):
        mail.outbox.clear()
        response = self.client.post(
            "/api/bookings/",
            {
                "room_type": self.room_type.pk,
                "guest_name": "Khách đặt qua API",
                "email": "booking@example.com",
                "phone": "0900000000",
                "check_in": self.check_in.isoformat(),
                "check_out": self.check_out.isoformat(),
                "guest_count": 2,

                # Cố gửi dữ liệu không được phép quyết định.
                "total_price": "1",
                "customer": self.other_user.pk,
                "status": "confirmed",
                "payment_status": "paid",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 201)

        booking = BookingRequest.objects.get(
            pk=response.data["id"]
        )

        self.assertEqual(booking.customer_id, self.user.pk)
        self.assertEqual(booking.total_price, Decimal("500000"))
        self.assertEqual(
            booking.status,
            BookingRequest.Status.PENDING,
        )
        self.assertEqual(
            booking.payment_status,
            BookingRequest.PaymentStatus.UNPAID,
        )
        self.assertTrue(response.data["email_sent"])
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ["booking@example.com"])

    @override_settings(
        EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    )
    def test_guest_can_create_booking_without_an_account(self):
        guest_client = APIClient()
        check_in = self.check_in + timedelta(days=30)
        response = guest_client.post(
            "/api/bookings/",
            {
                "room_type": self.room_type.pk,
                "guest_name": "Khách vãng lai",
                "email": "guest@example.com",
                "phone": "0912345678",
                "check_in": check_in.isoformat(),
                "check_out": (check_in + timedelta(days=1)).isoformat(),
                "guest_count": 1,
            },
            format="json",
        )

        self.assertEqual(response.status_code, 201)
        booking = BookingRequest.objects.get(pk=response.data["id"])
        self.assertIsNone(booking.customer)
        self.assertEqual(booking.status, BookingRequest.Status.PENDING)
        self.assertEqual(str(booking.reference_code), response.data["reference_code"])

    def test_guest_can_check_status_without_exposing_contact_details(self):
        guest_client = APIClient()
        service = Service.objects.create(
            name="Dịch vụ trong trạng thái khách",
            price=700000,
        )
        self.booking.service_usages.create(
            service=service,
            quantity=1,
            unit_price=service.price,
        )
        response = guest_client.get(
            f"/api/bookings/status/{self.booking.reference_code}/"
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["status"], BookingRequest.Status.PENDING)
        self.assertNotIn("email", response.data)
        self.assertNotIn("phone", response.data)
        self.assertNotIn("guest_name", response.data)
        self.assertEqual(
            response.data["estimated_total"],
            Decimal("1200000"),
        )

        self.booking.status = BookingRequest.Status.CONFIRMED
        self.booking.save(update_fields=("status",))
        refreshed = guest_client.get(
            f"/api/bookings/status/{self.booking.reference_code}/"
        )
        self.assertEqual(
            refreshed.data["status"],
            BookingRequest.Status.CONFIRMED,
        )

    def test_can_view_own_booking_detail(self):
        response = self.client.get(
            f"/api/bookings/{self.booking.pk}/"
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["id"], self.booking.pk)
        self.assertEqual(
            response.data["code"],
            self.booking.display_code,
        )

    def test_cannot_view_another_customers_booking_detail(self):
        response = self.client.get(
            f"/api/bookings/{self.other_booking.pk}/"
        )

        self.assertEqual(response.status_code, 404)

    def test_booking_detail_reports_remaining_balance(self):
        self.booking.status = BookingRequest.Status.CHECKED_IN
        self.booking.payment_status = BookingRequest.PaymentStatus.PAID
        self.booking.save(update_fields=("status", "payment_status"))
        BookingPayment.objects.create(
            booking=self.booking,
            amount=self.booking.total_price,
            status=BookingPayment.Status.PAID,
        )
        service = Service.objects.create(
            name="Dịch vụ trong kỳ lưu trú",
            price=175000,
        )
        self.booking.service_usages.create(
            service=service,
            quantity=1,
            unit_price=service.price,
        )

        response = self.client.get(f"/api/bookings/{self.booking.pk}/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.data["payment_summary"]["amount_due"],
            Decimal("175000"),
        )


class AdminAPITests(TestCase):
    def setUp(self):
        User = get_user_model()
        self.staff = User.objects.create_user(
            username="api-test-staff",
            password="staff-password-for-tests",
            is_staff=True,
        )
        self.customer = User.objects.create_user(
            username="api-test-admin-customer",
            password="customer-password-for-tests",
        )
        permissions = Permission.objects.filter(
            content_type__app_label="rooms",
            codename__in=(
                "view_bookingrequest",
                "add_bookingrequest",
                "change_bookingrequest",
                "view_room",
                "view_roomtype",
                "view_service",
            ),
        )
        self.staff.user_permissions.add(*permissions)
        self.client = APIClient()

    def test_customer_cannot_access_admin_api(self):
        token = RefreshToken.for_user(self.customer).access_token
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

        response = self.client.get("/api/admin/dashboard/")

        self.assertEqual(response.status_code, 403)

    def test_room_type_change_is_blocked_for_occupied_or_future_room(self):
        staff = get_user_model().objects.create_superuser(
            username="room-change-admin",
            password="test-password",
        )
        client = APIClient()
        client.force_authenticate(staff)
        source_type = RoomType.objects.create(
            name="Loại phòng hiện tại",
            capacity=2,
            price_per_night=500000,
        )
        replacement_type = RoomType.objects.create(
            name="Loại phòng thay thế",
            capacity=2,
            price_per_night=900000,
        )

        for index, (booking_status, check_in, check_out) in enumerate((
            (
                BookingRequest.Status.CHECKED_IN,
                timezone.localdate() - timedelta(days=1),
                timezone.localdate(),
            ),
            (
                BookingRequest.Status.CONFIRMED,
                timezone.localdate() + timedelta(days=5),
                timezone.localdate() + timedelta(days=6),
            ),
        )):
            room = Room.objects.create(
                number=f"CHANGE{index}",
                room_type=source_type,
            )
            BookingRequest.objects.create(
                room_type=source_type,
                assigned_room=room,
                guest_name=f"Guest {index}",
                phone="0900000000",
                check_in=check_in,
                check_out=check_out,
                guest_count=1,
                nightly_rate=source_type.price_per_night,
                total_price=source_type.price_per_night,
                status=booking_status,
            )

            response = client.patch(
                f"/api/admin/rooms/{room.pk}/",
                {"room_type": replacement_type.pk},
                format="json",
            )

            self.assertEqual(response.status_code, 400)
            room.refresh_from_db()
            self.assertEqual(room.room_type_id, source_type.pk)

    def test_protected_catalog_deletes_return_clear_validation_errors(self):
        staff = get_user_model().objects.create_superuser(
            username="catalog-delete-admin",
            password="test-password",
        )
        client = APIClient()
        client.force_authenticate(staff)
        service = Service.objects.create(
            name="Protected service",
            price=50000,
        )
        room_type = RoomType.objects.create(
            name="Loại phòng bị bảo vệ",
            capacity=2,
            price_per_night=500000,
        )
        booking = BookingRequest.objects.create(
            room_type=room_type,
            guest_name="Protected guest",
            phone="0900000000",
            check_in=timezone.localdate() + timedelta(days=1),
            check_out=timezone.localdate() + timedelta(days=2),
            guest_count=1,
            nightly_rate=room_type.price_per_night,
            total_price=room_type.price_per_night,
        )
        booking.service_usages.create(
            service=service,
            quantity=1,
            unit_price=service.price,
        )
        room = Room.objects.create(number="DELETE001", room_type=room_type)
        booking.assigned_room = room
        booking.save(update_fields=("assigned_room",))

        service_response = client.delete(
            f"/api/admin/services/{service.pk}/"
        )
        room_type_response = client.delete(
            f"/api/admin/room-types/{room_type.pk}/"
        )
        room_response = client.delete(f"/api/admin/rooms/{room.pk}/")

        self.assertEqual(service_response.status_code, 400)
        self.assertIn("ngừng phục vụ", service_response.data["detail"])
        self.assertTrue(Service.objects.filter(pk=service.pk).exists())
        self.assertEqual(room_type_response.status_code, 400)
        self.assertIn("ngừng phục vụ", room_type_response.data["detail"])
        self.assertEqual(room_response.status_code, 400)
        self.assertIn("ngừng phục vụ", room_response.data["detail"])

    def test_service_included_in_package_cannot_be_disabled(self):
        from .models import RoomTypeIncludedService

        staff = get_user_model().objects.create_superuser(
            username="service-admin",
            password="test-password",
        )
        client = APIClient()
        client.force_authenticate(staff)
        service = Service.objects.create(
            name="Included service",
            price=70000,
        )
        room_type = RoomType.objects.create(
            name="Loại phòng gói dịch vụ",
            capacity=2,
            price_per_night=500000,
        )
        RoomTypeIncludedService.objects.create(
            room_type=room_type,
            service=service,
        )

        response = client.patch(
            f"/api/admin/services/{service.pk}/",
            {"is_available": False},
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("gỡ dịch vụ", response.data["is_available"][0])
        service.refresh_from_db()
        self.assertTrue(service.is_available)
        service_queryset = Service.objects.filter(pk=service.pk)
        service_queryset.update(is_available=False)
        public_detail = APIClient().get(
            f"/api/room-types/{room_type.pk}/"
        )
        self.assertEqual(public_detail.status_code, 200)
        self.assertEqual(public_detail.data["included_services"], [])

    def test_room_type_list_query_count_does_not_scale_with_benefit_count(self):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        from .models import RoomTypeIncludedService

        room_type = RoomType.objects.create(
            name="Loại phòng query count",
            capacity=2,
            price_per_night=500000,
        )
        for index in range(8):
            service = Service.objects.create(
                name=f"Prefetch service {index}",
                price=index,
            )
            RoomTypeIncludedService.objects.create(
                room_type=room_type,
                service=service,
            )

        with CaptureQueriesContext(connection) as queries:
            response = APIClient().get("/api/room-types/")

        self.assertEqual(response.status_code, 200)
        self.assertLessEqual(len(queries), 4)

    def test_staff_profile_includes_model_permissions_for_ui_gating(self):
        self.staff.user_permissions.remove(
            Permission.objects.get(
                content_type__app_label="rooms",
                codename="view_service",
            )
        )
        token = RefreshToken.for_user(self.staff).access_token
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

        response = self.client.get("/api/admin/me/")

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data["permissions"]["bookingrequest_view"])
        self.assertFalse(response.data["permissions"]["service_view"])

    def test_staff_without_model_permission_is_denied(self):
        token = RefreshToken.for_user(self.staff).access_token
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        self.staff.user_permissions.clear()

        response = self.client.get("/api/admin/bookings/")

        self.assertEqual(response.status_code, 403)

    def test_staff_with_view_permissions_can_load_dashboard(self):
        token = RefreshToken.for_user(self.staff).access_token
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

        response = self.client.get("/api/admin/dashboard/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["pending_bookings"], 0)
        self.assertEqual(response.data["room_count"], Room.objects.count())

    def test_staff_can_create_phone_booking(self):
        room_type = RoomType.objects.create(
            name="Loại phòng Admin React",
            capacity=2,
            price_per_night=700000,
        )
        Room.objects.create(number="REACT001", room_type=room_type)
        token = RefreshToken.for_user(self.staff).access_token
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        check_in = timezone.localdate() + timedelta(days=8)
        response = self.client.post(
            "/api/admin/bookings/",
            {
                "room_type": room_type.pk,
                "guest_name": "Khách đặt qua lễ tân",
                "phone": "0912345678",
                "check_in": check_in.isoformat(),
                "check_out": (check_in + timedelta(days=2)).isoformat(),
                "guest_count": 2,
            },
            format="json",
        )

        self.assertEqual(response.status_code, 201)
        booking = BookingRequest.objects.get(pk=response.data["booking"]["id"])
        self.assertEqual(booking.channel, BookingRequest.Channel.STAFF)
        self.assertEqual(booking.created_by, self.staff)
        self.assertEqual(booking.total_price, Decimal("1400000"))
        self.assertFalse(response.data["email_sent"])

    def test_staff_can_confirm_and_auto_assign_a_room(self):
        room_type = RoomType.objects.create(
            name="Loại phòng xác nhận Admin React",
            capacity=2,
            price_per_night=700000,
        )
        room = Room.objects.create(number="REACT002", room_type=room_type)
        check_in = timezone.localdate() + timedelta(days=9)
        booking = BookingRequest.objects.create(
            room_type=room_type,
            guest_name="Khách chờ xác nhận",
            phone="0900000000",
            check_in=check_in,
            check_out=check_in + timedelta(days=1),
            guest_count=2,
            nightly_rate=room_type.price_per_night,
            total_price=room_type.price_per_night,
        )
        token = RefreshToken.for_user(self.staff).access_token
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

        response = self.client.post(
            f"/api/admin/bookings/{booking.pk}/actions/",
            {"action": "confirm"},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        booking.refresh_from_db()
        self.assertEqual(booking.status, BookingRequest.Status.CONFIRMED)
        self.assertEqual(booking.assigned_room, room)

    def test_staff_service_usage_marks_paid_room_as_partially_paid(self):
        check_in = timezone.localdate()
        booking = BookingRequest.objects.create(
            room_type=RoomType.objects.create(
                name="Loại phòng dịch vụ sau trả tiền",
                capacity=2,
                price_per_night=500000,
            ),
            guest_name="Khách đang lưu trú",
            phone="0900000002",
            check_in=check_in,
            check_out=check_in + timedelta(days=1),
            guest_count=1,
            nightly_rate=500000,
            total_price=500000,
            status=BookingRequest.Status.CHECKED_IN,
            payment_status=BookingRequest.PaymentStatus.PAID,
        )
        BookingPayment.objects.create(
            booking=booking,
            amount=booking.total_price,
            status=BookingPayment.Status.PAID,
        )
        service = Service.objects.create(
            name="Dịch vụ sau thanh toán API",
            price=85000,
        )
        token = RefreshToken.for_user(self.staff).access_token
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

        response = self.client.post(
            f"/api/admin/bookings/{booking.pk}/services/",
            {"service": service.pk, "quantity": 2},
            format="json",
        )

        self.assertEqual(response.status_code, 201)
        booking.refresh_from_db()
        self.assertEqual(
            booking.payment_status,
            BookingRequest.PaymentStatus.PARTIAL,
        )
        detail = self.client.get(f"/api/admin/bookings/{booking.pk}/")
        self.assertEqual(detail.status_code, 200)
        self.assertEqual(
            detail.data["checkout"]["amount_due"],
            Decimal("170000"),
        )

    def test_staff_cannot_assign_a_room_held_by_pending_payment(self):
        room_type = RoomType.objects.create(
            name="Loại phòng thanh toán Admin React",
            capacity=2,
            price_per_night=700000,
        )
        room = Room.objects.create(number="REACT003", room_type=room_type)
        check_in = timezone.localdate() + timedelta(days=10)
        holder = BookingRequest.objects.create(
            room_type=room_type,
            assigned_room=room,
            guest_name="Khách đang thanh toán",
            phone="0900000000",
            check_in=check_in,
            check_out=check_in + timedelta(days=1),
            guest_count=2,
            nightly_rate=room_type.price_per_night,
            total_price=room_type.price_per_night,
            payment_status=BookingRequest.PaymentStatus.PENDING,
        )
        target = BookingRequest.objects.create(
            room_type=room_type,
            guest_name="Khách cần gán phòng",
            phone="0900000001",
            check_in=check_in,
            check_out=check_in + timedelta(days=1),
            guest_count=2,
            nightly_rate=room_type.price_per_night,
            total_price=room_type.price_per_night,
        )
        token = RefreshToken.for_user(self.staff).access_token
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

        response = self.client.post(
            f"/api/admin/bookings/{target.pk}/actions/",
            {"action": "assign_room", "room_id": room.pk},
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        target.refresh_from_db()
        self.assertIsNone(target.assigned_room_id)
        self.assertEqual(holder.payment_status, BookingRequest.PaymentStatus.PENDING)

    def test_staff_cannot_assign_the_same_room_to_overlapping_confirmed_bookings(self):
        room_type = RoomType.objects.create(
            name="Loại phòng gán trùng Admin React",
            capacity=2,
            price_per_night=700000,
        )
        room = Room.objects.create(number="REACT004", room_type=room_type)
        check_in = timezone.localdate() + timedelta(days=11)
        holder = BookingRequest.objects.create(
            room_type=room_type,
            assigned_room=room,
            guest_name="Khách đã được xếp phòng",
            phone="0900000000",
            check_in=check_in,
            check_out=check_in + timedelta(days=2),
            guest_count=2,
            nightly_rate=room_type.price_per_night,
            total_price=room_type.price_per_night * 2,
            status=BookingRequest.Status.CONFIRMED,
        )
        target = BookingRequest.objects.create(
            room_type=room_type,
            guest_name="Khách cần xếp phòng",
            phone="0900000001",
            check_in=check_in + timedelta(days=1),
            check_out=check_in + timedelta(days=3),
            guest_count=2,
            nightly_rate=room_type.price_per_night,
            total_price=room_type.price_per_night * 2,
            status=BookingRequest.Status.CONFIRMED,
        )
        token = RefreshToken.for_user(self.staff).access_token
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

        response = self.client.post(
            f"/api/admin/bookings/{target.pk}/actions/",
            {"action": "assign_room", "room_id": room.pk},
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        target.refresh_from_db()
        self.assertIsNone(target.assigned_room_id)
        self.assertEqual(holder.assigned_room, room)

    def test_pending_unpaid_assignment_does_not_reserve_the_room(self):
        room_type = RoomType.objects.create(
            name="Loại phòng pending chưa trả Admin React",
            capacity=2,
            price_per_night=700000,
        )
        room = Room.objects.create(number="REACT005", room_type=room_type)
        check_in = timezone.localdate() + timedelta(days=13)
        holder = BookingRequest.objects.create(
            room_type=room_type,
            assigned_room=room,
            guest_name="Đơn chờ đã xếp phòng",
            phone="0900000000",
            check_in=check_in,
            check_out=check_in + timedelta(days=1),
            guest_count=2,
            nightly_rate=room_type.price_per_night,
            total_price=room_type.price_per_night,
            status=BookingRequest.Status.PENDING,
        )
        target = BookingRequest.objects.create(
            room_type=room_type,
            guest_name="Đơn chờ cần xếp phòng",
            phone="0900000001",
            check_in=check_in,
            check_out=check_in + timedelta(days=1),
            guest_count=2,
            nightly_rate=room_type.price_per_night,
            total_price=room_type.price_per_night,
            status=BookingRequest.Status.PENDING,
        )
        token = RefreshToken.for_user(self.staff).access_token
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

        response = self.client.post(
            f"/api/admin/bookings/{target.pk}/actions/",
            {"action": "assign_room", "room_id": room.pk},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        target.refresh_from_db()
        self.assertEqual(target.assigned_room, room)
        self.assertEqual(holder.assigned_room, room)

        availability = self.client.get(
            "/api/room-types/",
            {
                "check_in": check_in.isoformat(),
                "check_out": (check_in + timedelta(days=1)).isoformat(),
                "guest_count": 2,
            },
        )

        self.assertEqual(availability.status_code, 200)
        self.assertIn(room_type.pk, [item["id"] for item in availability.data])

    def test_admin_search_matches_display_booking_code(self):
        room_type = RoomType.objects.create(
            name="Phòng Đôi Tiêu Chuẩn",
            capacity=2,
            price_per_night=700000,
        )
        check_in = timezone.localdate() + timedelta(days=12)
        booking = BookingRequest.objects.create(
            room_type=room_type,
            guest_name="Khách tìm theo mã",
            phone="0900000000",
            check_in=check_in,
            check_out=check_in + timedelta(days=1),
            guest_count=2,
            nightly_rate=room_type.price_per_night,
            total_price=room_type.price_per_night,
        )
        token = RefreshToken.for_user(self.staff).access_token
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

        response = self.client.get(
            "/api/admin/bookings/",
            {"search": booking.display_code.lower()},
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual([item["id"] for item in response.data], [booking.pk])

    def test_admin_booking_list_includes_services_in_estimated_total(self):
        room_type = RoomType.objects.create(
            name="Loại phòng tổng Admin React",
            capacity=2,
            price_per_night=500000,
        )
        check_in = timezone.localdate() + timedelta(days=14)
        booking = BookingRequest.objects.create(
            room_type=room_type,
            guest_name="Khách tổng dự kiến",
            phone="0900000002",
            check_in=check_in,
            check_out=check_in + timedelta(days=1),
            guest_count=2,
            nightly_rate=room_type.price_per_night,
            total_price=room_type.price_per_night,
        )
        service = Service.objects.create(
            name="Dịch vụ tổng Admin",
            price=700000,
        )
        booking.service_usages.create(
            service=service,
            quantity=1,
            unit_price=service.price,
        )

        token = RefreshToken.for_user(self.staff).access_token
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

        response = self.client.get(
            "/api/admin/bookings/",
            {"search": booking.display_code},
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data), 1)
        self.assertEqual(
            response.data[0]["total_price"],
            "500000",
        )
        self.assertEqual(
            response.data[0]["estimated_total"],
            Decimal("1200000"),
        )

    def test_staff_login_issues_access_token_without_exposing_refresh_token(self):
        client = Client(enforce_csrf_checks=False)

        response = client.post(
            "/api/admin/auth/login/",
            {
                "username": self.staff.username,
                "password": "staff-password-for-tests",
            },
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertIn("access", response.json())
        self.assertNotIn("refresh", response.json())
        self.assertIn("admin_refresh_token", client.session)

    def test_customer_cannot_login_to_admin(self):
        client = Client(enforce_csrf_checks=False)

        response = client.post(
            "/api/admin/auth/login/",
            {
                "username": self.customer.username,
                "password": "customer-password-for-tests",
            },
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 401)


@override_settings(DEBUG=True)
class DemoPaymentAPITests(TestCase):
    def setUp(self):
        User = get_user_model()
        self.customer = User.objects.create_user(username="demo-payment-customer")
        self.other_customer = User.objects.create_user(
            username="demo-payment-other",
        )
        self.room_type = RoomType.objects.create(
            name="Loại phòng demo thanh toán",
            capacity=2,
            price_per_night=500000,
        )
        check_in = timezone.localdate() + timedelta(days=14)
        self.booking = BookingRequest.objects.create(
            customer=self.customer,
            room_type=self.room_type,
            guest_name="Khách demo thanh toán",
            phone="0900000000",
            check_in=check_in,
            check_out=check_in + timedelta(days=1),
            guest_count=2,
            nightly_rate=self.room_type.price_per_night,
            total_price=self.room_type.price_per_night,
        )
        self.client = APIClient()
        token = RefreshToken.for_user(self.customer).access_token
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

    def test_demo_outcome_does_not_change_booking_payment(self):
        url = f"/api/bookings/{self.booking.pk}/demo-payment/"
        started = self.client.post(
            url,
            {"action": "start", "method": "momo"},
            format="json",
        )

        self.assertEqual(started.status_code, 200)
        attempt = started.data["attempt"]
        result = self.client.post(
            url,
            {
                "action": "simulate",
                "token": attempt["token"],
                "outcome": "success",
            },
            format="json",
        )

        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.data["attempt"]["status"], "success")
        self.booking.refresh_from_db()
        self.assertEqual(
            self.booking.payment_status,
            BookingRequest.PaymentStatus.UNPAID,
        )
        self.assertFalse(self.booking.payment_attempts.exists())

    def test_demo_payment_is_scoped_to_booking_owner(self):
        token = RefreshToken.for_user(self.other_customer).access_token
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

        response = self.client.get(
            f"/api/bookings/{self.booking.pk}/demo-payment/"
        )

        self.assertEqual(response.status_code, 404)

    def test_demo_payment_is_blocked_while_real_payment_is_pending(self):
        self.booking.payment_status = BookingRequest.PaymentStatus.PENDING
        self.booking.save(update_fields=("payment_status",))

        response = self.client.get(
            f"/api/bookings/{self.booking.pk}/demo-payment/"
        )

        self.assertEqual(response.status_code, 400)