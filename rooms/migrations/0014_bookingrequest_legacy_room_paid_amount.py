from django.db import migrations, models
from django.db.models import Sum


def preserve_legacy_room_payments(apps, schema_editor):
    Booking = apps.get_model("rooms", "BookingRequest")
    Payment = apps.get_model("rooms", "BookingPayment")
    CounterPayment = apps.get_model("rooms", "BookingCounterPayment")

    database = schema_editor.connection.alias

    bookings = Booking.objects.using(database).filter(
        payment_status__in=("paid", "partial"),
        legacy_room_paid_amount=0,
    )

    for booking in bookings.iterator():
        momo_paid = (
            Payment.objects.using(database)
            .filter(
                booking_id=booking.pk,
                status="paid",
            )
            .aggregate(total=Sum("amount"))["total"]
            or 0
        )

        counter_paid = (
            CounterPayment.objects.using(database)
            .filter(booking_id=booking.pk)
            .aggregate(total=Sum("amount"))["total"]
            or 0
        )

        # Giữ lại tiền phòng mà logic cũ đang coi là đã trả,
        # chỉ khi không có khoản thu thực tế để đối chiếu.
        if momo_paid + counter_paid == 0:
            Booking.objects.using(database).filter(
                pk=booking.pk,
            ).update(
                legacy_room_paid_amount=booking.total_price,
            )


class Migration(migrations.Migration):
    dependencies = [
        ("rooms", "0013_track_partial_booking_payments"),
    ]

    operations = [
        migrations.AddField(
            model_name="bookingrequest",
            name="legacy_room_paid_amount",
            field=models.DecimalField(
                verbose_name="Tiền phòng ghi nhận từ dữ liệu cũ (VNĐ)",
                max_digits=12,
                decimal_places=0,
                default=0,
                editable=False,
            ),
        ),
        migrations.RunPython(
            preserve_legacy_room_payments,
            migrations.RunPython.noop,
        ),
    ]