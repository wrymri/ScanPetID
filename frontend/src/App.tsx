import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Building2,
  Camera,
  CheckCircle2,
  ChevronRight,
  Heart,
  Image as ImageIcon,
  Lock,
  MapPin,
  MessageCircle,
  Phone,
  QrCode,
  RotateCcw,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';

type TagStatus = 'Available' | 'Pending GDPR' | 'Active' | 'Lost';
type PetType = 'Dog' | 'Cat';
type Language = 'FR' | 'NL' | 'EN';
type RoleTab = 'clinic' | 'owner' | 'scan' | 'admin';

interface ScanAlert {
  id: string;
  lat: number;
  lng: number;
  timestamp: string;
  fallback: boolean;
}

interface PetProfile {
  id: string;
  status: TagStatus;
  lostMode: boolean;
  petName: string;
  petType: PetType;
  avatar: string;
  phone: string;
  notes: string;
  clinicId: string | null;
  photoDataUrl?: string | null;
  scanAlerts: ScanAlert[];
}

interface ClinicStats {
  tagsSold: number;
  grossRevenue: number;
  clinicPayouts: number;
  netProfit: number;
}

interface ClinicInfo {
  id: string;
  name: string;
  commune: string;
}

const STORAGE_KEY = 'scanpetid_brussels_ts_v1';
const UNIT_PRICE_EUR = 6.99;
const CLINIC_COMMISSION_EUR = 2.5;
const BRUSSELS_GRAND_PLACE = { lat: 50.8467, lng: 4.3525 };
const BE_PHONE_REGEX = /^\+32[\s\d]{8,14}$/;

const CLINICS: ClinicInfo[] = [
  { id: 'ixelles', name: 'Clinique Vétérinaire Ixelles', commune: 'Ixelles' },
  { id: 'etterbeek', name: 'Cabinet Vétérinaire Etterbeek', commune: 'Etterbeek' },
  { id: 'sablon', name: 'VetCare Sablon', commune: 'Bruxelles-Ville' },
];

