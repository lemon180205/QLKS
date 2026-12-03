import uuid
from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models
from django.db.models import F, Q
from django.utils import timezone
from django.utils.text import slugify

class RoomType(models.Model):
    class Tier(models.TextChoices):
        STANDARD = "standard", "Phòng thường"
        VIP = "vip", "Phòng VIP"

    name = models.CharField(
        "Tên loại phòng",
        max_length=100,
        unique=True,
    )
    tier = models.CharField(
        "Phân hạng",
        max_length=10,
        choices=Tier.choices,
        default=Tier.STANDARD,
    )
    capacity = models.PositiveSmallIntegerField(
        "Số khách tối đa",
        validators=[MinValueValidator(1)],
    )
    price_per_night = models.DecimalField(
        "Giá mỗi đêm (VNĐ)",
        max_digits=12,
        decimal_places=0,
        validators=[MinValueValidator(1)],
    )
    description = models.TextField(
        "Mô tả",
        blank=True,
    )
    image = models.ImageField(
        "Ảnh đại diện",
        upload_to="room_types/",
        blank=True,
    )

    class Meta:
        verbose_name = "Loại phòng"
        verbose_name_plural = "Loại phòng"
        ordering = ["price_per_night", "name"]

    def __str__(self):
        return self.name


class Room(models.Model):
    class Status(models.TextChoices):
        READY = "ready", "Sẵn sàng"
        CLEANING = "cleaning", "Đang dọn"
        MAINTENANCE = "maintenance", "Bảo trì"

    number = models.CharField(
        "Số phòng",
        max_length=10,
        unique=True,
    )
    room_type = models.ForeignKey(
        RoomType,
        on_delete=models.PROTECT,
        related_name="rooms",
        verbose_name="Loại phòng",
    )
    floor = models.PositiveSmallIntegerField(
        "Tầng",
        default=1,
    )
    status = models.CharField(
        "Trạng thái",
        max_length=20,
        choices=Status.choices,
        default=Status.READY,
    )

    class Meta:
        verbose_name = "Phòng"
        verbose_name_plural = "Phòng"
        ordering = ["number"]

    def clean(self):
        super().clean()
        if not self.pk or not self.room_type_id:
            return

        original = Room.objects.filter(pk=self.pk).values_list(
            "room_type_id",
            flat=True,
        ).first()
        if original is None or original == self.room_type_id:
            return

        today = timezone.localdate()
        has_reservations = BookingRequest.objects.filter(
            assigned_room_id=self.pk,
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
            raise ValidationError({
                "room_type": (
                    "Không thể đổi loại phòng khi phòng đang có khách "
                    "hoặc đã được gán cho đơn đặt phòng sắp tới."
                )
            })

    def __str__(self):
        return f"Phòng {self.number}"


class Service(models.Model):
    class Category(models.TextChoices):
        DINING = "dining", "Ăn uống"
        LAUNDRY = "laundry", "Giặt ủi"
        OTHER = "other", "Khác"

    name = models.CharField("Tên dịch vụ", max_length=100, unique=True)
    category = models.CharField(
        "Danh mục",
        max_length=20,
        choices=Category.choices,
        default=Category.OTHER,
    )
    description = models.TextField("Mô tả", blank=True)
    price = models.DecimalField(
        "Giá dịch vụ (VNĐ)",
        max_digits=12,
        decimal_places=0,
        validators=[MinValueValidator(0)],
    )
    is_available = models.BooleanField("Đang phục vụ", default=True)

    class Meta:
        verbose_name = "Dịch vụ"
        verbose_name_plural = "Dịch vụ"
        ordering = ["category", "name"]

    def clean(self):
        super().clean()
        if (
            self.pk
            and not self.is_available
            and Service.objects.filter(
                pk=self.pk,
                is_available=True,
                included_in_room_types__isnull=False,
            ).exists()
        ):
            raise ValidationError({
                "is_available": (
                    "Hãy gỡ dịch vụ khỏi các gói phòng trước khi ngừng phục vụ."
                )
            })

    def __str__(self):
        return self.name


class BookingServiceUsage(models.Model):
    class Source(models.TextChoices):
        BOOKING = "booking", "Khách chọn khi đặt phòng"
        STAY = "stay", "Phát sinh trong lúc lưu trú"

    source = models.CharField(
        "Nguồn ghi nhận",
        max_length=10,
        choices=Source.choices,
        default=Source.STAY,
        editable=False,
    )
    booking = models.ForeignKey(
        "BookingRequest",
        on_delete=models.PROTECT,
        related_name="service_usages",
        verbose_name="Yêu cầu đặt phòng",
    )
    service = models.ForeignKey(
        Service,
        on_delete=models.PROTECT,
        related_name="booking_usages",
        verbose_name="Dịch vụ",
    )
    quantity = models.PositiveIntegerField(
        "Số lượng",
        validators=[MinValueValidator(1)],
    )
    unit_price = models.DecimalField(
        "Đơn giá tại thời điểm sử dụng (VNĐ)",
        max_digits=12,
        decimal_places=0,
        validators=[MinValueValidator(0)],
        editable=False,
    )
    used_at = models.DateTimeField(
        "Thời điểm sử dụng",
        auto_now_add=True,
    )

    class Meta:
        verbose_name = "Dịch vụ phát sinh"
        verbose_name_plural = "Dịch vụ phát sinh"
        ordering = ["used_at", "pk"]
        constraints = [
            models.CheckConstraint(
                condition=Q(quantity__gt=0),
                name="booking_service_quantity_positive",
            ),
            models.CheckConstraint(
                condition=Q(unit_price__gte=0),
                name="booking_service_unit_price_nonnegative",
            ),
        ]

    def __str__(self):
        return f"{self.service} x {self.quantity} - {self.booking}"


class BookingRequest(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Chờ xác nhận"
        CONFIRMED = "confirmed", "Đã xác nhận"
        CHECKED_IN = "checked_in", "Đang lưu trú"
        CHECKED_OUT = "checked_out", "Đã trả phòng"
        CANCELLED = "cancelled", "Đã hủy"

    class Channel(models.TextChoices):
        WEBSITE = "website", "Website"
        STAFF = "staff", "Lễ tân"

    class PaymentStatus(models.TextChoices):
        UNPAID = "unpaid", "Chưa thanh toán"
        PENDING = "pending", "Đang thanh toán"
        PARTIAL = "partial", "Thanh toán một phần"
        PAID = "paid", "Đã thanh toán"
        FAILED = "failed", "Thanh toán thất bại"
        AT_HOTEL = "at_hotel", "Thanh toán tại khách sạn"

    

    room_type = models.ForeignKey(
        RoomType,
        on_delete=models.PROTECT,
        related_name="booking_requests",
        verbose_name="Loại phòng",
    )

    assigned_room = models.ForeignKey(
        Room,
        on_delete=models.PROTECT,
        related_name="assigned_bookings",
        null=True,
        blank=True,
        verbose_name="Phòng được gán",
    )
    reference_code = models.UUIDField(
        "Mã yêu cầu",
        default=uuid.uuid4,
        unique=True,
        editable=False,
    )
    guest_name = models.CharField("Tên khách", max_length=120)
    email = models.EmailField("Email", blank=True)
    phone = models.CharField("Số điện thoại", max_length=20)
    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name="hotel_bookings",
        null=True,
        blank=True,
        verbose_name="Tài khoản khách",
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name="created_hotel_bookings",
        null=True,
        blank=True,
        editable=False,
        verbose_name="Nhân viên tạo",
    )
    channel = models.CharField(
        "Kênh đặt phòng",
        max_length=10,
        choices=Channel.choices,
        default=Channel.WEBSITE,
    )
    check_in = models.DateField("Ngày nhận phòng")
    check_out = models.DateField("Ngày trả phòng")
    actual_check_in = models.DateTimeField(
        "Thời gian nhận phòng thực tế",
        null=True,
        blank=True,
        editable=False,
    )

    actual_check_out = models.DateTimeField(
        "Thời gian trả phòng thực tế",
        null=True,
        blank=True,
        editable=False,
    )

    guest_count = models.PositiveSmallIntegerField(
        "Số khách",
        validators=[MinValueValidator(1)],
    )
    nightly_rate = models.DecimalField(
        "Giá mỗi đêm tại thời điểm đặt (VNĐ)",
        max_digits=12,
        decimal_places=0,
    )
    legacy_room_paid_amount = models.DecimalField(
        "Tiền phòng ghi nhận từ dữ liệu cũ (VNĐ)",
        max_digits=12,
        decimal_places=0,
        default=0,
        editable=False,
    )
    included_services_snapshot = models.JSONField(
        "Quyền lợi đi kèm tại thời điểm đặt",
        default=list,
        blank=True,
        editable=False,
    )
    total_price = models.DecimalField(
        "Tổng tiền dự kiến (VNĐ)",
        max_digits=12,
        decimal_places=0,
    )
    status = models.CharField(
        "Trạng thái",
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
    )
    payment_status = models.CharField(
        "Trạng thái thanh toán",
        max_length=10,
        choices=PaymentStatus.choices,
        default=PaymentStatus.UNPAID,
    )
    created_at = models.DateTimeField("Ngày gửi yêu cầu", auto_now_add=True)

    class Meta:
        verbose_name = "Yêu cầu đặt phòng"
        verbose_name_plural = "Yêu cầu đặt phòng"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=Q(check_out__gt=F("check_in")),
                name="booking_checkout_after_checkin",
            ),
            models.CheckConstraint(
                condition=Q(guest_count__gte=1),
                name="booking_guest_count_positive",
            ),
        ]

    @property
    def display_code(self):
        if not self.pk:
            return "Chưa tạo mã"

        normalized_name = slugify(
            self.room_type.name.replace("đ", "d").replace("Đ", "D")
        )

        words = normalized_name.split("-")
        prefix = "".join(
            word[0].upper()
            for word in words
            if word
        )

        prefix = prefix or "PH"

        return f"{prefix}{self.pk:06d}"

    def __str__(self):
        return f"{self.guest_name} - {self.room_type} ({self.check_in})"


