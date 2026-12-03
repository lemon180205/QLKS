from django.middleware.csrf import get_token
from django.core.exceptions import ObjectDoesNotExist
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect

from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.views import TokenObtainPairView


SESSION_TOKEN_KEY = "customer_refresh_token"


class CsrfTokenAPIView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        return Response({
            "csrfToken": get_token(request),
        })


@method_decorator(csrf_protect, name="dispatch")
class SessionLoginAPIView(TokenObtainPairView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request, *args, **kwargs):
        response = super().post(request, *args, **kwargs)

        if response.status_code == 200:
            refresh_token = response.data.pop("refresh")

            request.session.cycle_key()
            request.session[SESSION_TOKEN_KEY] = refresh_token

        return response


@method_decorator(csrf_protect, name="dispatch")
class SessionRefreshAPIView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        refresh_token = request.session.get(SESSION_TOKEN_KEY)

        if not refresh_token:
            return Response(
                {"detail": "Chưa có phiên đăng nhập."},
                status=401,
            )

        serializer = TokenRefreshSerializer(data={
            "refresh": refresh_token,
        })

        try:
            serializer.is_valid(raise_exception=True)
        except (InvalidToken, TokenError, ObjectDoesNotExist):
            request.session.pop(SESSION_TOKEN_KEY, None)

            return Response(
                {
                    "detail": (
                        "Phiên đăng nhập không còn hợp lệ. "
                        "Vui lòng đăng nhập lại."
                    )
                },
                status=401,
            )

        tokens = serializer.validated_data

        if "refresh" in tokens:
            request.session[SESSION_TOKEN_KEY] = tokens["refresh"]

        return Response({
            "access": tokens["access"],
        })


@method_decorator(csrf_protect, name="dispatch")
class SessionLogoutAPIView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        request.session.pop(SESSION_TOKEN_KEY, None)

        return Response({
            "detail": "Đã đăng xuất.",
        })