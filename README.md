# ScanPetID (Brussels)

Full-stack web app for registering pets with QR tags and helping owners find lost animals in Brussels.

In Belgium all dogs and cats must have a microchip (DogID/CatID), but only a vet or police officer can read it. ScanPetID adds a QR tag to the collar so any passerby can scan it with their phone camera and share their GPS location with the owner without installing an app.

## Tech Stack
- Backend: Python 3.11, FastAPI, Pydantic v2 (validation for Belgian +32 phone numbers), qrcode, Pillow
- Frontend: React, TypeScript, Tailwind CSS (FR / NL / EN)
- Browser APIs: MediaDevices (camera QR scanner), HTML5 Canvas (image compression), Geolocation API

## How It Works
- Vet Clinic Portal: receptionists register a new tag and send an SMS confirmation link in 10 seconds.
- Owner Dashboard: two-step GDPR consent, pet profile editing, photo upload and a Lost Mode toggle.
- Public Scanner + Lost Feed: passersby can scan a tag to send live GPS coordinates to the owner or check active lost pet alerts in Brussels.

## Run Locally

Backend:
cd backend
pip install -r requirements.txt
uvicorn main:app --reload

Frontend:
Run frontend/App.tsx inside a standard React/Vite project (uses a localStorage fallback so the UI also works without a running backend).
