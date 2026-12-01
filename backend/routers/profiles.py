"""
Handles all API requests related to profile creation and account authentication.

URL Prefix: 
    /api/profiles

Endpoints:
    POST /register or /new - Create a new user profile and account.  
    POST /login - Authenticate a user and create a session.
    POST /logout - Terminate a user's session.
    DELETE /delete - Remove a user profile and account.
"""
import os
from urllib.parse import quote, urlencode, urlparse, parse_qs

import httpx
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.exc import OperationalError, SQLAlchemyError
from starlette.responses import JSONResponse

import database
from routers.auth_helpers import DB, UserId, auth_request, copy_session_cookie, local_user_id, upstream_cookies, clear_session_cookies, require_active_profile

auth_router = APIRouter(prefix="/api/profiles/auth", tags=["Authentication"])
password_router = APIRouter(prefix="/api/profiles/password", tags=["Password Management"])
premium_router = APIRouter(prefix="/api/profiles", tags=["Premium Management"])


class PremiumRequest(BaseModel):
    state: bool = Field(strict=True)


class RegisterRequest(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    email: EmailStr
    password: str = Field(min_length=7, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class PasswordUpdateRequest(BaseModel):
    current1: str = Field(min_length=7, max_length=128)
    current2: str = Field(min_length=7, max_length=128)
    new: str = Field(min_length=7, max_length=128)


'''Premium Endpoints'''

@premium_router.get("/premium")
def get_premium(user_id: UserId, db: DB):
    """Get the premium status of the currently logged-in user.

    Returns:
        dict: Current premium status under the status field.

    Raises:
        HTTPException(401): Invalid session.
        HTTPException(403): Account is inactive.
        HTTPException(404): Profile does not exist.
        HTTPException(500): Database read failed.
    """
    try:
        profile = db.get(database.Profiles, user_id)
        if profile is None:
            raise HTTPException(404, "User profile not found")
        if not profile.is_active:
            raise HTTPException(403, "This account is not active")
        return {"status": profile.is_premium}
    except SQLAlchemyError as exc:
        raise HTTPException(500, "Unable to read premium status") from exc


@premium_router.put("/premium")
def update_premium(body: PremiumRequest, user_id: UserId, db: DB):
    """Enable or disable premium for the current user's active profile.

    Args:
        body: The premium state the user wants.

    Returns:
        dict: Confirmation after a change, or 204 if already set.

    Raises:
        HTTPException(401): Invalid session.
        HTTPException(403): Account is inactive.
        HTTPException(404): Profile does not exist.
        HTTPException(422): The state must be a boolean.
        HTTPException(500): Database operation failed.
    """
    try:
        profile = db.get(database.Profiles, user_id)
        if profile is None:
            raise HTTPException(404, "User profile not found")
        if not profile.is_active:
            raise HTTPException(403, "This account is not active")

        # If nothing changed, don't write to the database.
        if profile.is_premium == body.state:
            return Response(status_code=204)

        profile.is_premium = body.state
        db.commit()
        return {"message": "Premium status updated", "status": profile.is_premium}
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(500, "Unable to update premium status") from exc



'''Authenticaation Endpoints'''

@auth_router.post("/register", status_code=201)
@auth_router.post("/new", status_code=201, include_in_schema=False)
async def register(body: RegisterRequest, response: Response, request: Request, db: DB):
    """
    Create an authentication account and its local profile.

    Parameters:  
        body (RegisterRequest): Name, email, and password for the new account.  
        response (Response): Response used to set the session cookie.  
        request (Request): Request containing cookie and origin information.  
        db (DB): Database session used to create the local profile.

    Returns:  
        dict: Confirmation message and the new user's authentication details.

    Raises:  
        HTTPException(422): The name is blank or registration data is invalid.  
        HTTPException(4xx): The authentication service rejects the registration.  
        HTTPException(502): The authentication service is unavailable or returns no user ID.
    """
    name = body.name.strip()
    if not name:
        raise HTTPException(422, "Name cannot be blank")

    PasswordReqValidation(body.password)

    # Better Auth creates the account and handles the password.
    upstream, data = await auth_request("POST", "sign-up/email", payload={
        "name": name, "email": str(body.email), "password": body.password,
    })
    user = data.get("user") or {}
    auth_id = user.get("id")
    if not auth_id:
        raise HTTPException(502, "Authentication service did not return a user ID")

    user_id = local_user_id(str(auth_id))
    if not db.get(database.Profiles, user_id):
        db.add(database.Profiles(
            user_id=user_id, first_name=name.split()[0],
            is_premium=False, is_active=True,
        ))
        db.commit()

    copy_session_cookie(upstream, response, request)
    return {"message": "Account created", "user": {
        "id": str(auth_id), "email": str(body.email), "name": name,
    }}


@auth_router.post("/login")
async def login(body: LoginRequest, request: Request, response: Response, db: DB):
    """
    Authenticate a user and create a session.

    Parameters:  
        body (LoginRequest): Email and password for the account.  
        request (Request): Request used to scope the session cookie.  
        response (Response): Response used to set the session cookie.

    Returns:  
        dict: The authenticated user and authentication token.

    Raises:  
        HTTPException(4xx): The authentication service rejects the credentials.  
        HTTPException(502): The authentication service is unavailable or returns invalid data.
    """
    upstream, data = await auth_request("POST", "sign-in/email", payload={
        "email": str(body.email), "password": body.password,
    })
    user = data.get("user") if isinstance(data, dict) else None
    auth_id = user.get("id") if isinstance(user, dict) else None

    if not auth_id:
        raise HTTPException(502, "Authentication service did not return a user ID")
    try:
        require_active_profile(local_user_id(str(auth_id)), db)
    except OperationalError as exc:
        raise HTTPException(
            503, "Profile database is unavailable; login could not be completed"
        ) from exc

    copy_session_cookie(upstream, response, request)
    return {"user": user, "token": data.get("token")}


@auth_router.post("/logout")
async def logout(request: Request, response: Response):
    """
    Terminate the current session and clear its cookies.

    Parameters:
        request (Request): Request containing the current session cookies.
        response (Response): Response used to clear session cookies.

    Returns:
        dict: Logout confirmation when the authentication service succeeds.

    Raises:
        HTTPException: The authentication service error, after clearing local
            session cookies.
    """
    try:
        upstream, _ = await auth_request(
            "POST", "sign-out", payload={}, cookies=upstream_cookies(request.cookies),
        )
    except HTTPException as exc:
        failed_response = JSONResponse(
            status_code=exc.status_code,
            content={"detail": exc.detail},
        )
        clear_session_cookies(request, failed_response)
        return failed_response

    copy_session_cookie(upstream, response, request)
    clear_session_cookies(request, response)
    return {"message": "Logged out"}


class DeleteAccountRequest(BaseModel):
    password: str = Field(min_length=1)


@auth_router.delete("/delete")
async def delete_account(body: DeleteAccountRequest, request: Request,
                         response: Response, user_id: UserId, db: DB):
    """Deactivate the signed-in user's profile after checking their password.

    Args:
        body: Password used to confirm the account belongs to this user.
        request: Current session cookies sent to Better Auth.
        response: Clears local session cookies after deactivation.
        user_id: User ID from the authenticated session.
        db: Database session for the profile update.

    Returns:
        dict: Confirmation that the account was deactivated.

    Raises:
        HTTPException(401): Session is missing or expired.
        HTTPException(403): Password is incorrect or account is inactive.
        HTTPException(500): Database update failed.
    """
    profile = db.get(database.Profiles, user_id)
    if profile is None:
        raise HTTPException(401, "Invalid user session")
    if not profile.is_active:
        raise HTTPException(403, "This account is not active")

    cookies = upstream_cookies(request.cookies)
    if not cookies:
        raise HTTPException(401, "Please log in first")

    # Check the password with Better Auth. We never store or compare it locally.
    try:
        _, verification = await auth_request(
            "POST", "verify-password",
            payload={"password": body.password}, cookies=cookies,
        )
    except HTTPException as exc:
        if exc.status_code == 401:
            raise HTTPException(403, "Incorrect password") from exc
        raise

    if isinstance(verification, dict) and any(
        verification.get(key) is False for key in ("status", "success", "valid")
    ):
        raise HTTPException(403, "Incorrect password")

    # Keep the profile and its meal history for possible account recovery.
    try:
        profile.is_active = False
        db.commit()
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(500, "Unable to deactivate account") from exc

    # Deactivation still succeeds if Better Auth is temporarily unable to sign out.
    try:
        await auth_request("POST", "sign-out", payload={}, cookies=cookies)
    except HTTPException:
        pass
    clear_session_cookies(request, response)
    return {"message": "Account deactivated"}


'''Password Endpoints'''

class ForgotPasswordRequest(BaseModel):
    email: EmailStr

class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=1)
    newPassword: str = Field(min_length=7, max_length=128)


def PasswordReqValidation(password: str):
    """Validate password requirements."""
    if len(password) < 7:
        raise HTTPException(422, "Password must be at least 7 characters long")
    if len(password) > 128:
        raise HTTPException(422, "Password must be at most 128 characters long")
    if any(c.isspace() for c in password):
        raise HTTPException(422, "Password must not contain whitespace")
    if not any(c.isupper() for c in password):
        raise HTTPException(422, "Password must contain at least one uppercase letter")
    if not any(c.islower() for c in password):
        raise HTTPException(422, "Password must contain at least one lowercase letter")
    if not any(c.isdigit() for c in password):
        raise HTTPException(422, "Password must contain at least one digit")
    if not any(not c.isalnum() and not c.isspace() for c in password):
        raise HTTPException(422, "Password must contain at least one special character")


@password_router.post("/forgot")
async def forgot_password(body: ForgotPasswordRequest, request: Request, response: Response):
    """
    Send the user a password reset link to their email if it exists using BetterAuth `requestResetRequest`.

    No error status will ever be returned if the email does not exist or fails to send. 

    Parameters:  
        body (ForgotPasswordRequest): Email to attempt to send a reset link to.

    Returns:  
        None.

    Raises:
        HTTPException(502): The authentication service is unavailable or returns invalid data.
"""
    try:
        await auth_request(
            "POST",
            "request-password-reset",
            payload={"email": str(body.email), "redirectTo": password_reset_callback()},
        )
    except HTTPException as exc:
        if 400 <= exc.status_code < 500:
            return None
        raise
    return None


def password_reset_callback():
    """Configured app destination; the client never chooses a redirect host."""
    return os.getenv("FRONTEND_RESET_URL") or (
        os.getenv("FRONTEND_ORIGIN", "http://localhost:5173").rstrip("/")
        + "/?screen=reset-password"
    )


@password_router.get("/reset/validate")
async def validate_reset_token(token: str, response: Response):
    """Validate through Better Auth's non-consuming reset-link callback."""
    response.headers["Cache-Control"] = "no-store"
    if not token or len(token) > 512:
        raise HTTPException(400, "Invalid or expired reset link")
    if not database.BASE_AUTH_URL:
        raise HTTPException(503, "Authentication service is not configured")
    callback = password_reset_callback()
    url = (database.BASE_AUTH_URL.rstrip("/") + "/reset-password/" + quote(token, safe="")
           + "?" + urlencode({"callbackURL": callback}))
    try:
        async with httpx.AsyncClient(timeout=10, follow_redirects=False) as client:
            upstream = await client.get(url)
    except httpx.RequestError as exc:
        raise HTTPException(502, "Authentication service is unavailable") from exc
    if upstream.status_code >= 500:
        raise HTTPException(502, "Authentication service is unavailable")
    location = urlparse(upstream.headers.get("location", ""))
    expected = urlparse(callback)
    query = parse_qs(location.query)
    if (upstream.status_code not in (302, 303, 307, 308)
            or (location.scheme, location.netloc, location.path) != (expected.scheme, expected.netloc, expected.path)
            or query.get("error") or query.get("token") != [token]):
        raise HTTPException(400, "Invalid or expired reset link")
    return {"valid": True}


@password_router.post("/reset")
async def reset_password(body: ResetPasswordRequest, request: Request, response: Response):
    """
    Update the user's password during a reset using BetterAuth `resetPassword`.

    Parameters:  
        body (ResetPasswordRequest): Reset token and new password.

    Returns:  
        None.

    Raises:  
        HTTPException(400): The reset token is invalid or expired.  
        HTTPException(422): The new password does not meet password requirements.  
        HTTPException(502): The authentication service is unavailable or returns invalid data.
"""
    PasswordReqValidation(body.newPassword)

    await auth_request(
        "POST",
        "reset-password",
        payload={
            "token": body.token,
            "newPassword": body.newPassword,
        },
    )
    return None


@password_router.post("/update")
async def update_password(body: PasswordUpdateRequest, request: Request, user_id: UserId, db: DB):
    """
    Update the password of a logged-in user.

    The user can update their password using their current password when logged-in. 

    Parameters:  
        body (PasswordUpdateRequest): Current password confirmations and new password.

    Returns:  
        None.

    Raises:  
        HTTPException(401): No valid session is provided.  
        HTTPException(403): The account is inactive or the current password is incorrect.  
        HTTPException(404): The local user profile does not exist.  
        HTTPException(422): The current password confirmations differ or the new password is invalid.  
        HTTPException(502): The authentication service is unavailable or returns invalid data.
"""
    if body.current1 != body.current2:
        raise HTTPException(422, "Current password confirmations do not match")

    cookies = upstream_cookies(request.cookies)
    if not cookies:
        raise HTTPException(401, "Please log in first")

    require_active_profile(user_id, db)

    await auth_request(
        "POST",
        "change-password",
        payload={
            "currentPassword": body.current1,
            "newPassword": body.new,
        },
        cookies=cookies,
    )
    return None