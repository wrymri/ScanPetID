"""ScanPetID API. SQLite locally, Postgres in production (DATABASE_URL)."""
from __future__ import annotations

import os
import secrets
from datetime import datetime, timedelta, timezone
from io import BytesIO
from typing import Literal, Optional

import qrcode
from fastapi import Depends, FastAPI, File, Header, HTTPException, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, ImageOps, UnidentifiedImageError
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import (Boolean, DateTime, Float, ForeignKey, Integer, LargeBinary,
                        String, Text, create_engine, delete, func, select)
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, relationship

UNIT_PRICE_CENTS = 699
CLINIC_COMMISSION_CENTS = 250
MAX_UPLOAD_BYTES = 5 * 1024 * 1024
MAX_ALERTS_PER_10_MIN = 5
ID_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def database_url() -> str:
    url = os.getenv("DATABASE_URL", "sqlite:///./scanpetid.db")
    for prefix in ("postgresql://", "postgres://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix):]
    return url


engine = create_engine(database_url(), pool_pre_ping=True)


def now() -> datetime:
    return datetime.now(timezone.utc)


def new_public_id() -> str:
    return secrets.token_urlsafe(12)


class Base(DeclarativeBase):
    pass


class Tag(Base):
    __tablename__ = "tags"
    id: Mapped[str] = mapped_column(String(16), primary_key=True)
    # Used in public URLs, so the lost feed never reveals the tag ID.
    public_id: Mapped[str] = mapped_column(String(32), unique=True, default=new_public_id)
    status: Mapped[str] = mapped_column(String(16), default="Available")
    pet_name: Mapped[str] = mapped_column(String(60), default="")
    pet_type: Mapped[str] = mapped_column(String(8), default="Dog")
    phone: Mapped[str] = mapped_column(String(24), default="")
    notes: Mapped[str] = mapped_column(Text, default="")
    clinic_id: Mapped[Optional[str]] = mapped_column(String(40))
    consent_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    lost_since: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    alerts: Mapped[list[Alert]] = relationship(cascade="all, delete-orphan", order_by="Alert.id.desc()")
    photo: Mapped[Optional[Photo]] = relationship(cascade="all, delete-orphan")


class Alert(Base):
    __tablename__ = "scan_alerts"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    tag_id: Mapped[str] = mapped_column(ForeignKey("tags.id"), index=True)
    lat: Mapped[float] = mapped_column(Float)
    lng: Mapped[float] = mapped_column(Float)
    timestamp: Mapped[str] = mapped_column(String(40))
    fallback: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Photo(Base):
    __tablename__ = "photos"
    tag_id: Mapped[str] = mapped_column(ForeignKey("tags.id"), primary_key=True)
    data: Mapped[bytes] = mapped_column(LargeBinary)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


Base.metadata.create_all(engine)


def get_db():
    with Session(engine) as session:
        yield session


def require_admin(x_admin_key: str = Header(default="")) -> None:
    """Temporary guard until real clinic/owner logins exist (step 2). Fails closed."""
    key = os.getenv("ADMIN_KEY")
    if not key:
        raise HTTPException(503, "ADMIN_KEY is not configured")
    if not secrets.compare_digest(x_admin_key.encode(), key.encode()):
        raise HTTPException(401, "Invalid admin key")


admin = [Depends(require_admin)]


class RegisterIn(BaseModel):
    tag_id: str = Field(max_length=16)
    pet_name: str = Field(min_length=1, max_length=60)
    pet_type: Literal["Dog", "Cat"] = "Dog"
    phone: str
    clinic_id: str = Field(max_length=40)

    @field_validator("phone")
    @classmethod
    def belgian_phone(cls, value: str) -> str:
        digits = value.replace(" ", "")
        if not (digits.startswith("+32") and digits[3:].isascii() and digits[3:].isdigit()
                and len(digits[3:]) in (8, 9) and digits[3] != "0"):
            raise ValueError("Expected a Belgian number, e.g. +32 470 12 34 56")
        return value.strip()


class TagPatch(BaseModel):
    pet_name: Optional[str] = Field(None, min_length=1, max_length=60)
    notes: Optional[str] = Field(None, max_length=500)
    lost_mode: Optional[bool] = None


class AlertIn(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    timestamp: str = Field(max_length=40)
    fallback: bool = False


class BatchIn(BaseModel):
    count: int = Field(ge=1, le=500)


def find_tag(db: Session, tag_id: str) -> Tag:
    tag = db.get(Tag, tag_id.upper())
    if not tag:
        raise HTTPException(404, "Tag not found")
    return tag


def require_consented(tag: Tag) -> None:
    if tag.status not in ("Active", "Lost"):
        raise HTTPException(409, "Tag is not activated")


def photo_url(tag: Tag) -> Optional[str]:
    if not tag.photo:
        return None
    return f"/api/photos/{tag.public_id}?v={int(tag.photo.updated_at.timestamp())}"


def alert_out(alert: Alert) -> dict:
    return {"id": str(alert.id), "lat": alert.lat, "lng": alert.lng,
            "timestamp": alert.timestamp, "fallback": alert.fallback}


def full_tag(tag: Tag) -> dict:
    return {"id": tag.id, "status": tag.status, "lost_mode": tag.status == "Lost",
            "pet_name": tag.pet_name, "pet_type": tag.pet_type, "phone": tag.phone,
            "notes": tag.notes, "clinic_id": tag.clinic_id, "photo_url": photo_url(tag),
            "scan_alerts": [alert_out(a) for a in tag.alerts]}


def public_tag(tag: Tag) -> dict:
    """What a passerby sees: nothing personal before consent, never the alerts."""
    out = {"id": tag.id, "status": tag.status, "lost_mode": tag.status == "Lost"}
    if tag.status in ("Active", "Lost"):
        out |= {"pet_name": tag.pet_name, "pet_type": tag.pet_type, "phone": tag.phone,
                "notes": tag.notes, "photo_url": photo_url(tag)}
    return out


SEED = {
    1: ("Active", "Milo", "Dog", "+32 470 12 34 56"),
    2: ("Lost", "Luna", "Cat", "+32 475 88 21 09"),
    3: ("Lost", "Max", "Dog", "+32 486 44 19 30"),
}


def reset_allowed() -> bool:
    return os.getenv("ALLOW_RESET") == "1"


app = FastAPI(title="ScanPetID Brussels API", version="2.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("ALLOWED_ORIGINS", "http://localhost:5173").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/ping")
def ping():
    """For uptime monitors: does not touch the database, so Neon can stay asleep."""
    return {"status": "ok"}


@app.get("/api/health")
def health(db: Session = Depends(get_db)):
    db.execute(select(1))
    return {"status": "ok"}


@app.post("/api/reset")
def reset(db: Session = Depends(get_db)):
    """Wipes the database and loads demo data. Tests and local development only."""
    if not reset_allowed():
        raise HTTPException(404, "Not found")
    for model in (Alert, Photo, Tag):
        db.execute(delete(model))
    for n in range(1, 21):
        status, name, kind, phone = SEED.get(n, ("Available", "", "Dog", ""))
        db.add(Tag(id=f"SP-{n:03}", status=status, pet_name=name, pet_type=kind, phone=phone,
                   consent_at=now() if n in SEED else None,
                   lost_since=now() if status == "Lost" else None))
    db.commit()
    return [full_tag(t) for t in db.scalars(select(Tag).order_by(Tag.id))]


@app.get("/api/tags", dependencies=admin)
def list_tags(db: Session = Depends(get_db)):
    return [full_tag(t) for t in db.scalars(select(Tag).order_by(Tag.id))]


@app.post("/api/admin/tags", status_code=201, dependencies=admin)
def create_blank_tags(batch: BatchIn, db: Session = Depends(get_db)):
    """New tags with unguessable IDs, ready to be printed."""
    ids = ["SP-" + "".join(secrets.choice(ID_ALPHABET) for _ in range(8)) for _ in range(batch.count)]
    db.add_all(Tag(id=i) for i in ids)
    db.commit()
    return {"ids": ids}


@app.get("/api/admin/stats", dependencies=admin)
def stats(db: Session = Depends(get_db)):
    sold = db.scalar(select(func.count()).select_from(Tag).where(Tag.status != "Available"))
    return {"tags_sold": sold,
            "gross_revenue": sold * UNIT_PRICE_CENTS / 100,
            "clinic_payouts": sold * CLINIC_COMMISSION_CENTS / 100,
            "net_profit": sold * (UNIT_PRICE_CENTS - CLINIC_COMMISSION_CENTS) / 100}


@app.post("/api/clinic/register", status_code=201, dependencies=admin)
def register(body: RegisterIn, db: Session = Depends(get_db)):
    tag = find_tag(db, body.tag_id)
    if tag.status != "Available":
        raise HTTPException(409, "Tag is already registered")
    tag.status = "Pending GDPR"
    tag.pet_name, tag.pet_type = body.pet_name, body.pet_type
    tag.phone, tag.clinic_id = body.phone, body.clinic_id
    db.commit()
    return full_tag(tag)


@app.post("/api/tags/{tag_id}/consent", dependencies=admin)
def consent(tag_id: str, db: Session = Depends(get_db)):
    tag = find_tag(db, tag_id)
    if tag.status != "Pending GDPR":
        raise HTTPException(409, "Tag is not waiting for consent")
    tag.status, tag.consent_at = "Active", now()
    db.commit()
    return full_tag(tag)


@app.get("/api/tags/{tag_id}")
def get_tag(tag_id: str, db: Session = Depends(get_db)):
    return public_tag(find_tag(db, tag_id))


@app.patch("/api/tags/{tag_id}", dependencies=admin)
def update_tag(tag_id: str, body: TagPatch, db: Session = Depends(get_db)):
    tag = find_tag(db, tag_id)
    if body.pet_name is not None:
        tag.pet_name = body.pet_name
    if body.notes is not None:
        tag.notes = body.notes
    if body.lost_mode is not None:
        require_consented(tag)
        if body.lost_mode != (tag.status == "Lost"):
            tag.status = "Lost" if body.lost_mode else "Active"
            tag.lost_since = now() if body.lost_mode else None
    db.commit()
    return full_tag(tag)


@app.post("/api/tags/{tag_id}/scan-alert", status_code=201)
def create_alert(tag_id: str, body: AlertIn, db: Session = Depends(get_db)):
    tag = find_tag(db, tag_id)
    require_consented(tag)
    recent = db.scalar(select(func.count()).select_from(Alert).where(
        Alert.tag_id == tag.id, Alert.created_at > now() - timedelta(minutes=10)))
    if recent >= MAX_ALERTS_PER_10_MIN:
        raise HTTPException(429, "Too many alerts, try again later")
    alert = Alert(tag_id=tag.id, **body.model_dump())
    db.add(alert)
    db.commit()
    return alert_out(alert)


@app.delete("/api/tags/{tag_id}/scan-alert/{alert_id}", dependencies=admin)
def dismiss_alert(tag_id: str, alert_id: int, db: Session = Depends(get_db)):
    tag = find_tag(db, tag_id)
    alert = db.get(Alert, alert_id)
    if not alert or alert.tag_id != tag.id:
        raise HTTPException(404, "Alert not found")
    tag.alerts.remove(alert)
    db.commit()
    return full_tag(tag)


@app.put("/api/tags/{tag_id}/photo", dependencies=admin)
def upload_photo(tag_id: str, file: UploadFile = File(...), db: Session = Depends(get_db)):
    tag = find_tag(db, tag_id)
    raw = file.file.read(MAX_UPLOAD_BYTES + 1)
    if len(raw) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, "Photo is larger than 5 MB")
    try:
        # Re-encoding drops EXIF metadata, including the GPS position of the owner's home.
        image = ImageOps.exif_transpose(Image.open(BytesIO(raw))).convert("RGB")
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
        raise HTTPException(415, "Not a supported image")
    image.thumbnail((800, 800))
    out = BytesIO()
    image.save(out, "JPEG", quality=80)
    if tag.photo:
        tag.photo.data, tag.photo.updated_at = out.getvalue(), now()
    else:
        tag.photo = Photo(data=out.getvalue())
    db.commit()
    return full_tag(tag)


@app.get("/api/photos/{public_id}")
def get_photo(public_id: str, db: Session = Depends(get_db)):
    tag = db.scalar(select(Tag).where(Tag.public_id == public_id))
    if not tag or not tag.photo or tag.status not in ("Active", "Lost"):
        raise HTTPException(404, "Photo not found")
    return Response(tag.photo.data, media_type="image/jpeg",
                    headers={"Cache-Control": "public, max-age=300"})


@app.get("/api/lost")
def lost_feed(db: Session = Depends(get_db)):
    """Public feed: no tag ID, phone or scan locations."""
    tags = db.scalars(select(Tag).where(Tag.status == "Lost").order_by(Tag.lost_since.desc()).limit(50))
    return [{"id": t.public_id, "pet_name": t.pet_name, "pet_type": t.pet_type, "notes": t.notes,
             "photo_url": photo_url(t), "lost_since": t.lost_since} for t in tags]


@app.get("/api/tags/{tag_id}/qr")
def qr_code(tag_id: str, db: Session = Depends(get_db)):
    tag = find_tag(db, tag_id)
    base = os.getenv("PUBLIC_BASE_URL", "http://localhost:5173").rstrip("/")
    buf = BytesIO()
    qrcode.make(f"{base}/t/{tag.id}", error_correction=qrcode.constants.ERROR_CORRECT_H,
                border=4).save(buf, format="PNG")
    return Response(buf.getvalue(), media_type="image/png")
