from .models import RoomTypeIncludedService


def build_included_services_snapshot(
    room_type,
    check_in,
    check_out,
    guest_count,
):
    nights = (check_out - check_in).days

    if nights < 1 or guest_count < 1:
        raise ValueError("Ngày lưu trú hoặc số khách không hợp lệ.")

    snapshot = []

    if "included_services" in getattr(
        room_type,
        "_prefetched_objects_cache",
        {},
    ):
        included_services = room_type.included_services.all()
    else:
        included_services = (
            room_type.included_services
            .select_related("service")
            .order_by("pk")
        )

    for item in included_services:
        if not item.service.is_available:
            continue

        scope = item.allowance_scope

        if scope == (
            RoomTypeIncludedService.AllowanceScope.PER_GUEST_PER_NIGHT
        ):
            multiplier = guest_count * nights
        elif scope == (
            RoomTypeIncludedService.AllowanceScope.PER_ROOM_PER_NIGHT
        ):
            multiplier = nights
        elif scope == RoomTypeIncludedService.AllowanceScope.PER_STAY:
            multiplier = 1
        else:
            raise ValueError("Phạm vi dịch vụ đi kèm không hợp lệ.")

        snapshot.append({
            "service_id": item.service_id,
            "service_name": item.service.name,
            "quantity": item.quantity,
            "allowance_scope": scope,
            "allowance_scope_display": (
                item.get_allowance_scope_display()
            ),
            "total_quantity": item.quantity * multiplier,
        })

    return snapshot