const TRANSLATIONS: Record<Language, Record<string, Record<string, string>>> = {
  FR: {
    common: {
      available: 'Disponible',
      sold: 'Vendu',
      active: 'Actif',
      pending: 'Attente RGPD',
      lost: 'PERDU',
      dog: 'Chien',
      cat: 'Chat',
      close: 'Fermer',
      reset: 'Réinitialiser',
      resetDone: 'Données réinitialisées',
    },
    roles: {
      clinic: 'Clinique',
      owner: 'Propriétaire',
      scan: 'Utilisateur',
      admin: 'Admin',
    },
    clinic: {
      title: 'Espace Clinique',
      subtitle: 'Enregistrement rapide au comptoir',
      pinTitle: 'Verrouillage Clinique',
      pinHint: 'PIN démo : 1234 • Clinique Vétérinaire Ixelles',
      quickUnlock: 'Déverrouillage rapide (1234)',
      selectTag: 'Numéro de médaillon',
      petName: "Nom de l'animal",
      petType: 'Type',
      phone: 'Téléphone propriétaire',
      submit: 'Activer le médaillon & envoyer SMS',
      commissionBadge: 'Le client paie 6,99 € • Votre clinique gagne +2,50 €',
      smsTitle: 'SMS envoyé',
      smsBody: 'Votre médaillon ScanPetID est prêt. Activez-le en 10 secondes.',
      openOwner: 'Ouvrir le lien propriétaire →',
    },
    owner: {
      title: 'Mon Animal',
      subtitle: 'Passeport numérique ScanPetID',
      gdprTitle: 'Validation RGPD requise',
      gdprDesc:
        'J’accepte que mon numéro de téléphone soit affiché uniquement lorsque mon médaillon QR est scanné.',
      confirmBtn: 'Confirmer et activer le médaillon',
      verified: 'Identité Vérifiée',
      tapQr: 'Appuyer pour agrandir le QR',
      lostMode: 'Mode Animal Perdu',
      lostModeDesc: 'Passe la carte en rouge et publie une alerte à Bruxelles',
      editPhone: 'Téléphone',
      editName: "Nom de l'animal",
      editNotes: 'Notes médicales / allergies',
      changePhoto: 'Photo',
      takePhoto: 'Caméra',
      uploadPhoto: 'Galerie',
      previewPublic: 'Aperçu de la page QR publique →',
      homeScreenTitle: "Ajouter à l'écran d'accueil",
      homeScreenDesc: 'Accédez à la carte de votre animal hors ligne depuis votre iPhone.',
      liveAlert: 'Alerte de scan en direct !',
      openMaps: 'Ouvrir dans Google Maps',
      dismiss: 'Marquer comme vu',
    },
    scan: {
      title: 'Scanner un QR',
      openCamera: 'Ouvrir la caméra',
      closeCamera: 'Fermer la caméra',
      cameraHint: 'Pointez la caméra vers un médaillon ScanPetID',
      notActivated: 'Médaillon non activé',
      notActivatedDesc: "Ce médaillon n'a pas encore été enregistré par une clinique partenaire.",
      activateNow: 'Enregistrer en clinique',
      shareGps: 'Partager ma position GPS',
      gpsSentBanner: "Position envoyée directement dans l'app du propriétaire !",
      callWhatsapp: 'Appeler / WhatsApp',
      lostBanner: 'ANIMAL PERDU — Contactez le propriétaire immédiatement',
      lostFeedTitle: 'Animaux perdus à Bruxelles',
      lostFeedSubtitle: 'alerte(s) active(s)',
      foundBtn: "J'ai trouvé cet animal",
      callOwner: 'Appeler',
      noLost: 'Aucun animal perdu',
      noLostDesc: 'Tous les animaux sont bien à la maison.',
    },
    admin: {
      title: 'Tableau Admin',
      subtitle: 'Suivi des ventes & commissions Bruxelles',
      tagsSold: 'Médaillons vendus',
      grossRevenue: 'Chiffre d’affaires',
      clinicPayouts: 'Commissions cliniques',
      netProfit: 'Bénéfice net',
      clinicsTitle: 'Cliniques partenaires',
      inventoryTitle: 'Inventaire SP-001 à SP-020',
    },
  },
  NL: {
    common: {
      available: 'Beschikbaar',
      sold: 'Verkocht',
      active: 'Actief',
      pending: 'GDPR in wacht',
      lost: 'VERMIST',
      dog: 'Hond',
      cat: 'Kat',
      close: 'Sluiten',
      reset: 'Resetten',
      resetDone: 'Gegevens gereset',
    },
    roles: {
      clinic: 'Kliniek',
      owner: 'Eigenaar',
      scan: 'Gebruiker',
      admin: 'Admin',
    },
    clinic: {
      title: 'Kliniek Portaal',
      subtitle: 'Snelle registratie aan de balie',
      pinTitle: 'Kliniek Vergrendeling',
      pinHint: 'Demo PIN: 1234 • Clinique Vétérinaire Ixelles',
      quickUnlock: 'Snel ontgrendelen (1234)',
      selectTag: 'Penning ID',
      petName: 'Naam huisdier',
      petType: 'Type',
      phone: 'Telefoon eigenaar',
      submit: 'Penning activeren & SMS sturen',
      commissionBadge: 'Klant betaalt € 6,99 • Uw kliniek verdient +€ 2,50',
      smsTitle: 'SMS verzonden',
      smsBody: 'Uw ScanPetID-penning staat klaar. Activeer in 10 seconden.',
      openOwner: 'Open eigenaarslink →',
    },
    owner: {
      title: 'Mijn Huisdier',
      subtitle: 'Digitaal ScanPetID-paspoort',
      gdprTitle: 'GDPR-toestemming vereist',
      gdprDesc:
        'Ik ga ermee akkoord dat mijn telefoonnummer wordt getoond wanneer de QR-penning wordt gescand.',
      confirmBtn: 'Bevestigen & activeren',
      verified: 'Geverifieerd',
      tapQr: 'Tik om QR te vergroten',
      lostMode: 'Vermist-modus',
      lostModeDesc: 'Maakt de kaart rood en plaatst een melding in Brussel',
      editPhone: 'Telefoonnummer',
      editName: 'Naam huisdier',
      editNotes: 'Medische notities / allergieën',
      changePhoto: 'Foto',
      takePhoto: 'Camera',
      uploadPhoto: 'Galerij',
      previewPublic: 'Publieke QR-pagina bekijken →',
      homeScreenTitle: 'Zet op beginscherm',
      homeScreenDesc: 'Altijd direct toegang op je iPhone.',
      liveAlert: 'Live scanmelding!',
      openMaps: 'Openen in Google Maps',
      dismiss: 'Gelezen',
    },
    scan: {
      title: 'QR Scannen',
      openCamera: 'Open camera',
      closeCamera: 'Sluit camera',
      cameraHint: 'Richt de camera op een ScanPetID QR-penning',
      notActivated: 'Penning niet geactiveerd',
      notActivatedDesc: 'Deze penning is nog niet geregistreerd door een partnerkliniek.',
      activateNow: 'Registreren in kliniek',
      shareGps: 'Deel mijn GPS-locatie',
      gpsSentBanner: 'Locatie direct naar de app van de eigenaar gestuurd!',
      callWhatsapp: 'Bel / WhatsApp',
      lostBanner: 'VERMIST — Neem direct contact op',
      lostFeedTitle: 'Vermiste dieren in Brussel',
      lostFeedSubtitle: 'actieve melding(en)',
      foundBtn: 'Gevonden',
      callOwner: 'Bellen',
      noLost: 'Geen vermiste dieren',
      noLostDesc: 'Alle huisdieren zijn veilig thuis.',
    },
    admin: {
      title: 'Admin Dashboard',
      subtitle: 'Verkoop & commissies Brussel',
      tagsSold: 'Verkochte penningen',
      grossRevenue: 'Bruto omzet',
      clinicPayouts: 'Kliniek commissies',
      netProfit: 'Netto winst',
      clinicsTitle: 'Partnerklinieken',
      inventoryTitle: 'Voorraad SP-001 t/m SP-020',
    },
  },
  EN: {
    common: {
      available: 'Available',
      sold: 'Sold',
      active: 'Active',
      pending: 'Pending GDPR',
      lost: 'LOST',
      dog: 'Dog',
      cat: 'Cat',
      close: 'Close',
      reset: 'Reset Data',
      resetDone: 'Data reset to defaults',
    },
    roles: {
      clinic: 'Clinic',
      owner: 'Owner',
      scan: 'User',
      admin: 'Admin',
    },
    clinic: {
      title: 'Clinic POS',
      subtitle: 'Fast desk registration',
      pinTitle: 'Clinic Lock',
      pinHint: 'Demo PIN: 1234 • Clinique Vétérinaire Ixelles',
      quickUnlock: 'Quick Unlock (1234)',
      selectTag: 'Select Tag ID',
      petName: 'Pet Name',
      petType: 'Pet Type',
      phone: 'Owner Phone',
      submit: 'Activate Tag & Send SMS',
      commissionBadge: 'Client pays €6.99 • Clinic earns +€2.50',
      smsTitle: 'SMS sent',
      smsBody: 'Your ScanPetID tag is ready. Activate it in 10 seconds.',
      openOwner: 'Open Owner Link →',
    },
    owner: {
      title: 'My Pet',
      subtitle: 'ScanPetID Digital Passport',
      gdprTitle: 'GDPR Consent Required',
      gdprDesc: 'I consent to display my contact info when the QR tag is scanned.',
      confirmBtn: 'Confirm & Activate Tag',
      verified: 'Verified ID',
      tapQr: 'Tap to enlarge QR',
      lostMode: 'Lost Pet Mode',
      lostModeDesc: 'Turns card red and alerts Brussels users',
      editPhone: 'Phone Number',
      editName: 'Pet Name',
      editNotes: 'Medical / Allergy Notes',
      changePhoto: 'Photo',
      takePhoto: 'Camera',
      uploadPhoto: 'Gallery',
      previewPublic: 'Preview Public QR Page →',
      homeScreenTitle: 'Add to iPhone Home Screen',
      homeScreenDesc: 'Keep your pet’s digital card one tap away.',
      liveAlert: 'Live Scan Alert!',
      openMaps: 'Open in Google Maps',
      dismiss: 'Dismiss',
    },
    scan: {
      title: 'Scan QR',
      openCamera: 'Open Camera',
      closeCamera: 'Close Camera',
      cameraHint: 'Point camera at a ScanPetID QR tag',
      notActivated: 'Tag not activated yet',
      notActivatedDesc: 'This tag has not been registered by a partner clinic yet.',
      activateNow: 'Activate at Clinic',
      shareGps: 'Share GPS Location',
      gpsSentBanner: "Location sent directly to the owner's app!",
      callWhatsapp: 'Call / WhatsApp',
      lostBanner: 'LOST PET — Contact the owner immediately',
      lostFeedTitle: 'Lost Pets in Brussels',
      lostFeedSubtitle: 'active alert(s)',
      foundBtn: 'I Found This Pet',
      callOwner: 'Call Owner',
      noLost: 'No lost pets right now',
      noLostDesc: 'All Brussels pets are safe at home.',
    },
    admin: {
      title: 'Admin Stats',
      subtitle: 'Brussels sales & commission tracker',
      tagsSold: 'Tags Sold',
      grossRevenue: 'Gross Revenue',
      clinicPayouts: 'Clinic Payouts',
      netProfit: 'Net Profit',
      clinicsTitle: 'Partner Clinics',
      inventoryTitle: 'Tag Inventory (SP-001 to SP-020)',
    },
  },
};

function createSeedTags(): PetProfile[] {
  return Array.from({ length: 20 }, (_, idx) => {
    const id = `SP-${String(idx + 1).padStart(3, '0')}`;
    if (idx === 0) {
      return {
        id,
        status: 'Active',
        lostMode: false,
        petName: 'Milo',
        petType: 'Dog',
        avatar: '🐶',
        phone: '+32 470 12 34 56',
        notes: 'Friendly Golden Retriever. Needs daily heart pills.',
        clinicId: 'ixelles',
        scanAlerts: [],
      };
    }
    if (idx === 1) {
      return {
        id,
        status: 'Lost',
        lostMode: true,
        petName: 'Luna',
        petType: 'Cat',
        avatar: '🐱',
        phone: '+32 475 88 21 09',
        notes: 'Last seen near Parc du Cinquantenaire (2h ago). Shy, grey tabby.',
        clinicId: 'etterbeek',
        scanAlerts: [],
      };
    }
    if (idx === 2) {
      return {
        id,
        status: 'Lost',
        lostMode: true,
        petName: 'Max',
        petType: 'Dog',
        avatar: '🐕',
        phone: '+32 486 44 19 30',
        notes: 'Last seen in Ixelles (Flagey, 45m ago). Wearing blue collar.',
        clinicId: 'ixelles',
        scanAlerts: [],
      };
    }
    return {
      id,
      status: 'Available',
      lostMode: false,
      petName: '',
      petType: 'Dog',
      avatar: '🐾',
      phone: '',
      notes: '',
      clinicId: null,
      scanAlerts: [],
    };
  });
}

function loadTags(): PetProfile[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PetProfile[];
      if (Array.isArray(parsed) && parsed.length === 20) return parsed;
    }
  } catch {}
  return createSeedTags();
}

