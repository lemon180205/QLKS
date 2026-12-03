from django.db import transaction
from django.db.models.signals import post_delete, pre_save
from django.dispatch import receiver

from .models import RoomType, RoomTypeImage


def delete_storage_file_on_commit(storage, name):
    if name:
        transaction.on_commit(lambda: storage.delete(name))


def remove_replaced_image(sender, instance, **kwargs):
    if not instance.pk:
        return

    old_name = sender.objects.filter(pk=instance.pk).values_list(
        "image",
        flat=True,
    ).first()
    if old_name and old_name != instance.image.name:
        field = sender._meta.get_field("image")
        delete_storage_file_on_commit(field.storage, old_name)


def remove_deleted_image(sender, instance, **kwargs):
    if instance.image:
        delete_storage_file_on_commit(
            instance.image.storage,
            instance.image.name,
        )


for image_model in (RoomType, RoomTypeImage):
    pre_save.connect(
        remove_replaced_image,
        sender=image_model,
        dispatch_uid=f"{image_model._meta.label_lower}_remove_replaced_image",
    )
    post_delete.connect(
        remove_deleted_image,
        sender=image_model,
        dispatch_uid=f"{image_model._meta.label_lower}_remove_deleted_image",
    )
