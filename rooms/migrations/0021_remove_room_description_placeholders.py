from django.db import migrations


def remove_placeholders(apps, schema_editor):
    RoomType = apps.get_model("rooms", "RoomType")
    database = schema_editor.connection.alias

    placeholders = (
        "Thông tin chi tiết đang được cập nhật.",
        "[Số m²",
        "[Số m2",
    )
    for room_type in RoomType.objects.using(database).all().iterator():
        if any(value.casefold() in room_type.description.casefold() for value in placeholders):
            RoomType.objects.using(database).filter(pk=room_type.pk).update(
                description="",
            )


class Migration(migrations.Migration):
    dependencies = [
        ("rooms", "0020_bookingpayment_revenue_allocation"),
    ]

    operations = [
        migrations.RunPython(
            remove_placeholders,
            migrations.RunPython.noop,
        ),
    ]