class BookingPayment(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Đang thanh toán"
        PAID = "paid", "Đã thanh toán"
        FAILED = "failed", "Thanh toán thất bại"

    booking = models.ForeignKey(
        BookingRequest,
        on_delete=models.PROTECT,
        related_name="payment_attempts",
        verbose_name="Yêu cầu đặt phòng",
    )
    order_id = models.UUIDField("Mã giao dịch", default=uuid.uuid4, unique=True)
    request_id = models.UUIDField("Mã yêu cầu MoMo", default=uuid.uuid4, unique=True)
    amount = models.DecimalField("Số tiền (VNĐ)", max_digits=12, decimal_places=0)
    room_amount = models.DecimalField(
        "Tiền phòng được phân bổ (VNĐ)",
        max_digits=12,
        decimal_places=0,
        default=0,
    )
    service_amount = models.DecimalField(
        "Tiền dịch vụ được phân bổ (VNĐ)",
        max_digits=12,
        decimal_places=0,
        default=0,
    )
    pay_url = models.URLField("Đường dẫn thanh toán", max_length=500, blank=True)
    status = models.CharField(
        "Trạng thái",
        max_length=10,
        choices=Status.choices,
        default=Status.PENDING,
    )
    transaction_id = models.CharField(
        "Mã giao dịch MoMo",
        max_length=64,
        blank=True,
    )
    created_at = models.DateTimeField("Ngày tạo", auto_now_add=True)
    paid_at = models.DateTimeField("Ngày thanh toán", null=True, blank=True)
    failed_at = models.DateTimeField(
        "Thời điểm thanh toán thất bại",
        null=True,
        blank=True,
    )

    class Meta:
        verbose_name = "Giao dịch thanh toán"
        verbose_name_plural = "Giao dịch thanh toán"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=Q(amount__gt=0),
                name="booking_payment_amount_positive",
            ),
        ]

    def __str__(self):
        return f"{self.order_id} - {self.get_status_display()}"