function getQrUrl(tagId: string): string {
  return `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
    `https://scanpetid.be/t/${tagId}`
  )}`;
}

function compressImageFile(file: File, maxSize = 400, quality = 0.8): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('File read error'));
    reader.onload = (event) => {
      const img = new window.Image();
      img.onerror = () => reject(new Error('Image decode error'));
      img.onload = () => {
        let { width, height } = img;
        if (width > height && width > maxSize) {
          height = Math.round((height * maxSize) / width);
          width = maxSize;
        } else if (height >= width && height > maxSize) {
          width = Math.round((width * maxSize) / height);
          height = maxSize;
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas unavailable'));
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(event.target?.result ?? '');
    };
    reader.readAsDataURL(file);
  });
}

function requestCoordinates(
  timeoutMs = 4500
): Promise<{ lat: number; lng: number; fallback: boolean }> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve({ ...BRUSSELS_GRAND_PLACE, fallback: true });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: Number(pos.coords.latitude.toFixed(4)),
          lng: Number(pos.coords.longitude.toFixed(4)),
          fallback: false,
        }),
      () => resolve({ ...BRUSSELS_GRAND_PLACE, fallback: true }),
      { timeout: timeoutMs }
    );
  });
}

function PetAvatar({
  pet,
  className = 'w-full h-full object-cover',
}: {
  pet: PetProfile;
  className?: string;
}) {
  if (pet.photoDataUrl) {
    return <img src={pet.photoDataUrl} alt={pet.petName || pet.id} className={className} />;
  }
  return <>{pet.avatar || '🐾'}</>;
}

function DigitalPetCard({
  pet,
  nowText,
  labels,
  onOpenQr,
}: {
  pet: PetProfile;
  nowText: string;
  labels: { dog: string; cat: string; lost: string; verified: string; tapQr: string };
  onOpenQr: () => void;
}) {
  const isLost = pet.lostMode;

  return (
    <div
      className={`rounded-[24px] p-5 shadow-lg transition-all duration-300 relative overflow-hidden ${
        isLost
          ? 'bg-[#FF3B30] text-white'
          : 'bg-gradient-to-br from-[#DDFCEB] via-[#E1F1FE] to-[#EFE8FF] text-slate-900'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3.5">
          <div className="w-16 h-16 rounded-[18px] bg-white/90 flex items-center justify-center text-3xl shadow-sm shrink-0 overflow-hidden">
            <PetAvatar pet={pet} />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h2 className="text-2xl font-bold tracking-tight">{pet.petName}</h2>
              <CheckCircle2 className={`w-4 h-4 ${isLost ? 'text-white' : 'text-sky-600'}`} />
            </div>
            <div className={`text-xs font-semibold mt-0.5 ${isLost ? 'text-white/90' : 'text-slate-600'}`}>
              {pet.petType === 'Dog' ? labels.dog : labels.cat} • {pet.id}
            </div>
            <div className={`text-xs font-semibold mt-2 ${isLost ? 'text-white' : 'text-slate-800'}`}>
              {pet.phone}
            </div>
          </div>
        </div>

        <span
          className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
            isLost ? 'bg-white text-[#FF3B30] animate-pulse' : 'bg-white/80 text-emerald-700'
          }`}
        >
          {isLost ? labels.lost : labels.verified}
        </span>
      </div>

      <button
        type="button"
        onClick={onOpenQr}
        className={`mt-4 w-full rounded-[18px] p-2.5 flex items-center gap-3 text-left transition active:scale-[0.98] ${
          isLost
            ? 'bg-white/20 hover:bg-white/25 text-white'
            : 'bg-white/80 hover:bg-white text-slate-900 shadow-sm'
        }`}
      >
        <div className="bg-white p-1.5 rounded-xl shrink-0 shadow-sm">
          <img src={getQrUrl(pet.id)} alt={`QR ${pet.id}`} className="w-12 h-12 rounded-md" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold">scanpetid.be/t/{pet.id}</div>
          <div className={`text-[11px] mt-0.5 ${isLost ? 'text-white/90' : 'text-slate-500'}`}>
            {labels.tapQr}
          </div>
        </div>
        <QrCode className="w-4 h-4 opacity-70 shrink-0 mr-1" />
      </button>

      <div
        className={`mt-4 pt-3 border-t flex items-center justify-between text-[10px] font-medium ${
          isLost ? 'border-white/25 text-white/90' : 'border-slate-900/10 text-slate-500'
        }`}
      >
        <span className="flex items-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5" />
          ScanPetID Brussels
        </span>
        <span className="font-mono">{nowText}</span>
      </div>
    </div>
  );
}

function ClinicPosView({
  tags,
  defaultTagId,
  labels,
  commonLabels,
  smsBanner,
  onClearSms,
  onOpenOwner,
  onRegister,
}: {
  tags: PetProfile[];
  defaultTagId: string;
  labels: Record<string, string>;
  commonLabels: Record<string, string>;
  smsBanner: { tagId: string; petName: string; phone: string } | null;
  onClearSms: () => void;
  onOpenOwner: () => void;
  onRegister: (input: { tagId: string; petName: string; petType: PetType; phone: string }) => void;
}) {
  const [unlocked, setUnlocked] = useState(false);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState(false);
  const [tagId, setTagId] = useState(defaultTagId);
  const [petName, setPetName] = useState('');
  const [petType, setPetType] = useState<PetType>('Dog');
  const [phone, setPhone] = useState('+32 ');
  const [phoneError, setPhoneError] = useState('');

  const handleDigit = (digit: string) => {
    if (pin.length >= 4) return;
    const next = pin + digit;
    setPin(next);
    setPinError(false);
    if (next.length === 4) {
      if (next === '1234') {
        setTimeout(() => setUnlocked(true), 120);
      } else {
        setPinError(true);
        setTimeout(() => setPin(''), 400);
      }
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">{labels.title}</h1>
        <p className="text-sm text-slate-500 mt-0.5">{labels.subtitle}</p>
      </div>

      {!unlocked ? (
        <div className="bg-white rounded-[24px] p-6 shadow-[0_2px_12px_rgba(0,0,0,0.04)] text-center space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-900 flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-bold text-slate-900">{labels.pinTitle}</h2>
            <p className="text-xs text-slate-500 mt-1">{labels.pinHint}</p>
          </div>
          <div className="flex items-center justify-center gap-3">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className={`w-3.5 h-3.5 rounded-full transition ${
                  pinError ? 'bg-[#FF3B30]' : idx < pin.length ? 'bg-slate-900 scale-110' : 'bg-slate-200'
                }`}
              />
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2.5 max-w-[240px] mx-auto">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => handleDigit(d)}
                className="h-12 rounded-2xl bg-slate-100 hover:bg-slate-200 font-bold text-slate-900 text-lg active:scale-95 transition"
              >
                {d}
              </button>
            ))}
            <div />
            <button
              type="button"
              onClick={() => handleDigit('0')}
              className="h-12 rounded-2xl bg-slate-100 hover:bg-slate-200 font-bold text-slate-900 text-lg active:scale-95 transition"
            >
              0
            </button>
            <button
              type="button"
              onClick={() => setPin((p) => p.slice(0, -1))}
              className="h-12 rounded-2xl bg-slate-100 hover:bg-slate-200 font-semibold text-slate-500 text-xs active:scale-95 transition"
            >
              DEL
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              setPin('1234');
              setUnlocked(true);
            }}
            className="px-4 py-2 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold hover:bg-emerald-100 transition"
          >
            {labels.quickUnlock}
          </button>
        </div>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const normalizedPhone = phone.trim();
            if (!BE_PHONE_REGEX.test(normalizedPhone)) {
              setPhoneError('Format: +32 470 12 34 56');
              return;
            }
            setPhoneError('');
            onRegister({
              tagId,
              petName: petName.trim() || 'Milo',
              petType,
              phone: normalizedPhone,
            });
            setPetName('');
            setPhone('+32 ');
          }}
        >
          <div className="bg-white rounded-[22px] shadow-[0_2px_12px_rgba(0,0,0,0.04)] divide-y divide-slate-100 overflow-hidden">
            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <label className="text-sm font-medium text-slate-700">{labels.selectTag}</label>
              <select
                value={tagId}
                onChange={(e) => setTagId(e.target.value)}
                className="text-sm font-bold text-slate-900 bg-slate-100 px-3 py-1.5 rounded-xl outline-none"
              >
                {tags.map((tag) => (
                  <option key={tag.id} value={tag.id}>
                    {tag.id} • {tag.status === 'Available' ? `🟢 ${commonLabels.available}` : `⚪ ${commonLabels.sold}`}
                  </option>
                ))}
              </select>
            </div>
            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <label className="text-sm font-medium text-slate-700 shrink-0">{labels.petName}</label>
              <input
                type="text"
                value={petName}
                onChange={(e) => setPetName(e.target.value)}
                placeholder="Milo"
                className="text-sm font-semibold text-right text-slate-900 outline-none w-full placeholder:text-slate-300"
              />
            </div>
            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-slate-700">{labels.petType}</span>
              <div className="flex bg-slate-100 p-0.5 rounded-xl">
                {(['Dog', 'Cat'] as const).map((type) => (
                  <button
                    type="button"
                    key={type}
                    onClick={() => setPetType(type)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                      petType === type ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                    }`}
                  >
                    {type === 'Dog' ? `🐶 ${commonLabels.dog}` : `🐱 ${commonLabels.cat}`}
                  </button>
                ))}
              </div>
            </div>
            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <label className="text-sm font-medium text-slate-700 shrink-0">{labels.phone}</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  if (phoneError) setPhoneError('');
                }}
                placeholder="+32 470 12 34 56"
                className="text-sm font-semibold text-right text-slate-900 outline-none w-full placeholder:text-slate-300"
              />
            </div>
            {phoneError && (
              <div className="px-4 py-2 text-xs font-medium text-[#FF3B30] bg-rose-50 text-right">
                {phoneError}
              </div>
            )}
          </div>

          <button
            type="submit"
            className="w-full py-3.5 rounded-2xl bg-slate-900 text-white font-bold text-sm shadow-sm active:scale-[0.98] transition"
          >
            {labels.submit}
          </button>

          <div className="bg-emerald-50 border border-emerald-200/80 rounded-2xl px-3.5 py-2.5 text-center text-xs font-semibold text-emerald-800">
            {labels.commissionBadge}
          </div>
        </form>
      )}

      {smsBanner && (
        <div className="bg-slate-900 text-white rounded-[22px] p-4 shadow-xl space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-400">
              <MessageCircle className="w-4 h-4" />
              {labels.smsTitle} ({smsBanner.phone})
            </div>
            <button onClick={onClearSms} className="text-slate-400 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            "{labels.smsBody}" — <strong>{smsBanner.petName}</strong> ({smsBanner.tagId})
          </p>
          <button
            onClick={onOpenOwner}
            className="w-full py-2.5 rounded-xl bg-white text-slate-900 text-xs font-bold active:scale-[0.98] transition"
          >
            {labels.openOwner}
          </button>
        </div>
      )}
    </div>
  );
}

