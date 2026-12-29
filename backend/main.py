from io import BytesIO
from typing import List, Optional
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
import qrcode

app = FastAPI(title="ScanPetID Brussels API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

class ScanAlert(BaseModel):
    timestamp: str
    lat: float
    lng: float

class PetTag(BaseModel):
    tag_id: str
    pet_name: str
    pet_type: str = "dog"
    owner_phone: str = Field(..., pattern=r"^\+32\s?\d{8,9}$")
    status: str = "active"
    notes: Optional[str] = None
    clinic_id: Optional[str] = None
    alerts: List[ScanAlert] = []

db: dict[str, PetTag] = {}

@app.get("/api/tags", response_model=List[PetTag])
def list_tags():
    return list(db.values())

@app.post("/api/clinic/register", response_model=PetTag)
def register_tag(pet: PetTag):
    db[pet.tag_id] = pet
    return pet

@app.post("/api/tags/{tag_id}/alert", response_model=PetTag)
def add_scan_alert(tag_id: str, alert: ScanAlert):
    if tag_id not in db:
        raise HTTPException(status_code=404, detail="Tag not found")
    db[tag_id].alerts.insert(0, alert)
    return db[tag_id]

@app.get("/api/tags/{tag_id}/qr")
def generate_tag_qr(tag_id: str):
    qr = qrcode.QRCode(
        version=1,
        error_correction=qrcode.constants.ERROR_CORRECT_H,
        box_size=10,
        border=2,
    )
    qr.add_data(f"https://scanpetid.be{tag_id}")
    qr.make(fit=True)
    img = qr.make_image(fill_color="black", back_color="white")
    buf = BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)
    return StreamingResponse(buf, media_type="image/png")