class BookingCounterPayment(models.Model):
    class Method(models.TextChoices):
        CASH = "cash", "Tiền mặt"
        BANK_TRANSFER = "bank_transfer", "Chuyển khoản"
        CARD = "card", "Thẻ"

    booking = models.OneToOneField(
        BookingRequest,
        on_delete=models.PROTECT,
        related_name="counter_payment",
        verbose_name="Yêu cầu đặt phòng",
    )
    amount = models.DecimalField(
        "Số tiền đã thu (VNĐ)",
        max_digits=24,
        decimal_places=0,
    )
    room_amount = models.DecimalField(
        "Tiền phòng thu tại quầy (VNĐ)",
        max_digits=24,
        decimal_places=0,
        validators=[MinValueValidator(0)],
    )
    service_amount = models.DecimalField(
        "Tiền dịch vụ thu tại quầy (VNĐ)",
        max_digits=24,
        decimal_places=0,
        validators=[MinValueValidator(0)],
    )
    method = models.CharField(
        "Phương thức thu",
        max_length=20,
        choices=Method.choices,
    )
    received_at = models.DateTimeField(
        "Thời điểm thu",
        auto_now_add=True,
    )
    received_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name="hotel_counter_payments",
        null=True,
        blank=True,
        verbose_name="Nhân viên thu",
    )

    class Meta:
        verbose_name = "Khoản thu tại quầy"
        verbose_name_plural = "Khoản thu tại quầy"
        ordering = ["-received_at"]
        constraints = [
            models.CheckConstraint(
                condition=Q(amount__gt=0),
                name="booking_counter_payment_amount_positive",
            ),
            models.CheckConstraint(
                condition=Q(room_amount__gte=0) & Q(service_amount__gte=0),
                name="booking_counter_payment_parts_nonnegative",
            ),
            models.CheckConstraint(
                condition=Q(amount=F("room_amount") + F("service_amount")),
                name="booking_counter_payment_parts_match_amount",
            ),
        ]

    def __str__(self):
        return f"{self.booking} - {self.amount:,.0f} VNĐ"

