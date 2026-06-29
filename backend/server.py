from dotenv import load_dotenv
from pathlib import Path
ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

import os
import io
import uuid
import base64
import asyncio
import logging
import secrets
import requests
import resend
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Annotated, Literal

import bcrypt
import jwt
from bson import ObjectId
from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request, Response, UploadFile, File, Form, Query, Header
from fastapi.responses import StreamingResponse
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, ConfigDict, EmailStr, BeforeValidator

from reportlab.lib.pagesizes import LETTER
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, Image as RLImage
from pypdf import PdfReader, PdfWriter

# ---------------- DB ----------------
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# ---------------- Storage ----------------
STORAGE_URL = "https://integrations.emergentagent.com/objstore/api/v1/storage"
EMERGENT_KEY = os.environ.get("EMERGENT_LLM_KEY")
APP_NAME = os.environ.get("APP_NAME", "remodelquotepro")
_storage_key = None

def init_storage():
    global _storage_key
    if _storage_key:
        return _storage_key
    resp = requests.post(f"{STORAGE_URL}/init", json={"emergent_key": EMERGENT_KEY}, timeout=30)
    resp.raise_for_status()
    _storage_key = resp.json()["storage_key"]
    return _storage_key

def put_object(path: str, data: bytes, content_type: str) -> dict:
    key = init_storage()
    resp = requests.put(f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": key, "Content-Type": content_type}, data=data, timeout=120)
    resp.raise_for_status()
    return resp.json()

def get_object(path: str):
    key = init_storage()
    resp = requests.get(f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": key}, timeout=60)
    resp.raise_for_status()
    return resp.content, resp.headers.get("Content-Type", "application/octet-stream")

# ---------------- Auth helpers ----------------
JWT_ALG = "HS256"

# ---------------- Resend Email ----------------
resend.api_key = os.environ.get("RESEND_API_KEY") or ""
SENDER_EMAIL = os.environ.get("SENDER_EMAIL") or "Remodel Pro <onboarding@resend.dev>"
REPLY_TO_EMAIL = os.environ.get("REPLY_TO_EMAIL") or ""

def _email_template(quote: dict, signing_url: str, company: Optional[dict] = None) -> str:
    cust_name = (quote.get("customer") or {}).get("name") or "there"
    project = (quote.get("customer") or {}).get("project_name") or "your project"
    qno = quote.get("quote_number", "")
    sales = f"${quote.get('sales_price', 0):,.2f}"
    company = company or {}
    co_name = company.get("name") or "Your Contractor"
    co_tagline = company.get("tagline") or "Quote & Contract"
    co_phone = company.get("phone") or ""
    co_email = company.get("email") or ""
    return f"""<!doctype html><html><body style="margin:0;padding:0;background:#F9F8F6;font-family:Helvetica,Arial,sans-serif;color:#1C1917;">
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="padding:32px 0;">
  <tr><td align="center">
    <table width="560" cellpadding="0" cellspacing="0" border="0" style="background:#FFFFFF;border:1px solid #E5E0D8;border-radius:6px;overflow:hidden;">
      <tr><td style="background:#2B4C3B;color:#FFFFFF;padding:24px 28px;">
        <div style="font-size:22px;font-weight:800;">{co_name}</div>
        <div style="font-size:13px;opacity:0.8;margin-top:2px;">Your project quote is ready to review</div>
      </td></tr>
      <tr><td style="padding:28px;">
        <p style="font-size:15px;line-height:1.5;margin:0 0 14px;">Hi {cust_name},</p>
        <p style="font-size:15px;line-height:1.5;margin:0 0 14px;">
          Thank you for the opportunity to work on <strong>{project}</strong>. Your personalized quote
          <strong style="font-family:Menlo,Consolas,monospace;">{qno}</strong> is ready to view, and you can sign it online — no printing required.
        </p>
        <table cellpadding="0" cellspacing="0" border="0" style="margin:18px 0;width:100%;">
          <tr><td style="background:#F3F0EA;border:1px solid #E5E0D8;border-radius:6px;padding:16px;">
            <div style="font-size:11px;letter-spacing:0.15em;text-transform:uppercase;color:#57534E;font-weight:700;">Agreed Sales Price</div>
            <div style="font-size:26px;font-weight:800;color:#2B4C3B;margin-top:4px;">{sales}</div>
          </td></tr>
        </table>
        <table cellpadding="0" cellspacing="0" border="0" align="center"><tr><td style="border-radius:6px;background:#2B4C3B;">
          <a href="{signing_url}" style="display:inline-block;padding:14px 28px;color:#FFFFFF;font-size:15px;font-weight:700;text-decoration:none;">Review &amp; Sign Quote →</a>
        </td></tr></table>
        <p style="font-size:13px;color:#57534E;line-height:1.5;margin:18px 0 0;">
          Or copy this link into your browser:<br/>
          <a href="{signing_url}" style="color:#2B4C3B;word-break:break-all;">{signing_url}</a>
        </p>
        <p style="font-size:13px;color:#57534E;line-height:1.5;margin:18px 0 0;">
          Questions? {('Call us at ' + co_phone + ' or just reply to this email.') if co_phone else "Just reply to this email and we'll get back to you right away."}
        </p>
      </td></tr>
      <tr><td style="background:#F9F8F6;padding:18px 28px;border-top:1px solid #E5E0D8;font-size:12px;color:#57534E;">
        {co_name}{' · ' + co_tagline if co_tagline else ''}{' · ' + co_email if co_email else ''}
      </td></tr>
    </table>
  </td></tr>
</table>
</body></html>"""

async def send_quote_email(quote: dict, signing_url: str, recipient: str, company: Optional[dict] = None) -> dict:
    """Send the quote email via Resend. Returns {ok, email_id?, error?}.
    Never raises — caller decides how to react."""
    if not resend.api_key:
        return {"ok": False, "error": "RESEND_API_KEY not configured"}
    if not recipient or "@" not in recipient:
        return {"ok": False, "error": "No customer email on file"}
    co_name = (company or {}).get("name") or "Quotes"
    # Use the company's name in the From display, but always use the configured sender mailbox
    sender = SENDER_EMAIL
    if "<" not in sender and "@" in sender:
        sender = f"{co_name} <{sender}>"
    else:
        # Replace the display-name portion before <addr>
        if "<" in sender:
            addr = sender.split("<", 1)[1].rstrip(">")
            sender = f"{co_name} <{addr}>"
    params = {
        "from": sender,
        "to": [recipient],
        "subject": f"Your {co_name} quote {quote.get('quote_number','')} is ready",
        "html": _email_template(quote, signing_url, company),
    }
    if REPLY_TO_EMAIL:
        params["reply_to"] = REPLY_TO_EMAIL
    try:
        result = await asyncio.to_thread(resend.Emails.send, params)
        return {"ok": True, "email_id": result.get("id") if isinstance(result, dict) else None}
    except Exception as e:
        logging.getLogger(__name__).error(f"Resend send failed: {e}")
        return {"ok": False, "error": str(e)}

# ---------------- Quote timeline ----------------
async def add_quote_event(quote_id: ObjectId, event_type: str, *, actor_id: Optional[str] = None, actor_name: Optional[str] = None, meta: Optional[dict] = None):
    event = {
        "id": str(uuid.uuid4()),
        "type": event_type,
        "actor_id": actor_id,
        "actor_name": actor_name or ("System" if actor_id is None else None),
        "meta": meta or {},
        "at": datetime.now(timezone.utc).isoformat(),
    }
    await db.quotes.update_one({"_id": quote_id}, {"$push": {"events": event}})
    return event



def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()

def verify_password(pw: str, hashed: str) -> bool:
    return bcrypt.checkpw(pw.encode(), hashed.encode())

def get_jwt_secret() -> str:
    return os.environ["JWT_SECRET"]

def create_access_token(uid: str, email: str, role: str, company_id: Optional[str] = None) -> str:
    payload = {
        "sub": uid,
        "email": email,
        "role": role,
        "company_id": company_id,
        "exp": datetime.now(timezone.utc) + timedelta(hours=12),
        "type": "access",
    }
    return jwt.encode(payload, get_jwt_secret(), algorithm=JWT_ALG)

def create_refresh_token(uid: str) -> str:
    payload = {"sub": uid, "exp": datetime.now(timezone.utc) + timedelta(days=7), "type": "refresh"}
    return jwt.encode(payload, get_jwt_secret(), algorithm=JWT_ALG)

async def get_current_user(request: Request) -> dict:
    token = request.cookies.get("access_token")
    if not token:
        auth_header = request.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            token = auth_header[7:]
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(token, get_jwt_secret(), algorithms=[JWT_ALG])
        if payload.get("type") != "access":
            raise HTTPException(status_code=401, detail="Invalid token type")
        user = await db.users.find_one({"_id": ObjectId(payload["sub"])})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        user["id"] = str(user.pop("_id"))
        user["company_id"] = str(user.get("company_id")) if user.get("company_id") else None
        user.pop("password_hash", None)
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

def _company_oid(user: dict) -> ObjectId:
    if user.get("role") == "superadmin":
        raise HTTPException(status_code=400, detail="Platform owners are not bound to a company; use a company admin account.")
    if not user.get("company_id"):
        raise HTTPException(status_code=400, detail="User has no company assigned")
    return ObjectId(user["company_id"])

async def _ensure_active_company(user: dict):
    """Block API access for users whose company is suspended or whose subscription has expired."""
    if user.get("role") == "superadmin":
        return  # platform owners are always allowed
    if not user.get("company_id"):
        return
    c = await db.companies.find_one({"_id": ObjectId(user["company_id"])}, {"status": 1, "subscription_expires_at": 1, "suspended_reason": 1})
    if not c:
        return
    if c.get("status") == "suspended":
        raise HTTPException(status_code=402, detail={"code": "company_suspended", "message": c.get("suspended_reason") or "This workspace is suspended. Contact your platform administrator."})
    exp = c.get("subscription_expires_at")
    if exp:
        try:
            if datetime.fromisoformat(exp).replace(tzinfo=timezone.utc) < datetime.now(timezone.utc):
                raise HTTPException(status_code=402, detail={"code": "subscription_expired", "message": f"Subscription expired on {exp[:10]}. Contact your platform administrator."})
        except HTTPException:
            raise
        except Exception:
            pass

async def get_active_user(user: dict = Depends(get_current_user)) -> dict:
    """Like get_current_user but also enforces an active subscription."""
    await _ensure_active_company(user)
    return user

def require_role(*roles):
    async def dep(user: dict = Depends(get_current_user)):
        if user["role"] not in roles:
            raise HTTPException(status_code=403, detail="Forbidden")
        await _ensure_active_company(user)
        return user
    return dep

def require_superadmin():
    async def dep(user: dict = Depends(get_current_user)):
        if user.get("role") != "superadmin":
            raise HTTPException(status_code=403, detail="Platform owner access only")
        return user
    return dep

# Discount caps by role
DISCOUNT_CAPS = {"sales_rep": 10.0, "manager": 20.0, "admin": 100.0}

def set_auth_cookies(response: Response, access: str, refresh: str):
    response.set_cookie("access_token", access, httponly=True, secure=True, samesite="none", max_age=43200, path="/")
    response.set_cookie("refresh_token", refresh, httponly=True, secure=True, samesite="none", max_age=604800, path="/")

# ---------------- Models ----------------
Role = Literal["admin", "manager", "sales_rep", "superadmin"]
UnitType = Literal["each", "sq_ft", "linear_ft", "hour"]
QuoteStatus = Literal["draft", "sent", "accepted", "rejected", "invoiced"]
InvoiceStatus = Literal["unpaid", "partial", "paid"]
CompanyStatus = Literal["active", "suspended"]
SubscriptionTier = Literal["trial", "starter", "pro", "enterprise"]

class CompanyIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    address: Optional[str] = ""
    phone: Optional[str] = ""
    email: Optional[str] = ""
    website: Optional[str] = ""
    tagline: Optional[str] = ""

class PaymentMilestone(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    label: str = Field(min_length=1, max_length=200)
    percent: float = Field(ge=0, le=100)
    due_label: Optional[str] = ""
    order: int = 0

class RegisterCompanyIn(BaseModel):
    invite_token: str = Field(min_length=10)
    company_name: str = Field(min_length=1, max_length=200)
    admin_name: str = Field(min_length=1)
    admin_email: EmailStr
    admin_password: str = Field(min_length=6)

class PlatformCompanyUpdate(BaseModel):
    status: Optional[CompanyStatus] = None
    subscription_tier: Optional[SubscriptionTier] = None
    subscription_expires_at: Optional[str] = None  # ISO datetime; "" clears
    suspended_reason: Optional[str] = None

class InvitationIn(BaseModel):
    email: EmailStr
    company_name_hint: Optional[str] = ""
    subscription_tier: SubscriptionTier = "trial"
    subscription_days: int = Field(default=14, ge=1, le=3650)

class RegisterIn(BaseModel):
    email: EmailStr
    password: str
    name: str
    role: Role = "sales_rep"

class LoginIn(BaseModel):
    email: EmailStr
    password: str

class UserOut(BaseModel):
    id: str
    email: str
    name: str
    role: Role

class UserUpdate(BaseModel):
    name: Optional[str] = None
    role: Optional[Role] = None
    password: Optional[str] = None

class ProductIn(BaseModel):
    name: str
    description: Optional[str] = ""
    category: str
    unit_type: UnitType
    retail_price: float = Field(ge=0)
    cost_price: float = Field(default=0, ge=0)
    active: bool = True

class ProductImageOut(BaseModel):
    id: str
    caption: Optional[str] = ""
    order: int = 0

class ProductImageUpdate(BaseModel):
    caption: Optional[str] = None
    order: Optional[int] = None

class ProductOut(ProductIn):
    id: str
    created_at: str
    image_path: Optional[str] = None
    images: List[ProductImageOut] = []

class LineItem(BaseModel):
    product_id: str
    name: str
    description: Optional[str] = ""
    category: str
    unit_type: UnitType
    unit_price: float
    quantity: float
    image_path: Optional[str] = None
    image_id: Optional[str] = None
    image_caption: Optional[str] = None

class CustomerInfo(BaseModel):
    name: str
    email: Optional[str] = ""
    phone: Optional[str] = ""
    address: Optional[str] = ""
    project_name: Optional[str] = ""

class QuoteIn(BaseModel):
    customer: CustomerInfo
    line_items: List[LineItem]
    discount_percent: float = Field(ge=0, le=100, default=0)
    notes: Optional[str] = ""
    valid_until: Optional[str] = None  # ISO date string
    contract_template_id: Optional[str] = None
    payment_schedule: Optional[List[PaymentMilestone]] = None

DEFAULT_PAYMENT_SCHEDULE = [
    {"id": "ms-deposit",  "label": "Deposit on Signing",          "percent": 30.0, "due_label": "Upon contract signing",   "order": 1},
    {"id": "ms-progress", "label": "Progress Payment",            "percent": 40.0, "due_label": "At project mid-point",    "order": 2},
    {"id": "ms-final",    "label": "Final Payment on Completion", "percent": 30.0, "due_label": "Upon substantial completion", "order": 3},
]

class QuoteOut(BaseModel):
    id: str
    quote_number: str
    status: QuoteStatus
    customer: CustomerInfo
    line_items: List[LineItem]
    total_retail: float
    discount_percent: float
    sales_price: float
    notes: Optional[str]
    valid_until: Optional[str]
    contract_template_id: Optional[str]
    created_by: str
    created_by_name: str
    created_at: str
    updated_at: str

class StatusUpdate(BaseModel):
    status: QuoteStatus

class SignatureIn(BaseModel):
    signer_name: str = Field(min_length=1, max_length=200)
    signature_data_url: str  # data:image/png;base64,...

class InvoiceOut(BaseModel):
    id: str
    invoice_number: str
    quote_id: str
    quote_number: str
    customer: CustomerInfo
    total_retail: float
    discount_percent: float
    sales_price: float
    amount_paid: float
    status: InvoiceStatus
    created_at: str

class PaymentIn(BaseModel):
    amount: float

# ---------------- App ----------------
app = FastAPI()
api_router = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# ---------------- Auth routes ----------------
@api_router.post("/auth/register-company")
async def register_company(payload: RegisterCompanyIn, response: Response):
    """Invitation-gated signup: requires a valid invite_token issued by a platform owner."""
    invite = await db.company_invitations.find_one({"token": payload.invite_token})
    if not invite or invite.get("is_revoked"):
        raise HTTPException(status_code=400, detail="Invitation is invalid or revoked.")
    if invite.get("used_at"):
        raise HTTPException(status_code=400, detail="This invitation has already been used.")
    if invite.get("email", "").lower() != payload.admin_email.lower():
        raise HTTPException(status_code=400, detail="Email does not match the invitation.")
    email = payload.admin_email.lower()
    if await db.users.find_one({"email": email}):
        raise HTTPException(status_code=400, detail="Email already registered")
    now = datetime.now(timezone.utc)
    days = int(invite.get("subscription_days", 14))
    expires_at = (now + timedelta(days=days)).isoformat()
    company_doc = {
        "name": payload.company_name.strip(),
        "address": "", "phone": "", "email": email, "website": "", "tagline": "",
        "status": "active",
        "subscription_tier": invite.get("subscription_tier", "trial"),
        "subscription_expires_at": expires_at,
        "created_via_invitation_id": invite["_id"],
        "created_at": now.isoformat(),
    }
    cresult = await db.companies.insert_one(company_doc)
    company_id = cresult.inserted_id
    user_doc = {
        "email": email,
        "password_hash": hash_password(payload.admin_password),
        "name": payload.admin_name,
        "role": "admin",
        "company_id": company_id,
        "created_at": now.isoformat(),
    }
    uresult = await db.users.insert_one(user_doc)
    uid = str(uresult.inserted_id)
    await db.company_invitations.update_one(
        {"_id": invite["_id"]},
        {"$set": {"used_at": now.isoformat(), "used_by_user_id": uid, "company_id": company_id}},
    )
    access = create_access_token(uid, email, "admin", str(company_id))
    refresh = create_refresh_token(uid)
    set_auth_cookies(response, access, refresh)
    return {
        "id": uid, "email": email, "name": payload.admin_name, "role": "admin",
        "company_id": str(company_id), "company_name": payload.company_name,
        "access_token": access,
    }

@api_router.get("/public/invitations/{token}")
async def public_get_invitation(token: str):
    """Validate an invitation token (used by the accept-invite page before showing the form)."""
    invite = await db.company_invitations.find_one({"token": token})
    if not invite or invite.get("is_revoked"):
        raise HTTPException(404, "Invitation not found or revoked")
    if invite.get("used_at"):
        raise HTTPException(400, "Invitation already used")
    return {
        "email": invite.get("email"),
        "company_name_hint": invite.get("company_name_hint", ""),
        "subscription_tier": invite.get("subscription_tier", "trial"),
        "subscription_days": invite.get("subscription_days", 14),
        "expires_at": invite.get("expires_at"),
    }

@api_router.post("/auth/register")
async def register(payload: RegisterIn, response: Response):
    raise HTTPException(status_code=400, detail="Direct registration disabled. Use /auth/register-company or have an admin invite you.")

@api_router.post("/auth/login")
async def login(payload: LoginIn, response: Response, request: Request):
    email = payload.email.lower()
    ident = f"{request.client.host if request.client else 'unknown'}:{email}"
    rec = await db.login_attempts.find_one({"identifier": ident})
    if rec and rec.get("count", 0) >= 5 and (datetime.now(timezone.utc) - datetime.fromisoformat(rec["last"])).total_seconds() < 900:
        raise HTTPException(status_code=429, detail="Too many failed attempts. Try again in 15 minutes.")
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(payload.password, user["password_hash"]):
        await db.login_attempts.update_one(
            {"identifier": ident},
            {"$inc": {"count": 1}, "$set": {"last": datetime.now(timezone.utc).isoformat()}},
            upsert=True,
        )
        raise HTTPException(status_code=401, detail="Invalid email or password")
    await db.login_attempts.delete_one({"identifier": ident})
    uid = str(user["_id"])
    company_id = str(user.get("company_id")) if user.get("company_id") else None
    access = create_access_token(uid, email, user["role"], company_id)
    refresh = create_refresh_token(uid)
    set_auth_cookies(response, access, refresh)
    return {"id": uid, "email": email, "name": user["name"], "role": user["role"], "company_id": company_id, "access_token": access}

@api_router.post("/auth/logout")
async def logout(response: Response):
    response.delete_cookie("access_token", path="/")
    response.delete_cookie("refresh_token", path="/")
    return {"ok": True}

@api_router.get("/auth/me")
async def me(user: dict = Depends(get_current_user)):
    out = {"id": user["id"], "email": user["email"], "name": user["name"], "role": user["role"], "company_id": user.get("company_id")}
    if user.get("company_id"):
        c = await db.companies.find_one({"_id": ObjectId(user["company_id"])})
        if c:
            out["company_name"] = c.get("name")
    return out

# ---------------- Company ----------------
def _company_out(c: dict) -> dict:
    return {
        "id": str(c["_id"]),
        "name": c.get("name", ""),
        "address": c.get("address", ""),
        "phone": c.get("phone", ""),
        "email": c.get("email", ""),
        "website": c.get("website", ""),
        "tagline": c.get("tagline", ""),
        "logo_path": c.get("logo_path"),
        "created_at": c.get("created_at", ""),
    }

@api_router.get("/company")
async def get_my_company(user: dict = Depends(get_current_user)):
    c = await db.companies.find_one({"_id": _company_oid(user)})
    if not c:
        raise HTTPException(404, "Company not found")
    return _company_out(c)

@api_router.patch("/company")
async def update_my_company(payload: CompanyIn, user: dict = Depends(require_role("admin"))):
    upd = payload.model_dump()
    upd["name"] = upd["name"].strip()
    await db.companies.update_one({"_id": _company_oid(user)}, {"$set": upd})
    c = await db.companies.find_one({"_id": _company_oid(user)})
    return _company_out(c)

@api_router.post("/company/logo")
async def upload_company_logo(file: UploadFile = File(...), user: dict = Depends(require_role("admin"))):
    ct = (file.content_type or "").lower()
    if ct not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(400, "Only JPEG, PNG, or WEBP allowed")
    data = await file.read()
    if len(data) > 3 * 1024 * 1024:
        raise HTTPException(400, "Max 3MB logo")
    ext = EXT_BY_TYPE[ct]
    path = f"{APP_NAME}/companies/{user['company_id']}/logo-{uuid.uuid4()}.{ext}"
    result = put_object(path, data, ct)
    await db.companies.update_one(
        {"_id": _company_oid(user)},
        {"$set": {"logo_path": result["path"], "logo_content_type": ct}},
    )
    return {"logo_path": result["path"]}

@api_router.delete("/company/logo")
async def remove_company_logo(user: dict = Depends(require_role("admin"))):
    await db.companies.update_one({"_id": _company_oid(user)}, {"$unset": {"logo_path": "", "logo_content_type": ""}})
    return {"ok": True}

@api_router.get("/company/logo")
async def get_company_logo(request: Request, auth: Optional[str] = Query(None)):
    user = await _user_from_token(auth) if auth else await get_current_user(request)
    if not user.get("company_id"):
        raise HTTPException(404, "No logo")
    c = await db.companies.find_one({"_id": ObjectId(user["company_id"])})
    if not c or not c.get("logo_path"):
        raise HTTPException(404, "No logo")
    data, ct = get_object(c["logo_path"])
    return Response(content=data, media_type=c.get("logo_content_type") or ct, headers={"Cache-Control": "private, max-age=3600"})

@api_router.get("/public/quotes/{token}/logo")
async def public_company_logo(token: str):
    q = await db.quotes.find_one({"signing_token": token})
    if not q or not q.get("company_id"):
        raise HTTPException(404, "Not found")
    c = await db.companies.find_one({"_id": q["company_id"]})
    if not c or not c.get("logo_path"):
        raise HTTPException(404, "No logo")
    data, ct = get_object(c["logo_path"])
    return Response(content=data, media_type=c.get("logo_content_type") or ct, headers={"Cache-Control": "private, max-age=3600"})

# ---------------- Platform (superadmin) ----------------
def _platform_company_out(c: dict, users_count: int = 0, quotes_count: int = 0) -> dict:
    return {
        "id": str(c["_id"]),
        "name": c.get("name", ""),
        "email": c.get("email", ""),
        "status": c.get("status", "active"),
        "subscription_tier": c.get("subscription_tier", "trial"),
        "subscription_expires_at": c.get("subscription_expires_at"),
        "suspended_reason": c.get("suspended_reason"),
        "users_count": users_count,
        "quotes_count": quotes_count,
        "created_at": c.get("created_at", ""),
    }

def _invitation_out(inv: dict, app_url: Optional[str] = None) -> dict:
    return {
        "id": str(inv["_id"]),
        "email": inv.get("email"),
        "company_name_hint": inv.get("company_name_hint", ""),
        "subscription_tier": inv.get("subscription_tier", "trial"),
        "subscription_days": inv.get("subscription_days", 14),
        "is_revoked": bool(inv.get("is_revoked")),
        "used_at": inv.get("used_at"),
        "created_at": inv.get("created_at"),
        "token": inv.get("token"),
        "accept_url": f"{app_url.rstrip('/')}/accept-invite/{inv['token']}" if app_url else None,
    }

@api_router.get("/platform/stats")
async def platform_stats(_: dict = Depends(require_superadmin())):
    total = await db.companies.count_documents({})
    active = await db.companies.count_documents({"status": "active"})
    suspended = await db.companies.count_documents({"status": "suspended"})
    pending_inv = await db.company_invitations.count_documents({"used_at": None, "is_revoked": {"$ne": True}})
    total_quotes = await db.quotes.count_documents({})
    return {
        "total_companies": total,
        "active_companies": active,
        "suspended_companies": suspended,
        "pending_invitations": pending_inv,
        "total_quotes": total_quotes,
    }

@api_router.get("/platform/companies")
async def list_all_companies(_: dict = Depends(require_superadmin())):
    out = []
    async for c in db.companies.find({}).sort("created_at", -1):
        uc = await db.users.count_documents({"company_id": c["_id"]})
        qc = await db.quotes.count_documents({"company_id": c["_id"]})
        out.append(_platform_company_out(c, uc, qc))
    return out

@api_router.patch("/platform/companies/{company_id}")
async def update_company_subscription(company_id: str, payload: PlatformCompanyUpdate, _: dict = Depends(require_superadmin())):
    upd = {}
    if payload.status is not None:
        upd["status"] = payload.status
        if payload.status == "suspended":
            upd["suspended_at"] = datetime.now(timezone.utc).isoformat()
        else:
            upd["suspended_at"] = None
            upd["suspended_reason"] = None
    if payload.subscription_tier is not None:
        upd["subscription_tier"] = payload.subscription_tier
    if payload.subscription_expires_at is not None:
        upd["subscription_expires_at"] = payload.subscription_expires_at or None
    if payload.suspended_reason is not None:
        upd["suspended_reason"] = payload.suspended_reason
    if not upd:
        raise HTTPException(400, "Nothing to update")
    result = await db.companies.update_one({"_id": ObjectId(company_id)}, {"$set": upd})
    if result.matched_count == 0:
        raise HTTPException(404, "Company not found")
    c = await db.companies.find_one({"_id": ObjectId(company_id)})
    return _platform_company_out(c)

@api_router.delete("/platform/companies/{company_id}")
async def delete_company(company_id: str, _: dict = Depends(require_superadmin())):
    oid = ObjectId(company_id)
    if not await db.companies.find_one({"_id": oid}):
        raise HTTPException(404, "Company not found")
    # Cascade — wipe everything owned by this company
    for coll in ("users", "products", "quotes", "invoices", "contract_templates"):
        await db[coll].delete_many({"company_id": oid})
    await db.companies.delete_one({"_id": oid})
    return {"ok": True}

@api_router.get("/platform/invitations")
async def list_invitations(request: Request, _: dict = Depends(require_superadmin())):
    docs = await db.company_invitations.find({}).sort("created_at", -1).to_list(500)
    origin = request.headers.get("origin") or request.headers.get("referer") or ""
    if origin:
        origin = origin.rstrip("/")
        # strip any path off origin (e.g. https://app.com/platform → https://app.com)
        try:
            from urllib.parse import urlparse
            p = urlparse(origin)
            origin = f"{p.scheme}://{p.netloc}"
        except Exception:
            pass
    return [_invitation_out(d, origin) for d in docs]

class CreateInvitationIn(InvitationIn):
    app_url: Optional[str] = None  # frontend origin; used to build the accept link in the email

@api_router.post("/platform/invitations")
async def create_invitation(payload: CreateInvitationIn, request: Request, user: dict = Depends(require_superadmin())):
    email = payload.email.lower()
    # Reject if there's already an active pending invitation for this email
    existing = await db.company_invitations.find_one({"email": email, "used_at": None, "is_revoked": {"$ne": True}})
    if existing:
        raise HTTPException(400, "There's already a pending invitation for this email. Revoke it first.")
    if await db.users.find_one({"email": email}):
        raise HTTPException(400, "A user with this email already exists.")
    token = secrets.token_urlsafe(32)
    now = datetime.now(timezone.utc)
    inv_doc = {
        "email": email,
        "company_name_hint": payload.company_name_hint or "",
        "subscription_tier": payload.subscription_tier,
        "subscription_days": int(payload.subscription_days),
        "token": token,
        "is_revoked": False,
        "used_at": None,
        "created_by": user["id"],
        "created_at": now.isoformat(),
        "expires_at": (now + timedelta(days=30)).isoformat(),
    }
    r = await db.company_invitations.insert_one(inv_doc)
    inv_doc["_id"] = r.inserted_id
    app_url = (payload.app_url or "").rstrip("/")
    accept_url = f"{app_url}/accept-invite/{token}" if app_url else None
    email_result = {"ok": False, "error": "Email not attempted"}
    if app_url:
        try:
            email_result = await _send_invitation_email(email, accept_url, payload.company_name_hint, payload.subscription_tier, payload.subscription_days)
        except Exception as e:
            email_result = {"ok": False, "error": str(e)}
    return {**_invitation_out(inv_doc, app_url or None), "email_result": email_result}

@api_router.post("/platform/invitations/{inv_id}/revoke")
async def revoke_invitation(inv_id: str, _: dict = Depends(require_superadmin())):
    await db.company_invitations.update_one({"_id": ObjectId(inv_id)}, {"$set": {"is_revoked": True}})
    return {"ok": True}

@api_router.delete("/platform/invitations/{inv_id}")
async def delete_invitation(inv_id: str, _: dict = Depends(require_superadmin())):
    await db.company_invitations.delete_one({"_id": ObjectId(inv_id)})
    return {"ok": True}

async def _send_invitation_email(recipient: str, accept_url: str, hint: str, tier: str, days: int) -> dict:
    if not resend.api_key:
        return {"ok": False, "error": "RESEND_API_KEY not configured"}
    html = f"""<!doctype html><html><body style="margin:0;padding:0;background:#F9F8F6;font-family:Helvetica,Arial,sans-serif;color:#1C1917;">
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="padding:32px 0;"><tr><td align="center">
<table width="560" cellpadding="0" cellspacing="0" border="0" style="background:#FFFFFF;border:1px solid #E5E0D8;border-radius:6px;overflow:hidden;">
<tr><td style="background:#2B4C3B;color:#FFFFFF;padding:24px 28px;">
<div style="font-size:22px;font-weight:800;">You're invited to Remodel Pro</div>
<div style="font-size:13px;opacity:0.85;margin-top:2px;">Set up your remodeling company's quoting workspace</div>
</td></tr>
<tr><td style="padding:28px;">
<p style="font-size:15px;line-height:1.5;margin:0 0 14px;">Hi {hint or 'there'},</p>
<p style="font-size:15px;line-height:1.5;margin:0 0 14px;">You've been invited to set up your remodeling company's private workspace on <strong>Remodel Pro</strong>. Click the button below to create your account and start building branded quotes that customers can sign online.</p>
<table cellpadding="0" cellspacing="0" border="0" style="margin:18px 0;width:100%;"><tr><td style="background:#F3F0EA;border:1px solid #E5E0D8;border-radius:6px;padding:16px;">
<div style="font-size:11px;letter-spacing:0.15em;text-transform:uppercase;color:#57534E;font-weight:700;">Your subscription</div>
<div style="font-size:15px;font-weight:700;margin-top:4px;text-transform:capitalize;">{tier} &nbsp;·&nbsp; {days}-day window</div>
</td></tr></table>
<table cellpadding="0" cellspacing="0" border="0" align="center"><tr><td style="border-radius:6px;background:#2B4C3B;">
<a href="{accept_url}" style="display:inline-block;padding:14px 28px;color:#FFFFFF;font-size:15px;font-weight:700;text-decoration:none;">Create my workspace →</a>
</td></tr></table>
<p style="font-size:13px;color:#57534E;line-height:1.5;margin:18px 0 0;">Or copy this link:<br/><a href="{accept_url}" style="color:#2B4C3B;word-break:break-all;">{accept_url}</a></p>
</td></tr></table></td></tr></table></body></html>"""
    try:
        send_params = {
            "from": SENDER_EMAIL,
            "to": [recipient],
            "subject": "You're invited to Remodel Pro",
            "html": html,
        }
        if REPLY_TO_EMAIL:
            send_params["reply_to"] = REPLY_TO_EMAIL
        result = await asyncio.to_thread(resend.Emails.send, send_params)
        return {"ok": True, "email_id": result.get("id") if isinstance(result, dict) else None}
    except Exception as e:
        return {"ok": False, "error": str(e)}


# ---------------- Users (admin) ----------------
@api_router.get("/users")
async def list_users(user: dict = Depends(require_role("admin"))):
    users = await db.users.find({"company_id": _company_oid(user)}).to_list(1000)
    return [{"id": str(u["_id"]), "email": u["email"], "name": u["name"], "role": u["role"], "created_at": u.get("created_at", "")} for u in users]

@api_router.post("/users")
async def create_user(payload: RegisterIn, user: dict = Depends(require_role("admin"))):
    email = payload.email.lower()
    if await db.users.find_one({"email": email}):
        raise HTTPException(status_code=400, detail="Email already exists")
    doc = {"email": email, "password_hash": hash_password(payload.password), "name": payload.name, "role": payload.role, "company_id": _company_oid(user), "created_at": datetime.now(timezone.utc).isoformat()}
    r = await db.users.insert_one(doc)
    return {"id": str(r.inserted_id), "email": email, "name": payload.name, "role": payload.role}

@api_router.patch("/users/{user_id}")
async def update_user(user_id: str, payload: UserUpdate, user: dict = Depends(require_role("admin"))):
    target = await db.users.find_one({"_id": ObjectId(user_id), "company_id": _company_oid(user)})
    if not target:
        raise HTTPException(404, "User not found")
    upd = {}
    if payload.name is not None: upd["name"] = payload.name
    if payload.role is not None: upd["role"] = payload.role
    if payload.password: upd["password_hash"] = hash_password(payload.password)
    if not upd:
        raise HTTPException(400, "Nothing to update")
    await db.users.update_one({"_id": ObjectId(user_id)}, {"$set": upd})
    return {"ok": True}

@api_router.delete("/users/{user_id}")
async def delete_user(user_id: str, current: dict = Depends(require_role("admin"))):
    if current["id"] == user_id:
        raise HTTPException(400, "Cannot delete yourself")
    target = await db.users.find_one({"_id": ObjectId(user_id), "company_id": _company_oid(current)})
    if not target:
        raise HTTPException(404, "User not found")
    await db.users.delete_one({"_id": ObjectId(user_id)})
    return {"ok": True}

# ---------------- Products ----------------
@api_router.get("/products")
async def list_products(category: Optional[str] = None, active_only: bool = True, user: dict = Depends(get_active_user)):
    q = {"company_id": _company_oid(user)}
    if active_only:
        q["active"] = True
    if category:
        q["category"] = category
    docs = await db.products.find(q).sort("name", 1).to_list(2000)
    return [_product_out(d) for d in docs]

@api_router.get("/products/categories")
async def list_categories(user: dict = Depends(get_active_user)):
    cats = await db.products.distinct("category", {"company_id": _company_oid(user)})
    return sorted([c for c in cats if c])

@api_router.post("/products")
async def create_product(payload: ProductIn, user: dict = Depends(require_role("admin"))):
    doc = payload.model_dump()
    doc["created_at"] = datetime.now(timezone.utc).isoformat()
    doc["company_id"] = _company_oid(user)
    r = await db.products.insert_one(doc)
    doc["_id"] = r.inserted_id
    return _product_out(doc)

@api_router.patch("/products/{product_id}")
async def update_product(product_id: str, payload: ProductIn, user: dict = Depends(require_role("admin"))):
    existing = await db.products.find_one({"_id": ObjectId(product_id), "company_id": _company_oid(user)})
    if not existing:
        raise HTTPException(404, "Product not found")
    await db.products.update_one({"_id": ObjectId(product_id)}, {"$set": payload.model_dump()})
    doc = await db.products.find_one({"_id": ObjectId(product_id)})
    return _product_out(doc)

@api_router.delete("/products/{product_id}")
async def delete_product(product_id: str, user: dict = Depends(require_role("admin"))):
    existing = await db.products.find_one({"_id": ObjectId(product_id), "company_id": _company_oid(user)})
    if not existing:
        raise HTTPException(404, "Product not found")
    await db.products.delete_one({"_id": ObjectId(product_id)})
    return {"ok": True}

def _product_out(d):
    images = list(d.get("images") or [])
    images.sort(key=lambda x: x.get("order", 0))
    # Legacy compat: derive image_path from the primary (first) gallery image
    primary_path = images[0].get("path") if images else d.get("image_path")
    return {
        "id": str(d["_id"]),
        "name": d["name"],
        "description": d.get("description", ""),
        "category": d["category"],
        "unit_type": d["unit_type"],
        "retail_price": d["retail_price"],
        "cost_price": d.get("cost_price", 0),
        "active": d.get("active", True),
        "created_at": d.get("created_at", ""),
        "image_path": primary_path,
        "images": [
            {"id": img.get("id"), "caption": img.get("caption", ""), "order": img.get("order", 0)}
            for img in images
        ],
    }

ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}
EXT_BY_TYPE = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}

@api_router.post("/products/{product_id}/images")
async def upload_product_image_gallery(product_id: str, file: UploadFile = File(...), caption: str = Form(""), user: dict = Depends(require_role("admin"))):
    existing = await db.products.find_one({"_id": ObjectId(product_id), "company_id": _company_oid(user)})
    if not existing:
        raise HTTPException(404, "Product not found")
    ct = (file.content_type or "").lower()
    if ct not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(400, "Only JPEG, PNG, or WEBP allowed")
    data = await file.read()
    if len(data) > 5 * 1024 * 1024:
        raise HTTPException(400, "Max 5MB image")
    ext = EXT_BY_TYPE[ct]
    img_id = str(uuid.uuid4())
    path = f"{APP_NAME}/products/{product_id}/{img_id}.{ext}"
    result = put_object(path, data, ct)
    images = list(existing.get("images") or [])
    new_img = {
        "id": img_id,
        "path": result["path"],
        "content_type": ct,
        "caption": caption.strip(),
        "order": len(images) + 1,
    }
    images.append(new_img)
    await db.products.update_one({"_id": ObjectId(product_id)}, {"$set": {"images": images}})
    return {"id": img_id, "caption": new_img["caption"], "order": new_img["order"]}

@api_router.patch("/products/{product_id}/images/{img_id}")
async def update_product_image(product_id: str, img_id: str, payload: ProductImageUpdate, user: dict = Depends(require_role("admin"))):
    existing = await db.products.find_one({"_id": ObjectId(product_id), "company_id": _company_oid(user)})
    if not existing:
        raise HTTPException(404, "Product not found")
    images = list(existing.get("images") or [])
    found = next((img for img in images if img.get("id") == img_id), None)
    if not found:
        raise HTTPException(404, "Image not found")
    if payload.caption is not None:
        found["caption"] = payload.caption.strip()
    if payload.order is not None:
        found["order"] = int(payload.order)
    # Re-sort by order so the "primary" calculation is stable
    images.sort(key=lambda x: x.get("order", 0))
    await db.products.update_one({"_id": ObjectId(product_id)}, {"$set": {"images": images}})
    return {"id": img_id, "caption": found.get("caption", ""), "order": found.get("order", 0)}

@api_router.delete("/products/{product_id}/images/{img_id}")
async def delete_product_image(product_id: str, img_id: str, user: dict = Depends(require_role("admin"))):
    existing = await db.products.find_one({"_id": ObjectId(product_id), "company_id": _company_oid(user)})
    if not existing:
        raise HTTPException(404, "Product not found")
    images = [img for img in (existing.get("images") or []) if img.get("id") != img_id]
    # Re-number to keep order contiguous
    images.sort(key=lambda x: x.get("order", 0))
    for i, img in enumerate(images, 1):
        img["order"] = i
    await db.products.update_one({"_id": ObjectId(product_id)}, {"$set": {"images": images}})
    return {"ok": True, "remaining": len(images)}

@api_router.get("/products/{product_id}/images/{img_id}")
async def serve_product_image(product_id: str, img_id: str, request: Request, auth: Optional[str] = Query(None)):
    if auth:
        user = await _user_from_token(auth)
    else:
        user = await get_current_user(request)
    doc = await db.products.find_one({"_id": ObjectId(product_id)})
    if not doc:
        raise HTTPException(404, "Not found")
    if user.get("company_id") and doc.get("company_id") and str(doc["company_id"]) != str(user["company_id"]):
        raise HTTPException(404, "Not found")
    img = next((i for i in (doc.get("images") or []) if i.get("id") == img_id), None)
    if not img:
        raise HTTPException(404, "Image not found")
    data, ct = get_object(img["path"])
    return Response(content=data, media_type=img.get("content_type") or ct, headers={"Cache-Control": "private, max-age=3600"})

@api_router.delete("/products/{product_id}/image")
async def remove_product_image(product_id: str, user: dict = Depends(require_role("admin"))):
    existing = await db.products.find_one({"_id": ObjectId(product_id), "company_id": _company_oid(user)})
    if not existing:
        raise HTTPException(404, "Product not found")
    await db.products.update_one(
        {"_id": ObjectId(product_id)},
        {"$unset": {"image_path": "", "image_content_type": ""}, "$set": {"images": []}},
    )
    return {"ok": True}

@api_router.get("/products/{product_id}/image")
async def get_product_image(product_id: str, request: Request, auth: Optional[str] = Query(None)):
    # Legacy: serve the primary (first) image so existing <img> tags still work.
    if auth:
        user = await _user_from_token(auth)
    else:
        user = await get_current_user(request)
    doc = await db.products.find_one({"_id": ObjectId(product_id)})
    if not doc:
        raise HTTPException(404, "No image")
    if user.get("company_id") and doc.get("company_id") and str(doc["company_id"]) != str(user["company_id"]):
        raise HTTPException(404, "No image")
    images = sorted(list(doc.get("images") or []), key=lambda x: x.get("order", 0))
    if images:
        first = images[0]
        data, ct = get_object(first["path"])
        return Response(content=data, media_type=first.get("content_type") or ct, headers={"Cache-Control": "private, max-age=3600"})
    if doc.get("image_path"):
        data, ct = get_object(doc["image_path"])
        return Response(content=data, media_type=doc.get("image_content_type") or ct, headers={"Cache-Control": "private, max-age=3600"})
    raise HTTPException(404, "No image")

# ---------------- Contract templates ----------------
@api_router.get("/contract-templates")
async def list_templates(user: dict = Depends(get_active_user)):
    docs = await db.contract_templates.find({"company_id": _company_oid(user), "is_deleted": {"$ne": True}}).to_list(200)
    return [{"id": str(d["_id"]), "name": d["name"], "storage_path": d["storage_path"], "size": d.get("size", 0), "created_at": d.get("created_at", "")} for d in docs]

@api_router.post("/contract-templates")
async def upload_template(file: UploadFile = File(...), name: str = Query(...), user: dict = Depends(require_role("admin"))):
    if not (file.filename or "").lower().endswith(".pdf"):
        raise HTTPException(400, "PDF files only")
    data = await file.read()
    if len(data) > 10 * 1024 * 1024:
        raise HTTPException(400, "Max 10MB")
    path = f"{APP_NAME}/contracts/{user['id']}/{uuid.uuid4()}.pdf"
    result = put_object(path, data, "application/pdf")
    doc = {"name": name, "storage_path": result["path"], "size": result["size"], "uploaded_by": user["id"], "company_id": _company_oid(user), "created_at": datetime.now(timezone.utc).isoformat(), "is_deleted": False}
    r = await db.contract_templates.insert_one(doc)
    return {"id": str(r.inserted_id), "name": name, "storage_path": result["path"], "size": result["size"]}

@api_router.delete("/contract-templates/{tpl_id}")
async def delete_template(tpl_id: str, user: dict = Depends(require_role("admin"))):
    existing = await db.contract_templates.find_one({"_id": ObjectId(tpl_id), "company_id": _company_oid(user)})
    if not existing:
        raise HTTPException(404, "Template not found")
    await db.contract_templates.update_one({"_id": ObjectId(tpl_id)}, {"$set": {"is_deleted": True}})
    return {"ok": True}

# ---------------- Quotes ----------------
async def _next_number(counter: str, prefix: str) -> str:
    rec = await db.counters.find_one_and_update({"_id": counter}, {"$inc": {"seq": 1}}, upsert=True, return_document=True)
    seq = rec.get("seq", 1) if rec else 1
    return f"{prefix}-{datetime.now().year}-{seq:04d}"

def _compute_totals(line_items, discount_percent):
    total_retail = round(sum(li["unit_price"] * li["quantity"] for li in line_items), 2)
    sales_price = round(total_retail * (1 - discount_percent / 100.0), 2)
    return total_retail, sales_price

def _check_discount(user, discount_percent):
    cap = DISCOUNT_CAPS.get(user["role"], 0)
    if discount_percent > cap:
        raise HTTPException(403, f"Your role allows max {cap}% discount")

@api_router.get("/quotes")
async def list_quotes(status: Optional[str] = None, user: dict = Depends(get_active_user)):
    q = {"company_id": _company_oid(user)}
    if user["role"] == "sales_rep":
        q["created_by"] = user["id"]
    if status:
        q["status"] = status
    docs = await db.quotes.find(q).sort("created_at", -1).to_list(1000)
    return [_quote_out(d) for d in docs]

@api_router.get("/quotes/stats")
async def quote_stats(user: dict = Depends(get_active_user)):
    q = {"company_id": _company_oid(user)}
    if user["role"] == "sales_rep":
        q["created_by"] = user["id"]
    pipeline = [{"$match": q}, {"$group": {"_id": "$status", "count": {"$sum": 1}, "total": {"$sum": "$sales_price"}}}]
    out = {"draft": {"count": 0, "total": 0}, "sent": {"count": 0, "total": 0}, "accepted": {"count": 0, "total": 0}, "rejected": {"count": 0, "total": 0}, "invoiced": {"count": 0, "total": 0}}
    async for row in db.quotes.aggregate(pipeline):
        out[row["_id"]] = {"count": row["count"], "total": round(row["total"], 2)}
    return out

@api_router.get("/quotes/{quote_id}")
async def get_quote(quote_id: str, user: dict = Depends(get_active_user)):
    doc = await db.quotes.find_one({"_id": ObjectId(quote_id), "company_id": _company_oid(user)})
    if not doc:
        raise HTTPException(404, "Not found")
    if user["role"] == "sales_rep" and doc["created_by"] != user["id"]:
        raise HTTPException(403, "Forbidden")
    return _quote_out(doc)

@api_router.post("/quotes")
async def create_quote(payload: QuoteIn, user: dict = Depends(get_active_user)):
    _check_discount(user, payload.discount_percent)
    line_items = [li.model_dump() for li in payload.line_items]
    total_retail, sales_price = _compute_totals(line_items, payload.discount_percent)
    schedule = [m.model_dump() for m in payload.payment_schedule] if payload.payment_schedule else [dict(m) for m in DEFAULT_PAYMENT_SCHEDULE]
    quote_number = await _next_number("quote", "Q")
    now = datetime.now(timezone.utc).isoformat()
    doc = {
        "quote_number": quote_number,
        "status": "draft",
        "customer": payload.customer.model_dump(),
        "line_items": line_items,
        "total_retail": total_retail,
        "discount_percent": payload.discount_percent,
        "sales_price": sales_price,
        "notes": payload.notes or "",
        "valid_until": payload.valid_until,
        "contract_template_id": payload.contract_template_id,
        "payment_schedule": schedule,
        "signing_token": secrets.token_urlsafe(24),
        "signature": None,
        "events": [],
        "company_id": _company_oid(user),
        "created_by": user["id"],
        "created_by_name": user["name"],
        "created_at": now,
        "updated_at": now,
    }
    r = await db.quotes.insert_one(doc)
    doc["_id"] = r.inserted_id
    await add_quote_event(doc["_id"], "created", actor_id=user["id"], actor_name=user["name"])
    doc = await db.quotes.find_one({"_id": doc["_id"]})
    return _quote_out(doc)

@api_router.patch("/quotes/{quote_id}")
async def update_quote(quote_id: str, payload: QuoteIn, user: dict = Depends(get_active_user)):
    existing = await db.quotes.find_one({"_id": ObjectId(quote_id), "company_id": _company_oid(user)})
    if not existing:
        raise HTTPException(404, "Not found")
    if user["role"] == "sales_rep" and existing["created_by"] != user["id"]:
        raise HTTPException(403, "Forbidden")
    _check_discount(user, payload.discount_percent)
    line_items = [li.model_dump() for li in payload.line_items]
    total_retail, sales_price = _compute_totals(line_items, payload.discount_percent)
    schedule = [m.model_dump() for m in payload.payment_schedule] if payload.payment_schedule else existing.get("payment_schedule") or [dict(m) for m in DEFAULT_PAYMENT_SCHEDULE]
    upd = {
        "customer": payload.customer.model_dump(),
        "line_items": line_items,
        "total_retail": total_retail,
        "discount_percent": payload.discount_percent,
        "sales_price": sales_price,
        "notes": payload.notes or "",
        "valid_until": payload.valid_until,
        "contract_template_id": payload.contract_template_id,
        "payment_schedule": schedule,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.quotes.update_one({"_id": ObjectId(quote_id)}, {"$set": upd})
    doc = await db.quotes.find_one({"_id": ObjectId(quote_id)})
    return _quote_out(doc)

@api_router.post("/quotes/{quote_id}/status")
async def set_status(quote_id: str, payload: StatusUpdate, user: dict = Depends(get_active_user)):
    existing = await db.quotes.find_one({"_id": ObjectId(quote_id), "company_id": _company_oid(user)})
    if not existing:
        raise HTTPException(404, "Not found")
    if user["role"] == "sales_rep" and existing["created_by"] != user["id"]:
        raise HTTPException(403, "Forbidden")
    if existing["status"] == payload.status:
        return {"ok": True}
    await db.quotes.update_one({"_id": ObjectId(quote_id)}, {"$set": {"status": payload.status, "updated_at": datetime.now(timezone.utc).isoformat()}})
    await add_quote_event(
        ObjectId(quote_id),
        "status_changed",
        actor_id=user["id"],
        actor_name=user["name"],
        meta={"from": existing["status"], "to": payload.status},
    )
    return {"ok": True}

class SendToCustomerIn(BaseModel):
    app_url: str
    override_email: Optional[str] = None

@api_router.post("/quotes/{quote_id}/send-to-customer")
async def send_to_customer(quote_id: str, payload: SendToCustomerIn, user: dict = Depends(get_active_user)):
    doc = await db.quotes.find_one({"_id": ObjectId(quote_id), "company_id": _company_oid(user)})
    if not doc:
        raise HTTPException(404, "Not found")
    if user["role"] == "sales_rep" and doc["created_by"] != user["id"]:
        raise HTTPException(403, "Forbidden")
    recipient = (payload.override_email or doc["customer"].get("email") or "").strip()
    if not recipient or "@" not in recipient:
        raise HTTPException(400, "Customer has no email on file. Add one or provide an override.")
    base = payload.app_url.rstrip("/")
    signing_url = f"{base}/sign/{doc['signing_token']}"
    company = await db.companies.find_one({"_id": _company_oid(user)})
    result = await send_quote_email(doc, signing_url, recipient, company)
    # Always emit an event with the outcome
    await add_quote_event(
        doc["_id"],
        "emailed" if result["ok"] else "email_failed",
        actor_id=user["id"],
        actor_name=user["name"],
        meta={"recipient": recipient, "error": result.get("error"), "email_id": result.get("email_id")},
    )
    # Flip status → sent if it was draft/rejected
    if doc["status"] in ("draft", "rejected"):
        await db.quotes.update_one({"_id": doc["_id"]}, {"$set": {"status": "sent", "updated_at": datetime.now(timezone.utc).isoformat()}})
        await add_quote_event(doc["_id"], "status_changed", actor_id=user["id"], actor_name=user["name"], meta={"from": doc["status"], "to": "sent"})
    if not result["ok"]:
        raise HTTPException(400, f"Email could not be sent: {result.get('error')}")
    return {"ok": True, "email_id": result.get("email_id"), "recipient": recipient}

@api_router.delete("/quotes/{quote_id}")
async def delete_quote(quote_id: str, user: dict = Depends(get_active_user)):
    existing = await db.quotes.find_one({"_id": ObjectId(quote_id), "company_id": _company_oid(user)})
    if not existing:
        raise HTTPException(404, "Not found")
    if user["role"] == "sales_rep" and existing["created_by"] != user["id"]:
        raise HTTPException(403, "Forbidden")
    await db.quotes.delete_one({"_id": ObjectId(quote_id)})
    return {"ok": True}

@api_router.post("/quotes/{quote_id}/rotate-signing-token")
async def rotate_signing_token(quote_id: str, user: dict = Depends(get_active_user)):
    existing = await db.quotes.find_one({"_id": ObjectId(quote_id), "company_id": _company_oid(user)})
    if not existing:
        raise HTTPException(404, "Not found")
    if user["role"] == "sales_rep" and existing["created_by"] != user["id"]:
        raise HTTPException(403, "Forbidden")
    token = secrets.token_urlsafe(24)
    await db.quotes.update_one({"_id": existing["_id"]}, {"$set": {"signing_token": token, "signature": None}})
    return {"signing_token": token}

# ---------------- Public signing (no auth) ----------------
@api_router.get("/public/quotes/{token}")
async def public_get_quote(token: str, request: Request):
    doc = await db.quotes.find_one({"signing_token": token})
    if not doc:
        raise HTTPException(404, "Quote not found")
    # First-view tracking: emit one "viewed" event the very first time the link is opened
    has_viewed = any(e.get("type") == "viewed" for e in (doc.get("events") or []))
    if not has_viewed:
        ip = request.client.host if request.client else "unknown"
        ua = request.headers.get("user-agent", "")[:200]
        await add_quote_event(doc["_id"], "viewed", actor_id=None, actor_name="Customer", meta={"ip": ip, "user_agent": ua})
    company = await db.companies.find_one({"_id": doc.get("company_id")}) if doc.get("company_id") else None
    return _public_quote_out(doc, company)

@api_router.post("/public/quotes/{token}/sign")
async def public_sign_quote(token: str, payload: SignatureIn, request: Request):
    doc = await db.quotes.find_one({"signing_token": token})
    if not doc:
        raise HTTPException(404, "Quote not found")
    if doc.get("signature"):
        raise HTTPException(400, "Quote already signed")
    if doc.get("status") == "rejected":
        raise HTTPException(400, "Quote is no longer available")
    # Parse data URL
    data_url = payload.signature_data_url
    if not data_url.startswith("data:image/png;base64,"):
        raise HTTPException(400, "Signature must be a PNG data URL")
    try:
        b64 = data_url.split(",", 1)[1]
        png_bytes = base64.b64decode(b64)
    except Exception:
        raise HTTPException(400, "Invalid signature data")
    if len(png_bytes) > 500_000:
        raise HTTPException(400, "Signature too large")
    quote_id = str(doc["_id"])
    path = f"{APP_NAME}/signatures/{quote_id}/{uuid.uuid4()}.png"
    put_object(path, png_bytes, "image/png")
    ip = request.client.host if request.client else "unknown"
    signature = {
        "signer_name": payload.signer_name.strip(),
        "signed_at": datetime.now(timezone.utc).isoformat(),
        "ip": ip,
        "storage_path": path,
    }
    await db.quotes.update_one(
        {"_id": doc["_id"]},
        {"$set": {"signature": signature, "status": "accepted", "updated_at": datetime.now(timezone.utc).isoformat()}},
    )
    await add_quote_event(
        doc["_id"],
        "signed",
        actor_id=None,
        actor_name=payload.signer_name.strip(),
        meta={"ip": ip, "signer_name": payload.signer_name.strip()},
    )
    return {"ok": True, "signature": signature}

@api_router.get("/public/quotes/{token}/signature.png")
async def public_signature_image(token: str):
    doc = await db.quotes.find_one({"signing_token": token})
    if not doc or not doc.get("signature"):
        raise HTTPException(404, "No signature")
    data, ct = get_object(doc["signature"]["storage_path"])
    return Response(content=data, media_type="image/png", headers={"Cache-Control": "private, max-age=3600"})

@api_router.get("/quotes/{quote_id}/signature.png")
async def authed_signature_image(quote_id: str, request: Request, auth: Optional[str] = Query(None)):
    if auth:
        await _user_from_token(auth)
    else:
        await get_current_user(request)
    doc = await db.quotes.find_one({"_id": ObjectId(quote_id)})
    if not doc or not doc.get("signature"):
        raise HTTPException(404, "No signature")
    data, _ = get_object(doc["signature"]["storage_path"])
    return Response(content=data, media_type="image/png", headers={"Cache-Control": "private, max-age=3600"})

def _quote_out(d):
    return {
        "id": str(d["_id"]),
        "quote_number": d["quote_number"],
        "status": d["status"],
        "customer": d["customer"],
        "line_items": d["line_items"],
        "total_retail": d["total_retail"],
        "discount_percent": d["discount_percent"],
        "sales_price": d["sales_price"],
        "notes": d.get("notes", ""),
        "valid_until": d.get("valid_until"),
        "contract_template_id": d.get("contract_template_id"),
        "payment_schedule": d.get("payment_schedule") or [],
        "signing_token": d.get("signing_token"),
        "signature": d.get("signature"),
        "events": d.get("events", []),
        "created_by": d["created_by"],
        "created_by_name": d.get("created_by_name", ""),
        "created_at": d["created_at"],
        "updated_at": d.get("updated_at", d["created_at"]),
    }

def _public_quote_out(d, company: Optional[dict] = None):
    """Same as _quote_out but excludes internal fields for public/customer view."""
    return {
        "id": str(d["_id"]),
        "quote_number": d["quote_number"],
        "status": d["status"],
        "customer": d["customer"],
        "line_items": d["line_items"],
        "total_retail": d["total_retail"],
        "discount_percent": d["discount_percent"],
        "sales_price": d["sales_price"],
        "notes": d.get("notes", ""),
        "valid_until": d.get("valid_until"),
        "signing_token": d.get("signing_token"),
        "signature": d.get("signature"),
        "payment_schedule": d.get("payment_schedule") or [],
        "created_at": d["created_at"],
        "company": {
            "name": (company or {}).get("name", "Your Contractor"),
            "address": (company or {}).get("address", ""),
            "phone": (company or {}).get("phone", ""),
            "email": (company or {}).get("email", ""),
            "website": (company or {}).get("website", ""),
            "tagline": (company or {}).get("tagline", ""),
            "has_logo": bool((company or {}).get("logo_path")),
        },
    }

# ---------------- PDF generation ----------------
def _build_quote_pdf(quote: dict, company: Optional[dict] = None) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=LETTER, rightMargin=0.6*inch, leftMargin=0.6*inch, topMargin=0.6*inch, bottomMargin=0.6*inch)
    styles = getSampleStyleSheet()
    primary = colors.HexColor("#2B4C3B")
    accent = colors.HexColor("#C07C5B")
    text_secondary = colors.HexColor("#57534E")

    h1 = ParagraphStyle("h1", parent=styles["Heading1"], textColor=primary, fontSize=22, leading=26, spaceAfter=4)
    h2 = ParagraphStyle("h2", parent=styles["Heading2"], textColor=primary, fontSize=14, leading=18, spaceBefore=12, spaceAfter=6)
    body = ParagraphStyle("body", parent=styles["BodyText"], fontSize=10, leading=14, textColor=colors.HexColor("#1C1917"))
    small = ParagraphStyle("small", parent=styles["BodyText"], fontSize=9, textColor=text_secondary)

    elements = []
    cust = quote["customer"]
    company = company or {}
    co_name = (company.get("name") or "Your Contractor").upper()
    # Logo in header (if available)
    if company.get("logo_path"):
        try:
            logo_bytes, _ = get_object(company["logo_path"])
            elements.append(RLImage(io.BytesIO(logo_bytes), width=1.4*inch, height=0.7*inch, kind="proportional"))
            elements.append(Spacer(1, 4))
        except Exception:
            pass
    elements.append(Paragraph(f"{co_name} — PROJECT QUOTE", h1))
    co_lines = []
    if company.get("address"): co_lines.append(company["address"])
    contact_bits = [b for b in [company.get("phone"), company.get("email"), company.get("website")] if b]
    if contact_bits: co_lines.append(" · ".join(contact_bits))
    for line in co_lines:
        elements.append(Paragraph(f"<font size=9 color='#57534E'>{line}</font>", body))
    elements.append(Paragraph(f"Quote #{quote['quote_number']} &nbsp;&nbsp;|&nbsp;&nbsp; Issued {quote['created_at'][:10]}", small))
    if quote.get("valid_until"):
        elements.append(Paragraph(f"Valid until: {quote['valid_until']}", small))
    elements.append(Spacer(1, 14))

    # Customer block — wrap in Paragraphs so long names/addresses don't overflow
    cust_cell = ParagraphStyle("cust_cell", parent=body, fontSize=10, leading=13)
    def _p(text):
        safe = (str(text or "")
                .replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;"))
        return Paragraph(safe or "&nbsp;", cust_cell)
    cust_data = [
        [Paragraph("<b>Prepared For:</b>", ParagraphStyle("h", parent=cust_cell, textColor=text_secondary)),
         Paragraph("<b>Project:</b>", ParagraphStyle("h", parent=cust_cell, textColor=text_secondary))],
        [_p(cust.get("name", "")), _p(cust.get("project_name", "") or "-")],
        [_p(cust.get("address", "")), _p(cust.get("phone", ""))],
        [_p(cust.get("email", "")), _p("")],
    ]
    t = Table(cust_data, colWidths=[3.5*inch, 3.5*inch])
    t.setStyle(TableStyle([
        ("FONTSIZE", (0,0), (-1,-1), 10),
        ("VALIGN", (0,0), (-1,-1), "TOP"),
        ("BOTTOMPADDING", (0,0), (-1,-1), 4),
    ]))
    elements.append(t)
    elements.append(Spacer(1, 12))

    # Scope of work - NO itemized prices!
    elements.append(Paragraph("Scope of Work", h2))
    # Paragraph styles for table cells so long text wraps inside its column
    cell_body = ParagraphStyle("cell_body", parent=body, fontSize=10, leading=13)
    cell_body_small = ParagraphStyle("cell_body_small", parent=body, fontSize=9, leading=12, textColor=text_secondary)
    cell_cat = ParagraphStyle(
        "cell_cat", parent=body, fontSize=8, leading=11, textColor=accent,
        fontName="Helvetica-Bold", spaceAfter=0,
    )
    cell_qty = ParagraphStyle("cell_qty", parent=body, fontSize=10, leading=13, alignment=2)  # right
    cell_idx = ParagraphStyle("cell_idx", parent=body, fontSize=10, leading=13, textColor=text_secondary)

    def _esc(s: str) -> str:
        return (str(s or "")
                .replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;"))

    rows = [[
        Paragraph("<b>#</b>", ParagraphStyle("h", parent=cell_idx, textColor=colors.white)),
        Paragraph("<b>Photo</b>", ParagraphStyle("h", parent=cell_body, textColor=colors.white)),
        Paragraph("<b>Description</b>", ParagraphStyle("h", parent=cell_body, textColor=colors.white)),
        Paragraph("<b>Category</b>", ParagraphStyle("h", parent=cell_body, textColor=colors.white)),
        Paragraph("<b>Quantity</b>", ParagraphStyle("h", parent=cell_qty, textColor=colors.white)),
    ]]
    for i, li in enumerate(quote["line_items"], 1):
        unit_label = {"each": "ea", "sq_ft": "sq ft", "linear_ft": "lin ft", "hour": "hr"}.get(li["unit_type"], li["unit_type"])
        # Photo cell
        photo_cell = ""
        img_path = li.get("image_path")
        if img_path:
            try:
                img_bytes, _ = get_object(img_path)
                photo_cell = RLImage(io.BytesIO(img_bytes), width=0.7*inch, height=0.7*inch, kind="proportional")
            except Exception:
                photo_cell = ""
        # Description: bold name + (optional) detail line. Both wrap inside the column.
        # If a per-photo caption was chosen for this line item, prefer it over the generic description.
        name_html = f"<b>{_esc(li.get('name',''))}</b>"
        per_photo = (li.get("image_caption") or "").strip()
        desc = per_photo or (li.get("description") or "")
        if desc:
            desc_para = Paragraph(name_html + "<br/>" + f"<font size=9 color='#57534E'>{_esc(desc)}</font>", cell_body)
        else:
            desc_para = Paragraph(name_html, cell_body)
        cat_para = Paragraph(_esc(li.get("category", "")).upper(), cell_cat)
        qty_para = Paragraph(f"{li['quantity']:g} {unit_label}", cell_qty)
        rows.append([Paragraph(str(i), cell_idx), photo_cell, desc_para, cat_para, qty_para])

    tbl = Table(rows, colWidths=[0.35*inch, 0.85*inch, 3.5*inch, 1.2*inch, 1.1*inch], repeatRows=1)
    tbl.setStyle(TableStyle([
        ("BACKGROUND", (0,0), (-1,0), primary),
        ("TEXTCOLOR", (0,0), (-1,0), colors.white),
        ("FONTNAME", (0,0), (-1,0), "Helvetica-Bold"),
        ("FONTSIZE", (0,0), (-1,-1), 10),
        ("GRID", (0,0), (-1,-1), 0.4, colors.HexColor("#E5E0D8")),
        ("VALIGN", (0,0), (-1,-1), "TOP"),
        ("VALIGN", (1,1), (1,-1), "MIDDLE"),  # photo column vertically centered
        ("ROWBACKGROUNDS", (0,1), (-1,-1), [colors.white, colors.HexColor("#F9F8F6")]),
        ("LEFTPADDING", (0,0), (-1,-1), 6),
        ("RIGHTPADDING", (0,0), (-1,-1), 6),
        ("TOPPADDING", (0,0), (-1,-1), 6),
        ("BOTTOMPADDING", (0,0), (-1,-1), 6),
    ]))
    elements.append(tbl)
    elements.append(Spacer(1, 16))

    # Pricing summary (ONLY total retail, discount, sales price)
    elements.append(Paragraph("Investment Summary", h2))
    pricing = [
        ["Total Retail Price", f"${quote['total_retail']:,.2f}"],
        [f"Discount ({quote['discount_percent']:.2f}%)", f"- ${quote['total_retail'] - quote['sales_price']:,.2f}"],
        ["Agreed Sales Price", f"${quote['sales_price']:,.2f}"],
    ]
    pt = Table(pricing, colWidths=[5.0*inch, 2.0*inch])
    pt.setStyle(TableStyle([
        ("FONTSIZE", (0,0), (-1,-1), 11),
        ("ALIGN", (1,0), (1,-1), "RIGHT"),
        ("BOTTOMPADDING", (0,0), (-1,-1), 6),
        ("TOPPADDING", (0,0), (-1,-1), 6),
        ("LINEBELOW", (0,0), (-1,1), 0.4, colors.HexColor("#E5E0D8")),
        ("BACKGROUND", (0,2), (-1,2), primary),
        ("TEXTCOLOR", (0,2), (-1,2), colors.white),
        ("FONTNAME", (0,2), (-1,2), "Helvetica-Bold"),
    ]))
    elements.append(pt)

    # Payment schedule
    schedule = quote.get("payment_schedule") or []
    if schedule:
        elements.append(Spacer(1, 14))
        elements.append(Paragraph("Payment Schedule", h2))
        ms_cell = ParagraphStyle("ms_cell", parent=body, fontSize=10, leading=13)
        ms_right = ParagraphStyle("ms_right", parent=body, fontSize=10, leading=13, alignment=2)
        sched_rows = [[
            Paragraph("<b>#</b>", ParagraphStyle("h", parent=ms_cell, textColor=colors.white)),
            Paragraph("<b>Milestone</b>", ParagraphStyle("h", parent=ms_cell, textColor=colors.white)),
            Paragraph("<b>Due</b>", ParagraphStyle("h", parent=ms_cell, textColor=colors.white)),
            Paragraph("<b>%</b>", ParagraphStyle("h", parent=ms_right, textColor=colors.white)),
            Paragraph("<b>Amount</b>", ParagraphStyle("h", parent=ms_right, textColor=colors.white)),
        ]]
        sp = float(quote.get("sales_price") or 0)
        total_pct = 0.0
        for i, m in enumerate(sorted(schedule, key=lambda x: x.get("order", i)), 1):
            pct = float(m.get("percent") or 0)
            amt = round(sp * pct / 100.0, 2)
            total_pct += pct
            label = _esc(m.get("label", ""))
            due = _esc(m.get("due_label", "") or "—")
            sched_rows.append([
                Paragraph(str(i), ms_cell),
                Paragraph(label, ms_cell),
                Paragraph(due, ms_cell),
                Paragraph(f"{pct:.1f}%", ms_right),
                Paragraph(f"${amt:,.2f}", ms_right),
            ])
        sched_rows.append([
            Paragraph("", ms_cell),
            Paragraph("<b>Total</b>", ms_cell),
            Paragraph("", ms_cell),
            Paragraph(f"<b>{total_pct:.1f}%</b>", ms_right),
            Paragraph(f"<b>${round(sp * total_pct / 100.0, 2):,.2f}</b>", ms_right),
        ])
        st_tbl = Table(sched_rows, colWidths=[0.35*inch, 2.6*inch, 2.4*inch, 0.7*inch, 1.0*inch], repeatRows=1)
        st_tbl.setStyle(TableStyle([
            ("BACKGROUND", (0,0), (-1,0), primary),
            ("TEXTCOLOR", (0,0), (-1,0), colors.white),
            ("FONTNAME", (0,0), (-1,0), "Helvetica-Bold"),
            ("FONTSIZE", (0,0), (-1,-1), 10),
            ("GRID", (0,0), (-1,-2), 0.4, colors.HexColor("#E5E0D8")),
            ("VALIGN", (0,0), (-1,-1), "TOP"),
            ("BACKGROUND", (0,-1), (-1,-1), colors.HexColor("#F3F0EA")),
            ("LINEABOVE", (0,-1), (-1,-1), 0.6, primary),
            ("LEFTPADDING", (0,0), (-1,-1), 6),
            ("RIGHTPADDING", (0,0), (-1,-1), 6),
            ("TOPPADDING", (0,0), (-1,-1), 6),
            ("BOTTOMPADDING", (0,0), (-1,-1), 6),
        ]))
        elements.append(st_tbl)

    if quote.get("notes"):
        elements.append(Spacer(1, 14))
        elements.append(Paragraph("Notes", h2))
        elements.append(Paragraph(quote["notes"].replace("\n", "<br/>"), body))

    elements.append(Spacer(1, 22))
    elements.append(Paragraph("Signatures", h2))
    sig_record = quote.get("signature")
    customer_sig_cell = "_________________________"
    customer_date_cell = "____________"
    customer_caption = "Customer Signature"
    if sig_record:
        try:
            sig_bytes, _ = get_object(sig_record["storage_path"])
            customer_sig_cell = RLImage(io.BytesIO(sig_bytes), width=2.0*inch, height=0.7*inch, kind="proportional")
        except Exception:
            customer_sig_cell = sig_record.get("signer_name", "Signed electronically")
        customer_date_cell = sig_record.get("signed_at", "")[:10]
        customer_caption = f"Customer Signature — {sig_record.get('signer_name', '')}"
    sig = [
        [customer_caption, "Date", "Authorized Representative", "Date"],
        [customer_sig_cell, customer_date_cell, "_________________________", "____________"],
    ]
    st = Table(sig, colWidths=[2.2*inch, 1.0*inch, 2.2*inch, 1.0*inch])
    st.setStyle(TableStyle([
        ("FONTSIZE", (0,0), (-1,-1), 9),
        ("TEXTCOLOR", (0,0), (-1,0), text_secondary),
        ("VALIGN", (0,1), (-1,1), "BOTTOM"),
        ("TOPPADDING", (0,1), (-1,1), 6),
    ]))
    elements.append(st)
    if sig_record:
        elements.append(Spacer(1, 6))
        meta = f"Signed electronically by {sig_record.get('signer_name','')} on {sig_record.get('signed_at','')[:19].replace('T',' ')} UTC · IP {sig_record.get('ip','')}"
        elements.append(Paragraph(f"<font size=8 color='#57534E'>{meta}</font>", body))

    doc.build(elements)
    buf.seek(0)
    return buf.read()

DEFAULT_CONTRACT_TERMS = """REMODEL PRO — STANDARD CONTRACT TERMS

1. Acceptance: This quote constitutes an offer to perform the scope of work described, valid for the period stated above. Customer acceptance is indicated by signature.

2. Payment Terms: A deposit of 30% of the Agreed Sales Price is due upon signing. Progress payments are required at agreed milestones. Final payment is due upon substantial completion.

3. Change Orders: Any change to the agreed scope must be documented in a written change order signed by both parties prior to execution. Additional fees may apply.

4. Materials & Workmanship: All work shall be performed in a workmanlike manner in accordance with applicable building codes. Materials are warranted as supplied by the manufacturer.

5. Limited Warranty: Contractor warrants its labor against defects for one (1) year from completion. Manufacturer warranties pass through to the customer.

6. Site Conditions: Customer shall provide reasonable access to the work area, electricity, and water. Concealed or unforeseen conditions may require change orders.

7. Cancellation: Customer may cancel within 3 business days of signing. Cancellations after work begins are subject to reimbursement of materials and labor incurred.

8. Indemnification & Insurance: Contractor shall maintain general liability and workers' compensation insurance. Each party shall be responsible for its own negligent acts.

9. Dispute Resolution: Any dispute arising under this contract shall first be addressed through good-faith negotiation. Unresolved disputes shall be submitted to binding arbitration.

10. Entire Agreement: This document, together with the attached quote, constitutes the entire agreement between the parties and supersedes all prior discussions."""

def _build_terms_pdf() -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=LETTER, rightMargin=0.6*inch, leftMargin=0.6*inch, topMargin=0.7*inch, bottomMargin=0.6*inch)
    styles = getSampleStyleSheet()
    primary = colors.HexColor("#2B4C3B")
    h1 = ParagraphStyle("h1", parent=styles["Heading1"], textColor=primary, fontSize=18, leading=22, spaceAfter=10)
    body = ParagraphStyle("body", parent=styles["BodyText"], fontSize=10, leading=14)
    elements = [Paragraph("Contract Terms & Conditions", h1)]
    for para in DEFAULT_CONTRACT_TERMS.split("\n\n"):
        elements.append(Paragraph(para.replace("\n", "<br/>"), body))
        elements.append(Spacer(1, 6))
    doc.build(elements)
    buf.seek(0)
    return buf.read()

def _merge_pdfs(*pdf_bytes_list: bytes) -> bytes:
    writer = PdfWriter()
    for b in pdf_bytes_list:
        reader = PdfReader(io.BytesIO(b))
        for page in reader.pages:
            writer.add_page(page)
    out = io.BytesIO()
    writer.write(out)
    out.seek(0)
    return out.read()

@api_router.get("/quotes/{quote_id}/pdf")
async def quote_pdf(quote_id: str, request: Request, auth: Optional[str] = Query(None)):
    # Support either cookie/header or ?auth=token (for in-browser PDF view)
    user = await _user_from_token(auth) if auth else await get_current_user(request)
    doc = await db.quotes.find_one({"_id": ObjectId(quote_id), "company_id": ObjectId(user["company_id"])} if user.get("company_id") else {"_id": ObjectId(quote_id)})
    if not doc:
        raise HTTPException(404, "Not found")
    if user["role"] == "sales_rep" and doc["created_by"] != user["id"]:
        raise HTTPException(403, "Forbidden")
    company = await db.companies.find_one({"_id": doc.get("company_id")}) if doc.get("company_id") else None
    quote_pdf_bytes = _build_quote_pdf(doc, company)

    parts = [quote_pdf_bytes]
    tpl_id = doc.get("contract_template_id")
    if tpl_id:
        tpl = await db.contract_templates.find_one({"_id": ObjectId(tpl_id), "is_deleted": {"$ne": True}})
        if tpl:
            tpl_bytes, _ = get_object(tpl["storage_path"])
            parts.append(tpl_bytes)
    else:
        parts.append(_build_terms_pdf())
    final = _merge_pdfs(*parts)
    return StreamingResponse(io.BytesIO(final), media_type="application/pdf", headers={"Content-Disposition": f'inline; filename="quote-{doc["quote_number"]}.pdf"'})

async def _user_from_token(token: str) -> dict:
    try:
        payload = jwt.decode(token, get_jwt_secret(), algorithms=[JWT_ALG])
        user = await db.users.find_one({"_id": ObjectId(payload["sub"])})
        if not user:
            raise HTTPException(401, "User not found")
        return {
            "id": str(user["_id"]),
            "email": user["email"],
            "name": user["name"],
            "role": user["role"],
            "company_id": str(user.get("company_id")) if user.get("company_id") else None,
        }
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Invalid token")

# ---------------- Invoices ----------------
@api_router.get("/invoices")
async def list_invoices(user: dict = Depends(get_active_user)):
    q = {"company_id": _company_oid(user)}
    if user["role"] == "sales_rep":
        q["created_by"] = user["id"]
    docs = await db.invoices.find(q).sort("created_at", -1).to_list(1000)
    return [_invoice_out(d) for d in docs]

@api_router.get("/invoices/{invoice_id}")
async def get_invoice(invoice_id: str, user: dict = Depends(get_active_user)):
    doc = await db.invoices.find_one({"_id": ObjectId(invoice_id), "company_id": _company_oid(user)})
    if not doc:
        raise HTTPException(404, "Not found")
    if user["role"] == "sales_rep" and doc.get("created_by") != user["id"]:
        raise HTTPException(403, "Forbidden")
    return _invoice_out(doc)

@api_router.post("/quotes/{quote_id}/invoice")
async def create_invoice_from_quote(quote_id: str, user: dict = Depends(get_active_user)):
    q = await db.quotes.find_one({"_id": ObjectId(quote_id), "company_id": _company_oid(user)})
    if not q:
        raise HTTPException(404, "Quote not found")
    if user["role"] == "sales_rep" and q["created_by"] != user["id"]:
        raise HTTPException(403, "Forbidden")
    existing = await db.invoices.find_one({"quote_id": str(q["_id"])})
    if existing:
        return _invoice_out(existing)
    number = await _next_number("invoice", "INV")
    doc = {
        "invoice_number": number,
        "quote_id": str(q["_id"]),
        "quote_number": q["quote_number"],
        "customer": q["customer"],
        "total_retail": q["total_retail"],
        "discount_percent": q["discount_percent"],
        "sales_price": q["sales_price"],
        "amount_paid": 0.0,
        "status": "unpaid",
        "company_id": _company_oid(user),
        "created_by": q["created_by"],
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    r = await db.invoices.insert_one(doc)
    await db.quotes.update_one({"_id": q["_id"]}, {"$set": {"status": "invoiced"}})
    await add_quote_event(
        q["_id"],
        "invoiced",
        actor_id=user["id"],
        actor_name=user["name"],
        meta={"invoice_id": str(r.inserted_id), "invoice_number": number},
    )
    doc["_id"] = r.inserted_id
    return _invoice_out(doc)

@api_router.post("/invoices/{invoice_id}/payments")
async def add_payment(invoice_id: str, payload: PaymentIn, user: dict = Depends(get_active_user)):
    inv = await db.invoices.find_one({"_id": ObjectId(invoice_id), "company_id": _company_oid(user)})
    if not inv:
        raise HTTPException(404, "Not found")
    new_paid = round(inv.get("amount_paid", 0) + payload.amount, 2)
    if new_paid >= inv["sales_price"]:
        new_paid = inv["sales_price"]
        status = "paid"
    elif new_paid > 0:
        status = "partial"
    else:
        status = "unpaid"
    await db.invoices.update_one({"_id": inv["_id"]}, {"$set": {"amount_paid": new_paid, "status": status}})
    inv["amount_paid"] = new_paid
    inv["status"] = status
    return _invoice_out(inv)

def _invoice_out(d):
    return {
        "id": str(d["_id"]),
        "invoice_number": d["invoice_number"],
        "quote_id": d["quote_id"],
        "quote_number": d["quote_number"],
        "customer": d["customer"],
        "total_retail": d["total_retail"],
        "discount_percent": d["discount_percent"],
        "sales_price": d["sales_price"],
        "amount_paid": d.get("amount_paid", 0),
        "status": d.get("status", "unpaid"),
        "created_at": d["created_at"],
    }

# ---------------- Settings ----------------
@api_router.get("/settings/discount-caps")
async def discount_caps(_: dict = Depends(get_current_user)):
    return DISCOUNT_CAPS

# ---------------- Bootstrap ----------------
@app.on_event("startup")
async def on_startup():
    await db.users.create_index("email", unique=True)
    await db.products.create_index([("category", 1), ("name", 1)])
    await db.quotes.create_index([("created_at", -1)])
    await db.quotes.create_index("signing_token", unique=True, sparse=True)
    await db.invoices.create_index([("created_at", -1)])
    await db.login_attempts.create_index("identifier")
    # Backfill signing tokens on existing quotes
    async for q in db.quotes.find({"signing_token": {"$exists": False}}, {"_id": 1}):
        await db.quotes.update_one({"_id": q["_id"]}, {"$set": {"signing_token": secrets.token_urlsafe(24)}})
    # Backfill events array
    async for q in db.quotes.find({"events": {"$exists": False}}, {"_id": 1, "created_at": 1, "created_by": 1, "created_by_name": 1}):
        initial = [{
            "id": str(uuid.uuid4()),
            "type": "created",
            "actor_id": q.get("created_by"),
            "actor_name": q.get("created_by_name", "Unknown"),
            "meta": {},
            "at": q.get("created_at", datetime.now(timezone.utc).isoformat()),
        }]
        await db.quotes.update_one({"_id": q["_id"]}, {"$set": {"events": initial}})
    # Backfill payment_schedule on existing quotes with the default 30/40/30 schedule
    default_schedule_doc = [dict(m) for m in DEFAULT_PAYMENT_SCHEDULE]
    result = await db.quotes.update_many({"payment_schedule": {"$exists": False}}, {"$set": {"payment_schedule": default_schedule_doc}})
    if result.modified_count:
        logger.info(f"Backfilled payment_schedule on {result.modified_count} quotes")
    # Backfill products: migrate single image_path → images[] gallery so old data works with the new endpoints
    async for p in db.products.find({"image_path": {"$exists": True, "$ne": None}, "images": {"$in": [None, []]}}, {"_id": 1, "image_path": 1, "image_content_type": 1}):
        await db.products.update_one(
            {"_id": p["_id"]},
            {"$set": {"images": [{
                "id": str(uuid.uuid4()),
                "path": p["image_path"],
                "content_type": p.get("image_content_type") or "image/png",
                "caption": "",
                "order": 1,
            }]}},
        )
    # Reload Resend key in case it changed
    resend.api_key = os.environ.get("RESEND_API_KEY") or ""
    # Backfill company subscription fields on existing companies
    bf = await db.companies.update_many(
        {"status": {"$exists": False}},
        {"$set": {"status": "active", "subscription_tier": "pro", "subscription_expires_at": None}},
    )
    if bf.modified_count:
        logger.info(f"Backfilled subscription on {bf.modified_count} companies")
    # Seed platform superadmin
    OWNER_EMAIL = os.environ.get("OWNER_EMAIL", "owner@remodelpro.com")
    OWNER_PASSWORD = os.environ.get("OWNER_PASSWORD", "Owner@2026!")
    owner = await db.users.find_one({"email": OWNER_EMAIL})
    if not owner:
        await db.users.insert_one({
            "email": OWNER_EMAIL,
            "password_hash": hash_password(OWNER_PASSWORD),
            "name": "Platform Owner",
            "role": "superadmin",
            "company_id": None,
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        logger.info(f"Seeded platform superadmin: {OWNER_EMAIL}")
    else:
        # Ensure role + password if env changed
        upd = {}
        if owner.get("role") != "superadmin":
            upd["role"] = "superadmin"
            upd["company_id"] = None
        if not verify_password(OWNER_PASSWORD, owner["password_hash"]):
            upd["password_hash"] = hash_password(OWNER_PASSWORD)
        if upd:
            await db.users.update_one({"_id": owner["_id"]}, {"$set": upd})
            logger.info("Updated platform superadmin from env")
    # Seed admin
    admin_email = os.environ.get("ADMIN_EMAIL", "admin@example.com")
    admin_password = os.environ.get("ADMIN_PASSWORD", "admin123")
    # Ensure a Default Company exists for legacy data + the seed admin
    default_company = await db.companies.find_one({"is_default_seed": True})
    if not default_company:
        cresult = await db.companies.insert_one({
            "name": "Remodel Pro Demo Co.",
            "address": "1200 Pacific Ave, Suite 200",
            "phone": "(555) 010-2026",
            "email": admin_email,
            "website": "https://remodelpro.example",
            "tagline": "Kitchen, Bath & Whole-Home Renovations",
            "is_default_seed": True,
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        default_company_id = cresult.inserted_id
    else:
        default_company_id = default_company["_id"]
    existing = await db.users.find_one({"email": admin_email})
    if not existing:
        await db.users.insert_one({
            "email": admin_email,
            "password_hash": hash_password(admin_password),
            "name": "Admin",
            "role": "admin",
            "company_id": default_company_id,
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        logger.info(f"Seeded admin user: {admin_email}")
    else:
        update = {}
        if not verify_password(admin_password, existing["password_hash"]):
            update["password_hash"] = hash_password(admin_password)
            logger.info("Updated admin password from env")
        if not existing.get("company_id"):
            update["company_id"] = default_company_id
        if update:
            await db.users.update_one({"_id": existing["_id"]}, {"$set": update})
    # Backfill company_id on legacy users/products/quotes/invoices/templates
    for coll in ("users", "products", "quotes", "invoices", "contract_templates"):
        result = await db[coll].update_many({"company_id": {"$exists": False}}, {"$set": {"company_id": default_company_id}})
        if result.modified_count:
            logger.info(f"Backfilled company_id on {result.modified_count} {coll}")
    # Seed sample products only if no products exist for the default company
    if await db.products.count_documents({"company_id": default_company_id}) == 0:
        sample = [
            {"name": "Quartz Countertop Installation", "description": "Premium quartz with edge profile", "category": "Kitchen", "unit_type": "sq_ft", "retail_price": 85.0, "cost_price": 45.0, "active": True},
            {"name": "Custom Cabinet — Base", "description": "Solid wood base cabinet", "category": "Kitchen", "unit_type": "linear_ft", "retail_price": 320.0, "cost_price": 180.0, "active": True},
            {"name": "Engineered Hardwood Flooring", "description": "Oak engineered hardwood, install + finish", "category": "Flooring", "unit_type": "sq_ft", "retail_price": 14.5, "cost_price": 7.25, "active": True},
            {"name": "Porcelain Tile Floor", "description": "Large format porcelain, prep + install", "category": "Flooring", "unit_type": "sq_ft", "retail_price": 18.0, "cost_price": 9.5, "active": True},
            {"name": "Full Bathroom Demolition", "description": "Tear-out and disposal", "category": "Bathroom", "unit_type": "each", "retail_price": 1800.0, "cost_price": 900.0, "active": True},
            {"name": "Walk-in Tile Shower", "description": "Custom tile shower with glass enclosure", "category": "Bathroom", "unit_type": "each", "retail_price": 8500.0, "cost_price": 4200.0, "active": True},
            {"name": "Licensed Electrical Work", "description": "Master electrician labor", "category": "Electrical", "unit_type": "hour", "retail_price": 145.0, "cost_price": 65.0, "active": True},
            {"name": "Plumbing Rough-in", "description": "Per fixture rough-in", "category": "Plumbing", "unit_type": "each", "retail_price": 425.0, "cost_price": 180.0, "active": True},
        ]
        for s in sample:
            s["created_at"] = datetime.now(timezone.utc).isoformat()
            s["company_id"] = default_company_id
        await db.products.insert_many(sample)
        logger.info("Seeded sample products for default company")
    try:
        init_storage()
        logger.info("Storage initialized")
    except Exception as e:
        logger.error(f"Storage init failed: {e}")

@app.on_event("shutdown")
async def shutdown():
    client.close()

# Mount router and CORS
app.include_router(api_router)
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)
