from django.middleware.csrf import get_token
from django.contrib.auth import get_user_model
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect
from rest_framework_simplejwt.settings import api_settings
from rest_framework_simplejwt.tokens import RefreshToken
from django.core.exceptions import ObjectDoesNotExist
from rest_framework import status
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from rest_framework_simplejwt.views import TokenObtainPairView
from rest_framework.views import APIView

ADMIN_SESSION_TOKEN_KEY = "admin_refresh_token"


class StaffTokenObtainPairSerializer(TokenObtainPairSerializer):
    def validate(self, attrs):
        data = super().validate(attrs)
        if not self.user.is_staff:
            raise AuthenticationFailed("Tài khoản không có quyền nhân viên.")
        return data


@method_decorator(csrf_protect, name="dispatch")
class StaffSessionLoginAPIView(TokenObtainPairView):
    serializer_class = StaffTokenObtainPairSerializer
    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request, *args, **kwargs):
        response = super().post(request, *args, **kwargs)
        if response.status_code == status.HTTP_200_OK:
            refresh_token = response.data.pop("refresh")
            request.session.cycle_key()
            request.session[ADMIN_SESSION_TOKEN_KEY] = refresh_token
        return response


@method_decorator(csrf_protect, name="dispatch")
class StaffSessionRefreshAPIView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        refresh_token = request.session.get(ADMIN_SESSION_TOKEN_KEY)
        if not refresh_token:
            return Response({"detail": "Chưa có phiên nhân viên."}, status=401)

        from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
        from rest_framework_simplejwt.serializers import TokenRefreshSerializer

        serializer = TokenRefreshSerializer(data={"refresh": refresh_token})
        try:
            serializer.is_valid(raise_exception=True)
        except (InvalidToken, TokenError, ObjectDoesNotExist):
            request.session.pop(ADMIN_SESSION_TOKEN_KEY, None)
            return Response({"detail": "Phiên đăng nhập đã hết hạn."}, status=401)

        token = RefreshToken(refresh_token)
        user_id = token.get(api_settings.USER_ID_CLAIM)
        user_field = api_settings.USER_ID_FIELD
        user = get_user_model().objects.filter(
            **{user_field: user_id},
            is_staff=True,
        ).first()
        if user is None:
            request.session.pop(ADMIN_SESSION_TOKEN_KEY, None)
            return Response({"detail": "Tài khoản không còn quyền nhân viên."}, status=401)

        tokens = serializer.validated_data
        if "refresh" in tokens:
            request.session[ADMIN_SESSION_TOKEN_KEY] = tokens["refresh"]
        return Response({"access": tokens["access"]})


@method_decorator(csrf_protect, name="dispatch")
class StaffSessionLogoutAPIView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        request.session.pop(ADMIN_SESSION_TOKEN_KEY, None)
        return Response({"detail": "Đã đăng xuất."})


class StaffCsrfTokenAPIView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        return Response({"csrfToken": get_token(request)})