function QrScannerView({
  tags,
  scanTagId,
  labels,
  commonLabels,
  ownerMapsLabel,
  gpsResult,
  gpsLoading,
  onSelectTag,
  onShareGps,
  onActivateAtClinic,
}: {
  tags: PetProfile[];
  scanTagId: string;
  labels: Record<string, string>;
  commonLabels: Record<string, string>;
  ownerMapsLabel: string;
  gpsResult: ScanAlert | null;
  gpsLoading: boolean;
  onSelectTag: (id: string) => void;
  onShareGps: () => void;
  onActivateAtClinic: (id: string) => void;
}) {
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const currentTag = tags.find((tag) => tag.id === scanTagId) ?? tags[0];

  useEffect(() => {
    if (!cameraOpen) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      if (videoRef.current) videoRef.current.srcObject = null;
      setCameraError('');
      return;
    }

    let cancelled = false;
    let rafId: number | null = null;

    async function start() {
      setCameraError('');
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera API unavailable. Use the quick-scan selector below.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        if ('BarcodeDetector' in window) {
          const BarcodeDetectorCtor = (
            window as unknown as {
              BarcodeDetector: new (opts: { formats: string[] }) => {
                detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
              };
            }
          ).BarcodeDetector;
          const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
          const loop = async () => {
            if (cancelled || !videoRef.current) return;
            try {
              const codes = await detector.detect(videoRef.current);
              const match = codes[0]?.rawValue?.match(/SP-\d{3}/i);
              if (match) {
                onSelectTag(match[0].toUpperCase());
                setCameraOpen(false);
                return;
              }
            } catch {}
            rafId = requestAnimationFrame(loop);
          };
          rafId = requestAnimationFrame(loop);
        }
      } catch {
        if (!cancelled) {
          setCameraError('Camera permission denied. Use the quick-scan selector below.');
        }
      }
    }

    start();

    return () => {
      cancelled = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, [cameraOpen, onSelectTag]);

  return (
    <div className="space-y-4">
      <div className="bg-slate-900 rounded-[24px] p-4 text-white shadow-lg space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
            <Camera className="w-3.5 h-3.5 text-emerald-400" />
            {labels.title}
          </div>
          <button
            onClick={() => setCameraOpen((prev) => !prev)}
            className="text-[11px] font-semibold bg-white/15 hover:bg-white/25 px-3 py-1 rounded-full transition"
          >
            {cameraOpen ? labels.closeCamera : labels.openCamera}
          </button>
        </div>

        {cameraOpen && (
          <div className="relative h-52 rounded-[18px] bg-slate-800 overflow-hidden flex flex-col items-center justify-center border border-white/10">
            <video ref={videoRef} playsInline muted autoPlay className="absolute inset-0 w-full h-full object-cover" />
            <div className="relative z-10 w-32 h-32 flex items-center justify-center">
              <span className="absolute top-0 left-0 w-5 h-5 border-t-4 border-l-4 border-emerald-400 rounded-tl-lg" />
              <span className="absolute top-0 right-0 w-5 h-5 border-t-4 border-r-4 border-emerald-400 rounded-tr-lg" />
              <span className="absolute bottom-0 left-0 w-5 h-5 border-b-4 border-l-4 border-emerald-400 rounded-bl-lg" />
              <span className="absolute bottom-0 right-0 w-5 h-5 border-b-4 border-r-4 border-emerald-400 rounded-br-lg" />
              <div className="w-full h-0.5 bg-emerald-400/90 animate-pulse" />
            </div>
            <p className="relative z-10 text-[11px] text-white/90 bg-slate-900/60 px-2.5 py-1 rounded-full mt-3 font-medium">
              {cameraError || labels.cameraHint}
            </p>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="text-xs font-medium text-slate-300">Quick-Scan Tag:</span>
          <select
            value={scanTagId}
            onChange={(e) => {
              onSelectTag(e.target.value);
              setCameraOpen(false);
            }}
            className="bg-white/15 text-white text-xs font-bold px-3 py-1.5 rounded-xl outline-none"
          >
            {tags.map((tag) => (
              <option key={tag.id} value={tag.id} className="text-slate-900">
                {tag.id} ({tag.status === 'Available' ? commonLabels.available : tag.petName || tag.status})
              </option>
            ))}
          </select>
        </div>
      </div>

      {currentTag.status === 'Available' ? (
        <div className="bg-white rounded-[24px] p-8 text-center shadow-[0_2px_12px_rgba(0,0,0,0.04)] space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <QrCode className="w-7 h-7" />
          </div>
          <h2 className="font-bold text-slate-900">{labels.notActivated}</h2>
          <p className="text-xs text-slate-500 max-w-[240px] mx-auto">{labels.notActivatedDesc}</p>
          <button
            onClick={() => onActivateAtClinic(currentTag.id)}
            className="mt-2 px-5 py-2.5 rounded-full bg-slate-900 text-white text-xs font-bold active:scale-[0.98] transition"
          >
            {labels.activateNow}
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {(currentTag.lostMode || currentTag.status === 'Lost') && (
            <div className="bg-[#FF3B30] text-white rounded-2xl px-4 py-3 text-xs font-bold flex items-center gap-2 shadow-sm animate-pulse">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {labels.lostBanner}
            </div>
          )}

          <div className="bg-white rounded-[24px] p-5 shadow-[0_2px_12px_rgba(0,0,0,0.04)] space-y-4">
            <div className="flex items-center gap-4">
              <div className="w-20 h-20 rounded-[22px] bg-gradient-to-br from-[#DDFCEB] via-[#E1F1FE] to-[#EFE8FF] flex items-center justify-center text-4xl shrink-0 overflow-hidden">
                <PetAvatar pet={currentTag} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-2xl font-bold text-slate-900">{currentTag.petName}</h2>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">
                    {currentTag.id}
                  </span>
                </div>
                <p className="text-xs font-medium text-slate-500 mt-0.5">
                  {currentTag.petType === 'Dog' ? commonLabels.dog : commonLabels.cat}
                </p>
              </div>
            </div>

            {currentTag.notes && (
              <div className="p-3.5 rounded-2xl bg-slate-50 text-xs text-slate-700 leading-relaxed">
                {currentTag.notes}
              </div>
            )}
          </div>

          <button
            onClick={onShareGps}
            disabled={gpsLoading}
            className="w-full py-4 rounded-2xl bg-slate-900 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition"
          >
            <MapPin className="w-4 h-4" />
            {gpsLoading ? 'GPS...' : labels.shareGps}
          </button>

          {gpsResult && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-[20px] p-4 space-y-2">
              <p className="text-xs font-semibold text-emerald-800 leading-relaxed">{labels.gpsSentBanner}</p>
              <div className="text-[11px] font-mono text-emerald-700">
                {gpsResult.lat}, {gpsResult.lng} ({gpsResult.timestamp})
              </div>
              <a
                href={`https://www.google.com/maps?q=${gpsResult.lat},${gpsResult.lng}`}
                target="_blank"
                rel="noreferrer"
                className="inline-block text-xs font-bold text-emerald-900 underline"
              >
                {ownerMapsLabel} →
              </a>
            </div>
          )}

          <a
            href={`tel:${(currentTag.phone || '').replace(/\s/g, '')}`}
            className="w-full py-3.5 rounded-2xl bg-white text-slate-900 font-bold text-sm flex items-center justify-center gap-2 shadow-[0_2px_12px_rgba(0,0,0,0.04)] active:scale-[0.98] transition"
          >
            <Phone className="w-4 h-4 text-emerald-600" />
            {labels.callWhatsapp} ({currentTag.phone})
          </a>
        </div>
      )}
    </div>
  );
}

function LostPetsFeed({
  pets,
  labels,
  commonLabels,
  onSelectFound,
}: {
  pets: PetProfile[];
  labels: Record<string, string>;
  commonLabels: Record<string, string>;
  onSelectFound: (tagId: string) => void;
}) {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">{labels.lostFeedTitle}</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          {pets.length} {labels.lostFeedSubtitle}
        </p>
      </div>

      {pets.length === 0 ? (
        <div className="bg-white rounded-[24px] p-8 text-center shadow-[0_2px_12px_rgba(0,0,0,0.04)] space-y-2">
          <div className="text-3xl">🎉</div>
          <h2 className="font-bold text-slate-900">{labels.noLost}</h2>
          <p className="text-xs text-slate-500">{labels.noLostDesc}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {pets.map((pet) => (
            <div
              key={pet.id}
              className="bg-white rounded-[22px] p-4 shadow-[0_2px_12px_rgba(0,0,0,0.04)] border border-rose-200/80 space-y-3"
            >
              <div className="flex items-start gap-3.5">
                <div className="w-16 h-16 rounded-[18px] bg-rose-50 flex items-center justify-center text-3xl shrink-0 overflow-hidden">
                  <PetAvatar pet={pet} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-bold text-lg text-slate-900 truncate">{pet.petName}</h3>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FF3B30] text-white shrink-0 animate-pulse">
                      {commonLabels.lost}
                    </span>
                  </div>
                  <div className="text-xs font-medium text-slate-500 mt-0.5">
                    {pet.petType === 'Dog' ? commonLabels.dog : commonLabels.cat} • {pet.id}
                  </div>
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                    {pet.notes || 'Last seen in Brussels. Please contact owner if spotted.'}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  onClick={() => onSelectFound(pet.id)}
                  className="py-2.5 rounded-xl bg-[#FF3B30] text-white text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.98] transition"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  {labels.foundBtn}
                </button>
                <a
                  href={`tel:${pet.phone.replace(/\s/g, '')}`}
                  className="py-2.5 rounded-xl bg-slate-100 text-slate-900 text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.98] transition"
                >
                  <Phone className="w-3.5 h-3.5 text-emerald-600" />
                  {labels.callOwner}
                </a>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function AdminView({
  tags,
  stats,
  labels,
  commonLabels,
  onInspectTag,
}: {
  tags: PetProfile[];
  stats: ClinicStats;
  labels: Record<string, string>;
  commonLabels: Record<string, string>;
  onInspectTag: (tagId: string) => void;
}) {
  const badgeClass = (status: TagStatus) => {
    if (status === 'Available') return 'bg-emerald-50 text-emerald-700 border-emerald-200/70';
    if (status === 'Pending GDPR') return 'bg-amber-50 text-amber-700 border-amber-200/70';
    if (status === 'Lost') return 'bg-[#FF3B30] text-white border-[#FF3B30]';
    return 'bg-sky-50 text-sky-700 border-sky-200/70';
  };

  const badgeLabel = (status: TagStatus) => {
    if (status === 'Available') return commonLabels.available;
    if (status === 'Pending GDPR') return commonLabels.pending;
    if (status === 'Lost') return commonLabels.lost;
    return commonLabels.active;
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">{labels.title}</h1>
        <p className="text-sm text-slate-500 mt-0.5">{labels.subtitle}</p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="bg-white rounded-[22px] p-4 shadow-[0_2px_12px_rgba(0,0,0,0.04)]">
          <div className="text-xs font-medium text-slate-500">{labels.tagsSold}</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{stats.tagsSold}</div>
        </div>
        <div className="bg-white rounded-[22px] p-4 shadow-[0_2px_12px_rgba(0,0,0,0.04)]">
          <div className="text-xs font-medium text-slate-500">{labels.grossRevenue}</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">€{stats.grossRevenue.toFixed(2)}</div>
        </div>
        <div className="bg-white rounded-[22px] p-4 shadow-[0_2px_12px_rgba(0,0,0,0.04)]">
          <div className="text-xs font-medium text-slate-500">{labels.clinicPayouts}</div>
          <div className="text-2xl font-bold text-amber-600 mt-1">€{stats.clinicPayouts.toFixed(2)}</div>
        </div>
        <div className="bg-white rounded-[22px] p-4 shadow-[0_2px_12px_rgba(0,0,0,0.04)]">
          <div className="text-xs font-medium text-slate-500">{labels.netProfit}</div>
          <div className="text-2xl font-bold text-emerald-600 mt-1">€{stats.netProfit.toFixed(2)}</div>
        </div>
      </div>

      <div className="space-y-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 px-1">{labels.clinicsTitle}</h2>
        <div className="bg-white rounded-[22px] shadow-[0_2px_12px_rgba(0,0,0,0.04)] divide-y divide-slate-100">
          {CLINICS.map((clinic) => {
            const count = tags.filter((item) => item.clinicId === clinic.id).length;
            return (
              <div key={clinic.id} className="px-4 py-3.5 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center text-slate-700">
                    <Building2 className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-slate-900">{clinic.name}</div>
                    <div className="text-[11px] text-slate-500">
                      {clinic.commune} • {count} tags
                    </div>
                  </div>
                </div>
                <div className="text-sm font-bold text-emerald-600">
                  €{(count * CLINIC_COMMISSION_EUR).toFixed(2)}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 px-1">{labels.inventoryTitle}</h2>
        <div className="bg-white rounded-[22px] shadow-[0_2px_12px_rgba(0,0,0,0.04)] divide-y divide-slate-100 overflow-hidden">
          {tags.map((tag) => (
            <button
              key={tag.id}
              onClick={() => onInspectTag(tag.id)}
              className="w-full px-4 py-3 flex items-center justify-between hover:bg-slate-50 transition text-left"
            >
              <div className="flex items-center gap-2.5">
                <span className="font-mono text-xs font-bold text-slate-900">{tag.id}</span>
                <span className="text-xs text-slate-500">{tag.petName ? `${tag.avatar} ${tag.petName}` : '—'}</span>
              </div>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badgeClass(tag.status)}`}>
                {badgeLabel(tag.status)}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [tags, setTags] = useState<PetProfile[]>(loadTags);
  const [lang, setLang] = useState<Language>('FR');
  const [activeTab, setActiveTab] = useState<RoleTab>('owner');
  const [ownerSubTab, setOwnerSubTab] = useState<'pet' | 'scan' | 'lost'>('pet');
  const [userSubTab, setUserSubTab] = useState<'scan' | 'lost'>('scan');

  const [clinicDefaultTag, setClinicDefaultTag] = useState('SP-004');
  const [smsBanner, setSmsBanner] = useState<{ tagId: string; petName: string; phone: string } | null>(null);

  const [ownerTagId, setOwnerTagId] = useState('SP-001');
  const [gdprConsent, setGdprConsent] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);

  const [scanTagId, setScanTagId] = useState('SP-001');
  const [gpsResult, setGpsResult] = useState<ScanAlert | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);

  const [sandboxOpen, setSandboxOpen] = useState(false);
  const [resetToast, setResetToast] = useState(false);

  const [nowText, setNowText] = useState(() =>
    new Date().toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  );

  const t = TRANSLATIONS[lang];

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tags));
    } catch {}
  }, [tags]);

  useEffect(() => {
    const id = setInterval(() => {
      setNowText(
        new Date().toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      );
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const currentOwnerTag = tags.find((item) => item.id === ownerTagId) ?? tags[0];
  const ownerAlertCount = currentOwnerTag.scanAlerts.length;
  const lostPets = useMemo(() => tags.filter((tag) => tag.lostMode || tag.status === 'Lost'), [tags]);

  const stats: ClinicStats = useMemo(() => {
    const tagsSold = tags.filter((tag) => tag.status !== 'Available').length;
    const grossRevenue = tagsSold * UNIT_PRICE_EUR;
    const clinicPayouts = tagsSold * CLINIC_COMMISSION_EUR;
    return { tagsSold, grossRevenue, clinicPayouts, netProfit: grossRevenue - clinicPayouts };
  }, [tags]);

  const updateOwnerField = <K extends keyof PetProfile>(field: K, value: PetProfile[K]) => {
    setTags((prev) => prev.map((tag) => (tag.id === currentOwnerTag.id ? { ...tag, [field]: value } : tag)));
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      updateOwnerField('photoDataUrl', compressed);
    } catch {}
    e.target.value = '';
  };

  const handleClinicRegister = (input: { tagId: string; petName: string; petType: PetType; phone: string }) => {
    setTags((prev) =>
      prev.map((tag) =>
        tag.id === input.tagId
          ? {
              ...tag,
              status: 'Pending GDPR',
              lostMode: false,
              petName: input.petName,
              petType: input.petType,
              avatar: input.petType === 'Dog' ? '🐶' : '🐱',
              phone: input.phone,
              notes: '',
              clinicId: 'ixelles',
              scanAlerts: [],
            }
          : tag
      )
    );
    setOwnerTagId(input.tagId);
    setGdprConsent(false);
    setSmsBanner({ tagId: input.tagId, petName: input.petName, phone: input.phone });
  };

  const handleShareGps = async () => {
    setGpsLoading(true);
    const coords = await requestCoordinates();
    const alert: ScanAlert = {
      id: `${Date.now()}`,
      ...coords,
      timestamp: new Date().toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' }),
    };
    setTags((prev) =>
      prev.map((tag) => (tag.id === scanTagId ? { ...tag, scanAlerts: [alert, ...tag.scanAlerts] } : tag))
    );
    setGpsResult(alert);
    setGpsLoading(false);
  };

  const handleReset = () => {
    setTags(createSeedTags());
    setOwnerTagId('SP-001');
    setScanTagId('SP-001');
    setGpsResult(null);
    setSmsBanner(null);
    setResetToast(true);
    setTimeout(() => setResetToast(false), 2200);
  };

  const isOwnerPetActive = activeTab === 'owner' && ownerSubTab === 'pet';
  const isScanViewActive =
    (activeTab === 'scan' && userSubTab === 'scan') || (activeTab === 'owner' && ownerSubTab === 'scan');
  const isLostFeedActive =
    (activeTab === 'scan' && userSubTab === 'lost') || (activeTab === 'owner' && ownerSubTab === 'lost');

  const roles: Array<{ id: RoleTab; emoji: string }> = [
    { id: 'clinic', emoji: '🏥' },
    { id: 'owner', emoji: '👤' },
    { id: 'scan', emoji: '📱' },
    { id: 'admin', emoji: '📊' },
  ];

  return (
    <div className="min-h-screen bg-slate-200/70 sm:py-6 flex justify-center font-sans antialiased">
      <div
        className={`w-full max-w-[430px] mx-auto min-h-screen sm:min-h-[844px] bg-[#F2F2F7] sm:rounded-[42px] shadow-2xl border-x sm:border border-slate-300/60 relative overflow-x-clip flex flex-col ${
          activeTab === 'scan' || activeTab === 'owner' ? 'pb-28' : 'pb-10'
        }`}
      >
        <header className="backdrop-blur-md bg-[#F2F2F7]/85 sticky top-0 z-30 px-5 pt-4 pb-3 flex items-center justify-between border-b border-slate-200/50">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-slate-900 text-white flex items-center justify-center shadow-sm">
              <QrCode className="w-4 h-4" />
            </div>
            <div>
              <div className="font-bold text-slate-900 text-base leading-none tracking-tight">ScanPetID</div>
              <div className="text-[10px] font-medium text-slate-500 mt-0.5">scanpetid.be</div>
            </div>
          </div>

          <div className="flex items-center bg-slate-200/80 p-0.5 rounded-full">
            {(['FR', 'NL', 'EN'] as const).map((code) => (
              <button
                key={code}
                onClick={() => setLang(code)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition ${
                  lang === code ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {code}
              </button>
            ))}
          </div>
        </header>

        <main className="px-4 pt-4 pb-6 flex-1 space-y-5">
          {activeTab === 'clinic' && (
            <ClinicPosView
              tags={tags}
              defaultTagId={clinicDefaultTag}
              labels={t.clinic}
              commonLabels={t.common}
              smsBanner={smsBanner}
              onClearSms={() => setSmsBanner(null)}
              onOpenOwner={() => {
                setSmsBanner(null);
                setOwnerSubTab('pet');
                setActiveTab('owner');
              }}
              onRegister={handleClinicRegister}
            />
          )}

          {isOwnerPetActive && (
            <div className="space-y-4">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">{t.owner.title}</h1>
                <p className="text-sm text-slate-500 mt-0.5">{t.owner.subtitle}</p>
              </div>

              {currentOwnerTag.scanAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className="bg-rose-50 border border-rose-200 rounded-[22px] p-4 shadow-sm space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#FF3B30]">
                      <Bell className="w-4 h-4 animate-bounce" />
                      {t.owner.liveAlert}
                    </div>
                    <span className="text-[11px] font-semibold text-rose-700 bg-rose-100 px-2 py-0.5 rounded-full">
                      {alert.timestamp}
                    </span>
                  </div>
                  <div className="text-xs text-slate-700 font-mono">
                    GPS: {alert.lat}, {alert.lng}
                  </div>
                  <div className="flex gap-2 pt-1">
                    <a
                      href={`https://www.google.com/maps?q=${alert.lat},${alert.lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex-1 py-2 rounded-xl bg-[#FF3B30] text-white text-xs font-bold text-center"
                    >
                      {t.owner.openMaps}
                    </a>
                    <button
                      onClick={() =>
                        updateOwnerField(
                          'scanAlerts',
                          currentOwnerTag.scanAlerts.filter((a) => a.id !== alert.id)
                        )
                      }
                      className="px-3 py-2 rounded-xl bg-white text-slate-700 text-xs font-bold border border-rose-200"
                    >
                      {t.owner.dismiss}
                    </button>
                  </div>
                </div>
              ))}

              {currentOwnerTag.status === 'Pending GDPR' ? (
                <div className="bg-white rounded-[24px] p-5 shadow-[0_2px_12px_rgba(0,0,0,0.04)] space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center text-2xl overflow-hidden">
                      <PetAvatar pet={currentOwnerTag} />
                    </div>
                    <div>
                      <h2 className="font-bold text-slate-900">{t.owner.gdprTitle}</h2>
                      <p className="text-xs text-slate-500">
                        {currentOwnerTag.petName} • {currentOwnerTag.id} • {currentOwnerTag.phone}
                      </p>
                    </div>
                  </div>
                  <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-slate-50 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={gdprConsent}
                      onChange={(e) => setGdprConsent(e.target.checked)}
                      className="mt-0.5 w-4 h-4 accent-slate-900 rounded"
                    />
                    <span className="text-xs text-slate-700 leading-relaxed">{t.owner.gdprDesc}</span>
                  </label>
                  <button
                    onClick={() => gdprConsent && updateOwnerField('status', 'Active')}
                    disabled={!gdprConsent}
                    className={`w-full py-3.5 rounded-2xl font-bold text-sm transition ${
                      gdprConsent ? 'bg-slate-900 text-white active:scale-[0.98]' : 'bg-slate-200 text-slate-400'
                    }`}
                  >
                    {t.owner.confirmBtn}
                  </button>
                </div>
              ) : (
                <>
                  <DigitalPetCard
                    pet={currentOwnerTag}
                    nowText={nowText}
                    labels={{
                      dog: t.common.dog,
                      cat: t.common.cat,
                      lost: t.common.lost,
                      verified: t.owner.verified,
                      tapQr: t.owner.tapQr,
                    }}
                    onOpenQr={() => setQrModalOpen(true)}
                  />

                  <div className="bg-white rounded-[22px] shadow-[0_2px_12px_rgba(0,0,0,0.04)] divide-y divide-slate-100 overflow-hidden">
                    <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-xl overflow-hidden shrink-0">
                          <PetAvatar pet={currentOwnerTag} />
                        </div>
                        <span className="text-sm font-medium text-slate-700">{t.owner.changePhoto}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <label className="cursor-pointer px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center gap-1.5 active:scale-95 transition">
                          <Camera className="w-3.5 h-3.5" />
                          {t.owner.takePhoto}
                          <input type="file" accept="image/*" capture="environment" onChange={handlePhotoUpload} className="hidden" />
                        </label>
                        <label className="cursor-pointer px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1.5 hover:bg-slate-200 active:scale-95 transition">
                          <ImageIcon className="w-3.5 h-3.5" />
                          {t.owner.uploadPhoto}
                          <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                        </label>
                      </div>
                    </div>

                    <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                          <AlertTriangle className="w-4 h-4 text-[#FF3B30]" />
                          {t.owner.lostMode}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{t.owner.lostModeDesc}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const next = !currentOwnerTag.lostMode;
                          setTags((prev) =>
                            prev.map((tag) =>
                              tag.id === currentOwnerTag.id
                                ? { ...tag, lostMode: next, status: next ? 'Lost' : 'Active' }
                                : tag
                            )
                          );
                        }}
                        className={`w-12 h-7 rounded-full p-0.5 transition-colors shrink-0 ${
                          currentOwnerTag.lostMode ? 'bg-[#FF3B30]' : 'bg-slate-200'
                        }`}
                      >
                        <div
                          className={`w-6 h-6 rounded-full bg-white shadow transition-transform ${
                            currentOwnerTag.lostMode ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="px-4 py-3 flex items-center justify-between gap-3">
                      <span className="text-sm font-medium text-slate-700 shrink-0">{t.owner.editName}</span>
                      <input
                        type="text"
                        value={currentOwnerTag.petName}
                        onChange={(e) => updateOwnerField('petName', e.target.value)}
                        className="text-sm font-semibold text-right text-slate-900 outline-none w-full"
                      />
                    </div>

                    <div className="px-4 py-3 flex items-center justify-between gap-3">
                      <span className="text-sm font-medium text-slate-700 shrink-0">{t.owner.editPhone}</span>
                      <input
                        type="tel"
                        value={currentOwnerTag.phone}
                        onChange={(e) => updateOwnerField('phone', e.target.value)}
                        className="text-sm font-semibold text-right text-slate-900 outline-none w-full"
                      />
                    </div>

                    <div className="px-4 py-3 space-y-1">
                      <span className="text-xs font-medium text-slate-500">{t.owner.editNotes}</span>
                      <textarea
                        rows={2}
                        value={currentOwnerTag.notes}
                        onChange={(e) => updateOwnerField('notes', e.target.value)}
                        placeholder="Friendly, needs heart pills..."
                        className="w-full text-sm text-slate-900 outline-none resize-none placeholder:text-slate-300"
                      />
                    </div>

                    <button
                      onClick={() => {
                        setScanTagId(currentOwnerTag.id);
                        setOwnerSubTab('scan');
                      }}
                      className="w-full px-4 py-3.5 flex items-center justify-between text-sm font-semibold text-slate-900 hover:bg-slate-50 transition"
                    >
                      <span>{t.owner.previewPublic}</span>
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </button>
                  </div>

                  <div className="bg-white rounded-[22px] p-4 shadow-[0_2px_12px_rgba(0,0,0,0.04)] flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-800 flex items-center justify-center shrink-0">
                      <Share2 className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-900">{t.owner.homeScreenTitle}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{t.owner.homeScreenDesc}</div>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {isScanViewActive && (
            <QrScannerView
              tags={tags}
              scanTagId={scanTagId}
              labels={t.scan}
              commonLabels={t.common}
              ownerMapsLabel={t.owner.openMaps}
              gpsResult={gpsResult}
              gpsLoading={gpsLoading}
              onSelectTag={(id) => {
                setScanTagId(id);
                setGpsResult(null);
              }}
              onShareGps={handleShareGps}
              onActivateAtClinic={(id) => {
                setClinicDefaultTag(id);
                setActiveTab('clinic');
              }}
            />
          )}

          {isLostFeedActive && (
            <LostPetsFeed
              pets={lostPets}
              labels={t.scan}
              commonLabels={t.common}
              onSelectFound={(id) => {
                setScanTagId(id);
                setGpsResult(null);
                if (activeTab === 'owner') setOwnerSubTab('scan');
                else setUserSubTab('scan');
              }}
            />
          )}

          {activeTab === 'admin' && (
            <AdminView
              tags={tags}
              stats={stats}
              labels={t.admin}
              commonLabels={t.common}
              onInspectTag={(id) => {
                setScanTagId(id);
                setUserSubTab('scan');
                setActiveTab('scan');
              }}
            />
          )}

          {resetToast && (
            <div className="text-center text-[11px] font-semibold text-emerald-600">{t.common.resetDone}</div>
          )}
        </main>

        {activeTab === 'owner' && (
          <nav className="fixed sm:sticky bottom-0 inset-x-0 max-w-[430px] mx-auto z-30 backdrop-blur-xl bg-white/85 border-t border-slate-200/70 px-4 pt-2.5 pb-4 sm:pb-5 flex items-center justify-around">
            <button
              onClick={() => setOwnerSubTab('pet')}
              className={`relative flex flex-col items-center gap-1 px-4 py-1 rounded-2xl transition-all active:scale-95 ${
                ownerSubTab === 'pet' ? 'text-slate-900' : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              <div className="relative">
                <Heart className={`w-5 h-5 ${ownerSubTab === 'pet' ? 'stroke-[2.5]' : 'stroke-[1.8]'}`} />
                {ownerAlertCount > 0 && (
                  <span className="absolute -top-1 -right-2 w-2.5 h-2.5 rounded-full bg-[#FF3B30] ring-2 ring-white" />
                )}
              </div>
              <span className={`text-[11px] ${ownerSubTab === 'pet' ? 'font-bold' : 'font-medium'}`}>{t.owner.title}</span>
            </button>

            <button
              onClick={() => setOwnerSubTab('scan')}
              className={`flex flex-col items-center gap-1 px-4 py-1 rounded-2xl transition-all active:scale-95 ${
                ownerSubTab === 'scan' ? 'text-slate-900' : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              <QrCode className={`w-5 h-5 ${ownerSubTab === 'scan' ? 'stroke-[2.5]' : 'stroke-[1.8]'}`} />
              <span className={`text-[11px] ${ownerSubTab === 'scan' ? 'font-bold' : 'font-medium'}`}>Scan QR</span>
            </button>

            <button
              onClick={() => setOwnerSubTab('lost')}
              className={`relative flex flex-col items-center gap-1 px-4 py-1 rounded-2xl transition-all active:scale-95 ${
                ownerSubTab === 'lost' ? 'text-[#FF3B30]' : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              <div className="relative">
                <AlertTriangle className={`w-5 h-5 ${ownerSubTab === 'lost' ? 'stroke-[2.5]' : 'stroke-[1.8]'}`} />
                {lostPets.length > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#FF3B30] text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white">
                    {lostPets.length}
                  </span>
                )}
              </div>
              <span className={`text-[11px] ${ownerSubTab === 'lost' ? 'font-bold' : 'font-medium'}`}>Lost Pets</span>
            </button>
          </nav>
        )}

        {activeTab === 'scan' && (
          <nav className="fixed sm:sticky bottom-0 inset-x-0 max-w-[430px] mx-auto z-30 backdrop-blur-xl bg-white/85 border-t border-slate-200/70 px-6 pt-2.5 pb-4 sm:pb-5 flex items-center justify-around">
            <button
              onClick={() => setUserSubTab('scan')}
              className={`flex flex-col items-center gap-1 px-5 py-1 rounded-2xl transition-all active:scale-95 ${
                userSubTab === 'scan' ? 'text-slate-900' : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              <QrCode className={`w-5 h-5 ${userSubTab === 'scan' ? 'stroke-[2.5]' : 'stroke-[1.8]'}`} />
              <span className={`text-[11px] ${userSubTab === 'scan' ? 'font-bold' : 'font-medium'}`}>Scan QR</span>
            </button>

            <button
              onClick={() => setUserSubTab('lost')}
              className={`relative flex flex-col items-center gap-1 px-5 py-1 rounded-2xl transition-all active:scale-95 ${
                userSubTab === 'lost' ? 'text-[#FF3B30]' : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              <div className="relative">
                <AlertTriangle className={`w-5 h-5 ${userSubTab === 'lost' ? 'stroke-[2.5]' : 'stroke-[1.8]'}`} />
                {lostPets.length > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#FF3B30] text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white">
                    {lostPets.length}
                  </span>
                )}
              </div>
              <span className={`text-[11px] ${userSubTab === 'lost' ? 'font-bold' : 'font-medium'}`}>Lost Pets</span>
            </button>
          </nav>
        )}

        {qrModalOpen && (
          <div
            className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-5"
            onClick={() => setQrModalOpen(false)}
          >
            <div
              className="w-full max-w-[320px] bg-white rounded-[28px] p-6 text-center shadow-2xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <div className="text-left">
                  <h3 className="font-bold text-slate-900">{currentOwnerTag.petName}</h3>
                  <p className="text-xs font-mono text-slate-500">{currentOwnerTag.id}</p>
                </div>
                <button
                  onClick={() => setQrModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="bg-slate-50 p-4 rounded-2xl inline-block">
                <img
                  src={getQrUrl(currentOwnerTag.id)}
                  alt={`QR ${currentOwnerTag.id}`}
                  className="w-48 h-48 rounded-lg"
                />
              </div>
              <p className="text-xs font-mono text-slate-500">scanpetid.be/t/{currentOwnerTag.id}</p>
              <button
                onClick={() => setQrModalOpen(false)}
                className="w-full py-3 rounded-2xl bg-slate-900 text-white text-xs font-bold active:scale-[0.98] transition"
              >
                {t.common.close}
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-2">
        {sandboxOpen && (
          <div className="w-56 bg-slate-900/95 backdrop-blur-md text-white rounded-2xl p-3 shadow-2xl border border-white/10 space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Dev Sandbox</span>
              <button onClick={() => setSandboxOpen(false)} className="text-slate-400 hover:text-white">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {roles.map((role) => (
                <button
                  key={role.id}
                  onClick={() => {
                    setActiveTab(role.id);
                    setSandboxOpen(false);
                  }}
                  className={`relative px-2.5 py-2 rounded-xl text-[11px] font-bold transition flex items-center gap-1.5 ${
                    activeTab === role.id ? 'bg-white text-slate-900' : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
                >
                  <span>{role.emoji}</span>
                  <span className="truncate">{t.roles[role.id]}</span>
                  {role.id === 'owner' && ownerAlertCount > 0 && (
                    <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[#FF3B30]" />
                  )}
                </button>
              ))}
            </div>
            <button
              onClick={() => {
                handleReset();
                setSandboxOpen(false);
              }}
              className="w-full py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-slate-300 flex items-center justify-center gap-1.5 transition"
            >
              <RotateCcw className="w-3 h-3" />
              {t.common.reset}
            </button>
          </div>
        )}

        <button
          onClick={() => setSandboxOpen((prev) => !prev)}
          className="px-3.5 py-2 rounded-full bg-slate-900/90 hover:bg-slate-900 text-white text-[11px] font-bold shadow-lg backdrop-blur-md flex items-center gap-1.5 border border-white/10 active:scale-95 transition"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          Dev Sandbox
        </button>
      </div>
    </div>
  );
}
