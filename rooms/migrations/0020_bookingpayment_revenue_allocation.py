from decimal import Decimal

from django.db import migrations, models


def allocate_existing_payments(apps, schema_editor):
    BookingRequest = apps.get_model("rooms", "BookingRequest")
    BookingPayment = apps.get_model("rooms", "BookingPayment")
    BookingCounterPayment = apps.get_model(
        "rooms",
        "BookingCounterPayment",
    )
    database = schema_editor.connection.alias

    for booking in BookingRequest.objects.using(database).all().iterator():
        room_remaining = max(
            booking.total_price - booking.legacy_room_paid_amount,
            Decimal("0"),
        )
        events = []
        payments = BookingPayment.objects.using(database).filter(
            booking_id=booking.pk,
            status__in=("paid", "pending"),
        )
        for payment in payments.iterator():
            received_at = payment.paid_at or payment.created_at
            events.append((received_at, 0, payment.pk, "momo", payment))

        counter_payment = (
            BookingCounterPayment.objects.using(database)
            .filter(booking_id=booking.pk)
            .first()
        )
        if counter_payment:
            events.append((
                counter_payment.received_at,
                1,
                counter_payment.pk,
                "counter",
                counter_payment,
            ))

        for _, _, _, source, receipt in sorted(events):
            if source == "counter":
                room_amount = receipt.room_amount
            else:
                room_amount = min(receipt.amount, room_remaining)
                service_amount = receipt.amount - room_amount
                BookingPayment.objects.using(database).filter(
                    pk=receipt.pk,
                ).update(
                    room_amount=room_amount,
                    service_amount=service_amount,
                )
            room_remaining = max(
                room_remaining - room_amount,
                Decimal("0"),
            )


class Migration(migrations.Migration):
    dependencies = [
        ("rooms", "0019_roomtypeimage"),
    ]

    operations = [
        migrations.AddField(
            model_name="bookingpayment",
            name="room_amount",
            field=models.DecimalField(
                decimal_places=0,
                default=0,
                max_digits=12,
                verbose_name="Tiền phòng được phân bổ (VNĐ)",
            ),
        ),
        migrations.AddField(
            model_name="bookingpayment",
            name="service_amount",
            field=models.DecimalField(
                decimal_places=0,
                default=0,
                max_digits=12,
                verbose_name="Tiền dịch vụ được phân bổ (VNĐ)",
            ),
        ),
        migrations.RunPython(
            allocate_existing_payments,
            migrations.RunPython.noop,
        ),
    ]