class RoomTypeIncludedService(models.Model):
    class AllowanceScope(models.TextChoices):
        PER_GUEST_PER_NIGHT = (
            "guest_night",
            "Mỗi khách / mỗi đêm",
        )
        PER_ROOM_PER_NIGHT = (
            "room_night",
            "Mỗi phòng / mỗi đêm",
        )
        PER_STAY = (
            "stay",
            "Mỗi kỳ lưu trú",
        )

    room_type = models.ForeignKey(
        RoomType,
        on_delete=models.CASCADE,
        related_name="included_services",
        verbose_name="Loại phòng",
    )
    service = models.ForeignKey(
        Service,
        on_delete=models.PROTECT,
        related_name="included_in_room_types",
        verbose_name="Dịch vụ",
    )
    quantity = models.PositiveIntegerField(
        "Số lượng đã bao gồm",
        default=1,
    )
    allowance_scope = models.CharField(
        "Phạm vi áp dụng",
        max_length=20,
        choices=AllowanceScope.choices,
        default=AllowanceScope.PER_STAY,
    )

    class Meta:
        verbose_name = "Dịch vụ đi kèm loại phòng"
        verbose_name_plural = "Dịch vụ đi kèm loại phòng"
        constraints = [
            models.UniqueConstraint(
                fields=("room_type", "service"),
                name="unique_room_type_included_service",
            ),
            models.CheckConstraint(
                condition=Q(quantity__gte=1),
                name="included_service_quantity_positive",
            ),
        ]

    def __str__(self):
        return f"{self.room_type} — {self.service}"

class HotelAmenity(models.Model):
    class Category(models.TextChoices):
        INTERNET = "internet", "Internet"
        PARKING = "parking", "Chỗ đỗ xe"
        RECEPTION = "reception", "Lễ tân"
        DINING = "dining", "Ăn uống"
        CLEANING = "cleaning", "Vệ sinh và giặt ủi"
        SAFETY = "safety", "An toàn và an ninh"
        COMMON = "common", "Khu vực chung"
        TRANSPORT = "transport", "Đưa đón"
        WELLNESS = "wellness", "Thư giãn và giải trí"
        OTHER = "other", "Tiện nghi khác"

    class FeePolicy(models.TextChoices):
        FREE = "free", "Miễn phí"
        PAID = "paid", "Có phụ phí"
        CONDITIONAL = "conditional", "Theo điều kiện áp dụng"

    name = models.CharField(
        "Tên tiện nghi",
        max_length=120,
    )
    category = models.CharField(
        "Nhóm tiện nghi",
        max_length=20,
        choices=Category.choices,
        default=Category.OTHER,
    )
    fee_policy = models.CharField(
        "Chính sách phí",
        max_length=20,
        choices=FeePolicy.choices,
        default=FeePolicy.CONDITIONAL,
    )
    description = models.TextField(
        "Mô tả và điều kiện sử dụng",
        blank=True,
        default="",
    )
    linked_service = models.ForeignKey(
        Service,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="hotel_amenities",
        verbose_name="Dịch vụ tính phí liên quan",
    )
    is_featured = models.BooleanField(
        "Hiện trong tiện nghi nổi bật",
        default=False,
    )
    is_available = models.BooleanField(
        "Đang cung cấp",
        default=True,
    )
    sort_order = models.PositiveIntegerField(
        "Thứ tự hiển thị",
        default=0,
    )

    class Meta:
        verbose_name = "Tiện nghi chung"
        verbose_name_plural = "Tiện nghi chung"
        ordering = ("sort_order", "name", "pk")

    def __str__(self):
        return self.name

class RoomTypeImage(models.Model):
    room_type = models.ForeignKey(
        RoomType,
        on_delete=models.CASCADE,
        related_name="gallery_images",
        verbose_name="Loại phòng",
    )
    image = models.ImageField(
        "Ảnh phòng",
        upload_to="room_types/gallery/",
    )
    caption = models.CharField(
        "Mô tả ảnh",
        max_length=200,
        blank=True,
        default="",
    )
    sort_order = models.PositiveIntegerField(
        "Thứ tự hiển thị",
        default=0,
    )

    class Meta:
        verbose_name = "Ảnh loại phòng"
        verbose_name_plural = "Thư viện ảnh loại phòng"
        ordering = ("sort_order", "pk")

    def __str__(self):
        return f"{self.room_type} — Ảnh {self.pk or 'mới'}"