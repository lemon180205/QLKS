from django.conf import settings
from django.http import FileResponse, Http404


def react_app(request):
    index_file = settings.BASE_DIR / "frontend" / "dist" / "index.html"
    if not index_file.is_file():
        raise Http404(
            "React build is missing. Build frontend/dist before deployment."
        )
    return FileResponse(index_file.open("rb"), content_type="text/html")
