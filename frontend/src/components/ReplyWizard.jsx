import React, { useState, useEffect, useRef } from 'react';
import {
  Check, CheckCircle, Sparkles, ChevronRight, ChevronLeft, Loader2, Camera, Video, X, Plus, Trash2, Settings
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  getAgencyProfiles, saveAgencyProfile, deleteAgencyProfile,
  getClientProfiles, saveClientProfile, deleteClientProfile,
  uploadPhoto, uploadVideo
} from '../services/api';

const WIZARD_COPY = {
  en: {
    title: 'Bot Control & Setup',
    subtitle: 'Manage your AI replies, rates, arrival details, and media',
    stepOf: 'Step',
    next: 'Next',
    back: 'Back',
    save: 'Save My Replies',
    saved: 'Saved! Your AI replies are ready.',
    steps: [
      {
        title: 'What are your rates?',
        rate15: '15 mins (optional)',
        rate30: '30 mins rate',
        rate60: '1 hour rate',
        rateOvernight: 'Overnight (optional)',
        discounts: 'Discounts rule',
        discountPresets: ['No discounts', 'Only in person for 1h+', 'Regulars only'],
      },
      {
        title: 'Where & how do clients arrive?',
        roadPostcode: 'Road / Postcode',
        door: 'Door / Flat number',
        alertPhone: 'My real phone (for booking SMS alerts)',
        hoursTitle: 'Working times',
        hoursStart: 'Start in the morning',
        hoursFinish: 'Finish',
        hoursHint: 'New bookings stay inside these times. Outside that, she offers another day.',
        arrival: 'Arrival instructions',
        arrivalPresets: [
          'Message when in the street and buzz when at the door.',
          'Call or text when outside, I will buzz you in.',
          'Wait at the corner and text me for the door number.',
        ],
      },
      {
        title: 'Services, extras & boundaries',
        servicesLabel: 'Tap what you offer',
        extrasLabel: 'Extras + prices (tap to offer, add £ next to each)',
        extrasHint: 'When he asks extras/prices, the AI quotes only what you save here.',
        extrasPrice: '£',
        extrasCustomName: 'Custom extra name',
        extrasCustomPrice: 'Price',
        extrasAdd: 'Add',
        boundariesLabel: 'Your boundaries / limits',
        boundaryPresets: ['Protected only', 'No bareback', 'No rush / respectful only', 'Deposit for outcalls'],
      },
      {
        title: 'How do you like to text?',
        styles: [
          { id: 'flirty', label: 'Flirty & Warm', example: '"Yes babe I’m free! thanks babe x"' },
          { id: 'direct', label: 'Short & Direct', example: '"Yes I’m free at 7pm. Door 5 x"' },
          { id: 'polite', label: 'Polite & Discreet', example: '"Hello, I am available then. Thank you x"' },
        ],
        signoffLabel: 'Sign-off',
        signoffPresets: ['thanks babe x', 'x', 'xx', 'babe x'],
        nationalityLabel: 'Nationality (important for her voice)',
        nationalityPlaceholder: 'e.g. Brazilian, Colombian, Spanish…',
        nationalityHint: 'Non-UK girls can say “sorry my English is not perfect” when he asks.',
        nationalityPresets: ['Brazilian', 'Colombian', 'Spanish', 'Venezuelan', 'Romanian', 'British'],
        generalDetailsLabel: 'General details (Age, Look, Languages, Hours)',
        generalDetailsPlaceholder: 'e.g. 24yo, 5\'6", brunette, size 8, English & Spanish, 10am–11pm',
        aboutLabel: 'About me & my vibe (AI knowledge base)',
        aboutPlaceholder: 'A few words about yourself, your personality, or special notes…',
      },
      {
        title: 'Building entrance video (How to arrive)',
        optionalNote: 'Upload a short video showing the building entrance or how to arrive (optional).',
        addVideo: 'Tap to upload entrance video',
        uploading: 'Uploading video…',
      },
      {
        title: 'Add photos & video (Optional)',
        optionalNote: 'Totally optional — add up to 5 photos and/or a short profile video.',
        addPhotos: 'Tap to add photos',
        addVideo: 'Tap to add optional video',
        uploading: 'Uploading…',
      },
    ],
  },
  es: {
    title: 'Control y configuración',
    subtitle: 'Administra tus respuestas, tarifas, llegada y medios',
    stepOf: 'Paso',
    next: 'Siguiente',
    back: 'Atrás',
    save: 'Guardar Mis Respuestas',
    saved: '¡Guardado! Tu asistente IA ya está listo.',
    steps: [
      {
        title: '¿Cuáles son tus tarifas?',
        rate15: 'Tarifa 15 min (opcional)',
        rate30: 'Tarifa 30 min',
        rate60: 'Tarifa 1 hora',
        rateOvernight: 'Noche completa (opcional)',
        discounts: 'Regla de descuentos',
        discountPresets: ['Sin descuentos', 'Solo en persona para 1h+', 'Solo clientes habituales'],
      },
      {
        title: '¿Cómo llegan los clientes?',
        roadPostcode: 'Calle / Código postal',
        door: 'Puerta / Piso',
        alertPhone: 'Mi teléfono real (alertas de reservas por SMS)',
        hoursTitle: 'Horario de trabajo',
        hoursStart: 'Empieza por la mañana',
        hoursFinish: 'Termina',
        hoursHint: 'Las reservas nuevas quedan dentro de este horario. Fuera de él, ofrece otro día.',
        arrival: 'Instrucciones de llegada',
        arrivalPresets: [
          'Escríbeme cuando estés en la calle y toca el timbre al llegar.',
          'Avísame cuando estés afuera y te abro.',
          'Espera en la esquina y escríbeme para darte la puerta.',
        ],
      },
      {
        title: 'Servicios, extras y límites',
        servicesLabel: 'Toca lo que ofreces',
        extrasLabel: 'Extras + precios (toca y pon £ al lado)',
        extrasHint: 'Cuando pregunte por extras, la IA usa solo esta lista con precios.',
        extrasPrice: '£',
        extrasCustomName: 'Extra personalizado',
        extrasCustomPrice: 'Precio',
        extrasAdd: 'Añadir',
        boundariesLabel: 'Tus límites',
        boundaryPresets: ['Siempre con protección', 'Sin natural', 'Trato respetuoso', 'Señal para salidas'],
      },
      {
        title: '¿Cómo te gusta escribir?',
        styles: [
          { id: 'flirty', label: 'Cariñosa y Coqueta', example: '"¡Sí amor estoy libre! gracias amor x"' },
          { id: 'direct', label: 'Corta y Directa', example: '"Sí, libre a las 7pm. Puerta 5 x"' },
          { id: 'polite', label: 'Amable y Discreta', example: '"Hola, estoy disponible a esa hora. Gracias x"' },
        ],
        signoffLabel: 'Despedida',
        signoffPresets: ['gracias amor x', 'besos x', 'x', 'besitos x'],
        nationalityLabel: 'Nacionalidad (importante para su voz)',
        nationalityPlaceholder: 'ej. Brasileña, Colombiana, Española…',
        nationalityHint: 'Si no es nativa de inglés, puede decir que su inglés no es perfecto.',
        nationalityPresets: ['Brasileña', 'Colombiana', 'Española', 'Venezolana', 'Rumana', 'Británica'],
        generalDetailsLabel: 'Detalles generales (Edad, Físico, Idiomas, Horario)',
        generalDetailsPlaceholder: 'ej. 24 años, 1.68m, morena, español e inglés, 10am–11pm',
        aboutLabel: 'Sobre mí y mi estilo (base de conocimiento IA)',
        aboutPlaceholder: 'Unas palabras sobre ti, tu personalidad o notas especiales…',
      },
      {
        title: 'Video de entrada al edificio (Cómo llegar)',
        optionalNote: 'Sube un video corto mostrando la entrada o cómo llegar (opcional).',
        addVideo: 'Toca para subir video de entrada',
        uploading: 'Subiendo video…',
      },
      {
        title: 'Añadir fotos y video (Opcional)',
        optionalNote: 'Totalmente opcional — sube hasta 5 fotos y/o un video corto de perfil.',
        addPhotos: 'Toca para subir fotos',
        addVideo: 'Toca para subir video opcional',
        uploading: 'Subiendo…',
      },
    ],
  },
  pt: {
    title: 'Controle e configuração',
    subtitle: 'Gerencie suas respostas, valores, chegada e mídia',
    stepOf: 'Passo',
    next: 'Próximo',
    back: 'Voltar',
    save: 'Salvar Minhas Respostas',
    saved: 'Salvo! Suas respostas automáticas estão prontas.',
    steps: [
      {
        title: 'Quais são seus valores?',
        rate15: 'Valor 15 min (opcional)',
        rate30: 'Valor 30 min',
        rate60: 'Valor 1 hora',
        rateOvernight: 'Pernoite (opcional)',
        discounts: 'Regra de descontos',
        discountPresets: ['Sem descontos', 'Só pessoalmente acima de 1h', 'Só clientes fixos'],
      },
      {
        title: 'Como os clientes chegam?',
        roadPostcode: 'Rua / Código postal',
        door: 'Porta / Apartamento',
        alertPhone: 'Meu telefone real (alertas de reserva por SMS)',
        hoursTitle: 'Horário de trabalho',
        hoursStart: 'Começa de manhã',
        hoursFinish: 'Termina',
        hoursHint: 'Novas reservas ficam dentro desse horário. Fora dele, ela oferece outro dia.',
        arrival: 'Instruções de chegada',
        arrivalPresets: [
          'Mande mensagem quando estiver na rua e toque o interfone.',
          'Avise quando chegar na porta que eu abro.',
          'Espere na esquina e me avise para passar o número.',
        ],
      },
      {
        title: 'Serviços, extras e limites',
        servicesLabel: 'Toque no que você oferece',
        extrasLabel: 'Extras + preços (toque e coloque £ ao lado)',
        extrasHint: 'Quando ele perguntar extras, a IA usa só esta lista com preços.',
        extrasPrice: '£',
        extrasCustomName: 'Extra personalizado',
        extrasCustomPrice: 'Preço',
        extrasAdd: 'Adicionar',
        boundariesLabel: 'Seus limites',
        boundaryPresets: ['Só com proteção', 'Sem natural', 'Sem pressa / só educados', 'Sinal para saída'],
      },
      {
        title: 'Como você gosta de responder?',
        styles: [
          { id: 'flirty', label: 'Carinhosa e Envolvente', example: '"Sim amor estou livre! obrigada amor x"' },
          { id: 'direct', label: 'Curta e Direta', example: '"Sim, livre às 19h. Porta 5 x"' },
          { id: 'polite', label: 'Educada e Discreta', example: '"Olá, estou disponível nesse horário. Obrigada x"' },
        ],
        signoffLabel: 'Assinatura',
        signoffPresets: ['obrigada amor x', 'beijos x', 'x', 'bjs x'],
        nationalityLabel: 'Nacionalidade (importante para a voz dela)',
        nationalityPlaceholder: 'ex. Brasileira, Colombiana, Espanhola…',
        nationalityHint: 'Se não for nativa de inglês, pode dizer que o inglês não é perfeito.',
        nationalityPresets: ['Brasileira', 'Colombiana', 'Espanhola', 'Venezuelana', 'Romena', 'Britânica'],
        generalDetailsLabel: 'Detalhes gerais (Idade, Aparência, Idiomas, Horário)',
        generalDetailsPlaceholder: 'ex. 24 anos, 1,68m, morena, português e inglês, 10h–23h',
        aboutLabel: 'Sobre mim e meu estilo (base de conhecimento IA)',
        aboutPlaceholder: 'Fale um pouco sobre você, personalidade ou notas especiais…',
      },
      {
        title: 'Vídeo da entrada do prédio (Como chegar)',
        optionalNote: 'Envie um vídeo curto mostrando a entrada ou como chegar (opcional).',
        addVideo: 'Toque para enviar vídeo da entrada',
        uploading: 'Enviando vídeo…',
      },
      {
        title: 'Adicionar fotos e vídeo (Opcional)',
        optionalNote: 'Totalmente opcional — envie até 5 fotos e/ou um vídeo curto de perfil.',
        addPhotos: 'Toque para enviar fotos',
        addVideo: 'Toque para enviar vídeo opcional',
        uploading: 'Enviando…',
      },
    ],
  },
};

const SERVICE_OPTIONS = ['Incall', 'Outcall', 'GFE', 'OWO', 'Couples', 'Massage', 'Overnight', 'Dinner Date'];
const EXTRAS_OPTIONS = [
  'Kissing',
  'Oral',
  'CIM',
  'COF',
  'Anal',
  'Toys',
  'Massage extras',
  'Duo',
  'Overnight extras',
  'Fetish (ask in person)',
];

const EMPTY_FORM = {
  model_name: '',
  nationality: '',
  general_details: '',
  rate_15: '',
  rate_30: '',
  rate_60: '',
  rate_overnight: '',
  discounts: '',
  road_postcode: '',
  door_number: '',
  arrival_note: '',
  services: [],
  extras: [],
  boundaries: '',
  style: '',
  signoff: '',
  about_me: '',
  alert_phone: '',
  work_start: '',
  work_finish: '',
  extra_notes: '',
  entrance_video_url: '',
  escort_video_url: '',
  photo_urls: [],
};

const setupCacheKey = (clientId) => (clientId ? `hc_setup_${clientId}` : 'hc_setup_self');

export function cacheSetupProfiles(clientId, data) {
  try {
    if (data && typeof data === 'object') {
      sessionStorage.setItem(setupCacheKey(clientId), JSON.stringify(data));
    }
  } catch {
    /* ignore quota */
  }
}

export function readSetupCache(clientId) {
  try {
    const raw = sessionStorage.getItem(setupCacheKey(clientId));
    if (!raw) return null;
    const data = JSON.parse(raw);
    return data && typeof data === 'object' ? data : null;
  } catch {
    return null;
  }
}

function rateStr(value) {
  if (value == null || value === '') return '';
  return String(value);
}

function wizardHasRates(wizard = {}) {
  return Boolean(
    rateStr(wizard.rate_15)
    || rateStr(wizard.rate_30)
    || rateStr(wizard.rate_60)
    || rateStr(wizard.rate_overnight)
  );
}

/** Normalize legacy string extras and {name,price} objects into one shape. */
function normalizeExtras(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const item of raw) {
    let name = '';
    let price = '';
    if (typeof item === 'string') {
      name = item.trim();
    } else if (item && typeof item === 'object') {
      name = String(item.name || item.label || item.extra || '').trim();
      price = rateStr(item.price ?? item.cost ?? '');
    }
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ name, price });
  }
  return out;
}

function extraNames(list) {
  return normalizeExtras(list).map((e) => e.name);
}

function formFromProfile(prof, { modelName = '', fallbackName = '' } = {}) {
  const wizard = { ...(prof?.wizard || {}) };
  const name = (prof?.model_name || wizard.model_name || fallbackName || modelName || '').trim();
  return {
    ...EMPTY_FORM,
    ...wizard,
    services: Array.isArray(wizard.services) ? wizard.services : [],
    extras: normalizeExtras(wizard.extras),
    photo_urls: Array.isArray(wizard.photo_urls) ? wizard.photo_urls : [],
    model_name: name,
    rate_15: rateStr(wizard.rate_15),
    rate_30: rateStr(wizard.rate_30),
    rate_60: rateStr(wizard.rate_60),
    rate_overnight: rateStr(wizard.rate_overnight),
  };
}

export default function ReplyWizard({
  modelName = '',
  onSaved = () => {},
  compact = false,
  multiGirl = false,
  headerExtra = null,
  clientId = null,
  initialProfileId = '',
  initialLine = '',
  initialWhatsapp = '',
}) {
  const { language } = useLanguage();
  const langKey = WIZARD_COPY[language] ? language : 'en';
  const c = WIZARD_COPY[langKey];

  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const [pendingSave, setPendingSave] = useState(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadingEntranceVideo, setUploadingEntranceVideo] = useState(false);
  const [uploadingEscortVideo, setUploadingEscortVideo] = useState(false);
  const [savedMsg, setSavedMsg] = useState(false);
  const [customExtraName, setCustomExtraName] = useState('');
  const [customExtraPrice, setCustomExtraPrice] = useState('');
  const photoInputRef = useRef(null);
  const entranceVideoInputRef = useRef(null);
  const escortVideoInputRef = useRef(null);

  // Agency 2-5 Girl Profiles state — hydrate from session cache for instant rates
  const cachedBoot = readSetupCache(clientId);
  const [profiles, setProfiles] = useState(() => (
    Array.isArray(cachedBoot?.profiles) ? cachedBoot.profiles : []
  ));
  const bootList = Array.isArray(cachedBoot?.profiles) ? cachedBoot.profiles : [];
  const bootPicked = (initialProfileId && bootList.find((p) => p.id === initialProfileId)) || bootList[0];
  const [activeProfileId, setActiveProfileId] = useState(bootPicked?.id || initialProfileId || 'girl-1');
  const [lineNumber, setLineNumber] = useState(
    (bootPicked?.line_number || '').trim()
    || (cachedBoot?.phone_number || '').trim()
    || initialLine
    || ''
  );
  const [whatsappInstance, setWhatsappInstance] = useState(
    (bootPicked?.whatsapp_instance || '').trim() || initialWhatsapp || ''
  );
  const [showGirls, setShowGirls] = useState(multiGirl || Boolean(cachedBoot?.multi_girl));
  const [profileLoaded, setProfileLoaded] = useState(() => Boolean(bootPicked));
  const [loadError, setLoadError] = useState('');
  const [form, setForm] = useState(() => (
    bootPicked
      ? formFromProfile(bootPicked, { modelName, fallbackName: modelName })
      : { ...EMPTY_FORM, model_name: modelName || '' }
  ));
  const stepCardRef = useRef(null);
  const loadGenRef = useRef(0);
  const bootedForClientRef = useRef(null);
  const formRef = useRef(form);
  formRef.current = form;

  const loadProfileIntoForm = (prof, accountPhone = '') => {
    if (!prof) return;
    const line = (prof.line_number || '').trim() || (accountPhone || '').trim() || (initialLine || '').trim();
    const wa = (prof.whatsapp_instance || '').trim() || (initialWhatsapp || '').trim();
    setActiveProfileId(prof.id);
    setLineNumber(line || '');
    setWhatsappInstance(wa || '');
    setForm(formFromProfile(prof, { modelName }));
  };

  const applySetupPayload = (res, preferredId = initialProfileId) => {
    if (!res) return false;
    setShowGirls(Boolean(res?.multi_girl) || multiGirl);
    const accountPhone = (res?.phone_number || '').trim() || (initialLine || '').trim();
    const list = Array.isArray(res?.profiles) ? res.profiles : [];
    if (list.length > 0) {
      setProfiles(list);
      const picked = (preferredId && list.find((p) => p.id === preferredId)) || list[0];
      loadProfileIntoForm(picked, accountPhone);
      return true;
    }
    if (accountPhone) setLineNumber((prev) => prev || accountPhone);
    if (initialWhatsapp) setWhatsappInstance((prev) => prev || initialWhatsapp);
    return false;
  };

  const goToStep = (next) => {
    const max = Math.max(0, c.steps.length - 1);
    const clamped = Math.max(0, Math.min(max, Number(next) || 0));
    setStep(clamped);
  };

  // One boot per client: cache first, network only if needed. Never touch step / form after boot.
  useEffect(() => {
    const bootKey = clientId == null ? 'self' : String(clientId);
    if (bootedForClientRef.current === bootKey) return undefined;
    bootedForClientRef.current = bootKey;

    const gen = ++loadGenRef.current;
    const cached = readSetupCache(clientId);
    if (cached?.profiles?.length) {
      applySetupPayload(cached, initialProfileId);
      setProfileLoaded(true);
      // Warm cache in background — no React state updates (keeps Next from snapping back)
      const warm = clientId
        ? getClientProfiles(clientId, { timeout: 15000 })
        : getAgencyProfiles({ timeout: 15000 });
      warm.then((res) => cacheSetupProfiles(clientId, res)).catch(() => {});
      return undefined;
    }

    setProfileLoaded(false);
    setLoadError('');
    const request = clientId
      ? getClientProfiles(clientId, { timeout: 15000 })
      : getAgencyProfiles({ timeout: 15000 });
    request
      .then((res) => {
        if (loadGenRef.current !== gen) return;
        cacheSetupProfiles(clientId, res);
        applySetupPayload(res, initialProfileId);
        setLoadError('');
      })
      .catch((err) => {
        if (loadGenRef.current !== gen) return;
        if (err?.code === 'ERR_CANCELED' || err?.name === 'CanceledError') return;
        const timedOut = err?.code === 'ECONNABORTED' || /timeout/i.test(err?.message || '');
        if (!wizardHasRates(formRef.current)) {
          setLoadError(
            timedOut
              ? 'Saved setup took too long. Tap Retry.'
              : (err?.response?.data?.detail || err?.message || 'Could not load saved setup')
          );
        }
        if (initialLine) setLineNumber((prev) => prev || initialLine);
        if (initialWhatsapp) setWhatsappInstance((prev) => prev || initialWhatsapp);
      })
      .finally(() => {
        if (loadGenRef.current === gen) setProfileLoaded(true);
      });
    return undefined;
  }, [clientId]);

  const handleAddGirl = () => {
    if (profiles.length >= 5) return;
    const nextNum = profiles.length + 1;
    const newId = `girl-${Date.now().toString(36)}`;
    const newProf = {
      id: newId,
      model_name: `Girl ${nextNum}`,
      line_number: '',
      whatsapp_instance: '',
      wizard: { ...EMPTY_FORM, model_name: `Girl ${nextNum}` },
    };
    setProfiles((prev) => [...prev, newProf]);
    loadProfileIntoForm(newProf);
    setStep(0);
  };

  const handleDeleteGirl = async (profId) => {
    if (profiles.length <= 1) return;
    try {
      const res = clientId
        ? await deleteClientProfile(clientId, profId)
        : await deleteAgencyProfile(profId);
      const updated = res?.profiles || profiles.filter((p) => p.id !== profId);
      setProfiles(updated);
      if (activeProfileId === profId && updated[0]) {
        loadProfileIntoForm(updated[0]);
      }
    } catch {
      const updated = profiles.filter((p) => p.id !== profId);
      setProfiles(updated);
      if (activeProfileId === profId && updated[0]) {
        loadProfileIntoForm(updated[0]);
      }
    }
  };

  const inputClass =
    'w-full bg-[#1c131c] border border-[#49303d] rounded-xl px-3 py-2 text-xs text-[#fff5f7] focus:outline-none focus:border-[#ed87a5] transition';

  const toggleService = (srv) => {
    setForm((prev) => {
      const list = Array.isArray(prev.services) ? prev.services : [];
      const exists = list.includes(srv);
      return {
        ...prev,
        services: exists ? list.filter((s) => s !== srv) : [...list, srv],
      };
    });
  };

  const toggleExtra = (itemName) => {
    setForm((prev) => {
      const list = normalizeExtras(prev.extras);
      const exists = list.some((e) => e.name === itemName);
      return {
        ...prev,
        extras: exists
          ? list.filter((e) => e.name !== itemName)
          : [...list, { name: itemName, price: '' }],
      };
    });
  };

  const setExtraPrice = (itemName, price) => {
    setForm((prev) => {
      const list = normalizeExtras(prev.extras);
      return {
        ...prev,
        extras: list.map((e) => (e.name === itemName ? { ...e, price: rateStr(price) } : e)),
      };
    });
  };

  const addCustomExtra = () => {
    const name = customExtraName.trim();
    if (!name) return;
    setForm((prev) => {
      const list = normalizeExtras(prev.extras);
      if (list.some((e) => e.name.toLowerCase() === name.toLowerCase())) {
        return {
          ...prev,
          extras: list.map((e) => (
            e.name.toLowerCase() === name.toLowerCase()
              ? { ...e, price: customExtraPrice.trim() || e.price }
              : e
          )),
        };
      }
      return {
        ...prev,
        extras: [...list, { name, price: customExtraPrice.trim() }],
      };
    });
    setCustomExtraName('');
    setCustomExtraPrice('');
  };

  const handlePhotoUpload = async (e) => {
    const files = Array.from(e.target.files || []).slice(0, 5 - (form.photo_urls?.length || 0));
    if (!files.length) return;
    setUploadingPhoto(true);
    try {
      const uploaded = [];
      for (const f of files) {
        const res = await uploadPhoto(f);
        if (res?.url) uploaded.push(res.url);
      }
      if (uploaded.length) {
        setForm((prev) => ({
          ...prev,
          photo_urls: [...(prev.photo_urls || []), ...uploaded].slice(0, 5),
        }));
      }
    } catch (err) {
      console.error('Photo upload error:', err);
    } finally {
      setUploadingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const handleVideoUpload = async (e, fieldName, setUploading, inputRef) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await uploadVideo(file);
      if (res?.url) {
        setForm((prev) => ({ ...prev, [fieldName]: res.url }));
      }
    } catch (err) {
      console.error('Video upload error:', err);
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleSave = async () => {
    if (!profileLoaded && !wizardHasRates(form)) return;
    setSaving(true);
    setSavedMsg(false);
    try {
      const payload = {
        id: activeProfileId,
        model_name: form.model_name || modelName || '',
        line_number: lineNumber,
        whatsapp_instance: whatsappInstance,
        wizard: form,
      };
      const res = clientId
        ? await saveClientProfile(clientId, payload)
        : await saveAgencyProfile(payload);
      if (res?.profiles) {
        setProfiles(res.profiles);
        const prevCache = readSetupCache(clientId) || {};
        cacheSetupProfiles(clientId, {
          ...prevCache,
          profiles: res.profiles,
          multi_girl: res.multi_girl ?? prevCache.multi_girl,
          phone_number: prevCache.phone_number || lineNumber || '',
          client_id: clientId,
        });
      }
      setSavedMsg(true);
      setPendingSave({
        system_prompt: res?.profile?.system_prompt,
        wizard: form,
        line_number: lineNumber,
        whatsapp_instance: whatsappInstance,
      });
      setShowDone(true);
      setTimeout(() => setSavedMsg(false), 4000);
    } catch (err) {
      console.error('Error saving reply wizard:', err);
    } finally {
      setSaving(false);
    }
  };

  const currentStep = c.steps[step] || c.steps[0];
  const formServices = Array.isArray(form.services) ? form.services : [];
  const formExtras = normalizeExtras(form.extras);
  const formExtraNames = extraNames(formExtras);

  return (
    <div className={`rounded-3xl border border-[#49303d] bg-[#1c131c]/90 ${compact ? 'p-4' : 'p-5 sm:p-6'} space-y-4`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="hc-serif font-semibold text-lg text-[#fff5f7] flex items-center gap-2">
            <Settings className="w-5 h-5 text-emerald-400 flex-shrink-0" />
            <span>{c.title}</span>
          </h3>
          <p className="text-xs text-[#bfb0b9] mt-0.5">{c.subtitle}</p>
        </div>
        {headerExtra}
      </div>

      {/* Agency plans can add up to 5 girls. One-girl plans stay a single setup. */}
      {showGirls && (
      <div className="bg-[#100a0e]/60 border border-[#49303d] rounded-2xl p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {profiles.map((p) => {
              const active = p.id === activeProfileId;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    loadProfileIntoForm(p);
                    goToStep(0);
                  }}
                  className={`px-3 py-1 rounded-full text-xs font-semibold border transition flex items-center gap-1 ${
                    active
                      ? 'bg-[#351e2b] border-[#ed87a5] text-[#fff5f7]'
                      : 'bg-[#241722] border-[#49303d] text-[#bfb0b9] hover:text-[#fff5f7]'
                  }`}
                >
                  {active && <span className="text-[#ed87a5]">✦</span>}
                  <span>{p.id === activeProfileId ? form.model_name || p.model_name : p.model_name}</span>
                </button>
              );
            })}

            {profiles.length < 5 && (
              <button
                type="button"
                onClick={handleAddGirl}
                className="px-2.5 py-1 rounded-full text-[11px] font-semibold border border-dashed border-[#a75b75] text-[#f5a9bf] hover:border-[#ed87a5] flex items-center gap-1 transition"
              >
                <Plus className="w-3 h-3" />
                <span>Add Girl ({profiles.length}/5)</span>
              </button>
            )}
          </div>

          {profiles.length > 1 && (
            <button
              type="button"
              onClick={() => handleDeleteGirl(activeProfileId)}
              className="text-[11px] text-rose-300 hover:text-rose-200 flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-950/40 border border-rose-800/50"
              title="Remove this girl profile"
            >
              <Trash2 className="w-3 h-3" />
              <span>Remove</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 border-t border-[#49303d]/60">
          <div>
            <label className="block text-[10px] text-[#bfb0b9] mb-0.5">Girl / Stage Name</label>
            <input
              value={form.model_name}
              onChange={(e) => setForm({ ...form, model_name: e.target.value })}
              placeholder="e.g. Sophia"
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-[10px] text-[#bfb0b9] mb-0.5">Assigned SIM Number</label>
            <input
              value={lineNumber}
              onChange={(e) => setLineNumber(e.target.value)}
              placeholder="+447..."
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-[10px] text-[#bfb0b9] mb-0.5">WhatsApp Instance</label>
            <input
              value={whatsappInstance}
              onChange={(e) => setWhatsappInstance(e.target.value)}
              placeholder="e.g. graziela-wa"
              className={inputClass}
            />
            <p className="mt-0.5 text-[9px] text-[#8f7d87]">Must match Evolution instance name exactly</p>
          </div>
        </div>
      </div>
      )}

      {/* Always show line + WhatsApp instance (even on one-girl plans) */}
      {!showGirls && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 border-t border-[#49303d]/60">
          <div>
            <label className="block text-[10px] text-[#bfb0b9] mb-0.5">Girl / Stage Name</label>
            <input
              value={form.model_name}
              onChange={(e) => setForm({ ...form, model_name: e.target.value })}
              placeholder="e.g. Sophia"
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-[10px] text-[#bfb0b9] mb-0.5">Assigned SIM Number</label>
            <input
              value={lineNumber}
              onChange={(e) => setLineNumber(e.target.value)}
              placeholder="+447..."
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-[10px] text-[#bfb0b9] mb-0.5">WhatsApp Instance</label>
            <input
              value={whatsappInstance}
              onChange={(e) => setWhatsappInstance(e.target.value)}
              placeholder="e.g. graziela-wa"
              className={inputClass}
            />
            <p className="mt-0.5 text-[9px] text-[#8f7d87]">Must match Evolution instance name exactly</p>
          </div>
        </div>
      )}

      {loadError ? (
        <div className="rounded-xl border border-[#49303d] bg-[#161016] px-3 py-2 flex items-center justify-between gap-2">
          <p className="text-[11px] text-[#bfb0b9] min-w-0">{loadError}</p>
          <button
            type="button"
            onClick={() => {
              bootedForClientRef.current = null;
              setLoadError('');
              setProfileLoaded(false);
              const gen = ++loadGenRef.current;
              const request = clientId
                ? getClientProfiles(clientId, { timeout: 15000 })
                : getAgencyProfiles({ timeout: 15000 });
              request
                .then((res) => {
                  if (loadGenRef.current !== gen) return;
                  cacheSetupProfiles(clientId, res);
                  applySetupPayload(res, initialProfileId);
                  bootedForClientRef.current = clientId == null ? 'self' : String(clientId);
                  setLoadError('');
                })
                .catch((err) => {
                  if (loadGenRef.current !== gen) return;
                  const timedOut = err?.code === 'ECONNABORTED' || /timeout/i.test(err?.message || '');
                  setLoadError(
                    timedOut
                      ? 'Saved setup took too long. Tap Retry.'
                      : (err?.response?.data?.detail || err?.message || 'Could not load saved setup')
                  );
                })
                .finally(() => {
                  if (loadGenRef.current === gen) setProfileLoaded(true);
                });
            }}
            className="shrink-0 text-[11px] font-semibold px-2.5 py-1 rounded-lg border border-[#ed87a5] text-[#ed87a5]"
          >
            Retry
          </button>
        </div>
      ) : null}

      {/* Step Progress Pills */}
      <div className="flex items-center gap-1.5">
        {c.steps.map((st, idx) => (
          <button
            key={`step-${idx}`}
            type="button"
            onClick={() => goToStep(idx)}
            className={`flex-1 h-1.5 rounded-full transition ${
              idx === step ? 'bg-[#ed87a5]' : idx < step ? 'bg-[#a75b75]' : 'bg-[#33202c]'
            }`}
            aria-label={`${c.stepOf} ${idx + 1}`}
          />
        ))}
      </div>

      {/* Active Step Card */}
      <div
        ref={stepCardRef}
        className="bg-[#100a0e]/60 border border-[#49303d] rounded-2xl p-4 space-y-3"
      >
        <div>
          <span className="text-[10px] uppercase tracking-widest text-[#ed87a5] font-semibold">
            {c.stepOf} {step + 1} / {c.steps.length}
          </span>
          <h4 className="font-bold text-sm text-[#fff5f7]">{currentStep.title}</h4>
        </div>

        {/* Step 1: Rates */}
        {step === 0 && (
          <div className="space-y-3">
            <div className={`grid grid-cols-2 sm:grid-cols-4 gap-2 ${!profileLoaded ? 'opacity-70' : ''}`}>
              <div>
                <label className="block text-[11px] text-[#bfb0b9] mb-1">{currentStep.rate15}</label>
                <input
                  value={form.rate_15}
                  onChange={(e) => setForm({ ...form, rate_15: e.target.value })}
                  placeholder="e.g. 60"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#bfb0b9] mb-1">{currentStep.rate30}</label>
                <input
                  value={form.rate_30}
                  onChange={(e) => setForm({ ...form, rate_30: e.target.value })}
                  placeholder="e.g. 80"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#bfb0b9] mb-1">{currentStep.rate60}</label>
                <input
                  value={form.rate_60}
                  onChange={(e) => setForm({ ...form, rate_60: e.target.value })}
                  placeholder="e.g. 130"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#bfb0b9] mb-1">{currentStep.rateOvernight}</label>
                <input
                  value={form.rate_overnight}
                  onChange={(e) => setForm({ ...form, rate_overnight: e.target.value })}
                  placeholder="optional"
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-[#bfb0b9] mb-1.5">{currentStep.discounts}</label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {(currentStep.discountPresets || []).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setForm({ ...form, discounts: preset })}
                    className={`px-2.5 py-1 rounded-full text-[11px] border transition ${
                      form.discounts === preset
                        ? 'bg-[#351e2b] border-[#ed87a5] text-[#fff5f7]'
                        : 'bg-[#241722] border-[#49303d] text-[#bfb0b9]'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <input
                value={form.discounts}
                onChange={(e) => setForm({ ...form, discounts: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>
        )}

        {/* Step 2: Road / Postcode, Door & Arrival */}
        {step === 1 && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-[#bfb0b9] mb-1">{currentStep.roadPostcode}</label>
                <input
                  value={form.road_postcode}
                  onChange={(e) => setForm({ ...form, road_postcode: e.target.value })}
                  placeholder="Baker Street, NW1 6XE"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#bfb0b9] mb-1">{currentStep.door}</label>
                <input
                  value={form.door_number}
                  onChange={(e) => setForm({ ...form, door_number: e.target.value })}
                  placeholder="Door 5"
                  className={inputClass}
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] text-[#bfb0b9] mb-1">{currentStep.alertPhone}</label>
              <input
                value={form.alert_phone}
                onChange={(e) => setForm({ ...form, alert_phone: e.target.value })}
                placeholder="+447..."
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#bfb0b9] mb-1">{currentStep.hoursTitle}</label>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="block text-[10px] text-[#8f7d87] mb-1">{currentStep.hoursStart}</span>
                  <input
                    type="time"
                    value={form.work_start || ''}
                    onChange={(e) => setForm({ ...form, work_start: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <span className="block text-[10px] text-[#8f7d87] mb-1">{currentStep.hoursFinish}</span>
                  <input
                    type="time"
                    value={form.work_finish || ''}
                    onChange={(e) => setForm({ ...form, work_finish: e.target.value })}
                    className={inputClass}
                  />
                </div>
              </div>
              <p className="text-[10px] text-[#8f7d87] mt-1.5">{currentStep.hoursHint}</p>
            </div>
            <div>
              <label className="block text-[11px] text-[#bfb0b9] mb-1.5">{currentStep.arrival}</label>
              <div className="flex flex-col gap-1.5 mb-2">
                {(currentStep.arrivalPresets || []).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setForm({ ...form, arrival_note: preset })}
                    className={`text-left px-3 py-2 rounded-xl text-[11px] border transition ${
                      form.arrival_note === preset
                        ? 'bg-[#351e2b] border-[#ed87a5] text-[#fff5f7]'
                        : 'bg-[#241722] border-[#49303d] text-[#bfb0b9]'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                value={form.arrival_note}
                onChange={(e) => setForm({ ...form, arrival_note: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>
        )}

        {/* Step 3: Services, Extras & Boundaries */}
        {step === 2 && (
          <div className="space-y-3">
            <div>
              <label className="block text-[11px] text-[#bfb0b9] mb-1.5">{currentStep.servicesLabel}</label>
              <div className="flex flex-wrap gap-1.5">
                {SERVICE_OPTIONS.map((srv) => {
                  const active = formServices.includes(srv);
                  return (
                    <button
                      key={srv}
                      type="button"
                      onClick={() => toggleService(srv)}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                        active
                          ? 'bg-[#351e2b] border-[#ed87a5] text-[#fff5f7]'
                          : 'bg-[#241722] border-[#49303d] text-[#bfb0b9]'
                      }`}
                    >
                      {active ? '✓ ' : ''}{srv}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-[#bfb0b9] mb-1.5">{currentStep.extrasLabel}</label>
              {currentStep.extrasHint ? (
                <p className="text-[10px] text-[#8f7a86] mb-1.5">{currentStep.extrasHint}</p>
              ) : null}
              <div className="space-y-1.5">
                {EXTRAS_OPTIONS.map((item) => {
                  const active = formExtraNames.includes(item);
                  const row = formExtras.find((e) => e.name === item);
                  return (
                    <div
                      key={item}
                      className={`flex items-center gap-2 rounded-xl border px-2 py-1.5 ${
                        active
                          ? 'bg-[#351e2b] border-[#ed87a5]'
                          : 'bg-[#241722] border-[#49303d]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleExtra(item)}
                        className={`flex-1 min-w-0 text-left text-xs font-medium ${
                          active ? 'text-[#fff5f7]' : 'text-[#bfb0b9]'
                        }`}
                      >
                        {active ? '✓ ' : ''}{item}
                      </button>
                      <span className="text-[10px] text-[#8f7d87] shrink-0">{currentStep.extrasPrice || '£'}</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        disabled={!active}
                        value={active ? (row?.price || '') : ''}
                        onChange={(e) => setExtraPrice(item, e.target.value)}
                        placeholder="e.g. 50"
                        className="w-[4.5rem] shrink-0 bg-[#1c131c] border border-[#49303d] rounded-lg px-2 py-1 text-xs text-[#fff5f7] focus:outline-none focus:border-[#ed87a5] disabled:opacity-40"
                      />
                    </div>
                  );
                })}
                {formExtras
                  .filter((e) => !EXTRAS_OPTIONS.includes(e.name))
                  .map((row) => (
                    <div
                      key={row.name}
                      className="flex items-center gap-2 rounded-xl border border-[#ed87a5] bg-[#351e2b] px-2 py-1.5"
                    >
                      <button
                        type="button"
                        onClick={() => toggleExtra(row.name)}
                        className="flex-1 min-w-0 text-left text-xs font-medium text-[#fff5f7]"
                      >
                        ✓ {row.name}
                      </button>
                      <span className="text-[10px] text-[#8f7d87] shrink-0">{currentStep.extrasPrice || '£'}</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={row.price || ''}
                        onChange={(e) => setExtraPrice(row.name, e.target.value)}
                        placeholder="e.g. 50"
                        className="w-[4.5rem] shrink-0 bg-[#1c131c] border border-[#49303d] rounded-lg px-2 py-1 text-xs text-[#fff5f7] focus:outline-none focus:border-[#ed87a5]"
                      />
                    </div>
                  ))}
              </div>
              <div className="flex items-center gap-2 mt-2">
                <input
                  type="text"
                  value={customExtraName}
                  onChange={(e) => setCustomExtraName(e.target.value)}
                  placeholder={currentStep.extrasCustomName || 'Custom extra name'}
                  className={`${inputClass} flex-1 min-w-0`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomExtra();
                    }
                  }}
                />
                <span className="text-[10px] text-[#8f7d87] shrink-0">{currentStep.extrasPrice || '£'}</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={customExtraPrice}
                  onChange={(e) => setCustomExtraPrice(e.target.value)}
                  placeholder={currentStep.extrasCustomPrice || 'Price'}
                  className="w-[4.5rem] shrink-0 bg-[#1c131c] border border-[#49303d] rounded-xl px-2 py-2 text-xs text-[#fff5f7] focus:outline-none focus:border-[#ed87a5]"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomExtra();
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={addCustomExtra}
                  className="shrink-0 px-2.5 py-2 rounded-xl border border-[#ed87a5] text-[11px] font-semibold text-[#ed87a5]"
                >
                  {currentStep.extrasAdd || 'Add'}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-[#bfb0b9] mb-1.5">{currentStep.boundariesLabel}</label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {(currentStep.boundaryPresets || []).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        boundaries: prev.boundaries?.includes(preset)
                          ? prev.boundaries
                          : prev.boundaries
                          ? `${prev.boundaries}, ${preset}`
                          : preset,
                      }))
                    }
                    className="px-2.5 py-1 rounded-full text-[11px] bg-[#241722] border border-[#49303d] text-[#bfb0b9] hover:border-[#ed87a5]"
                  >
                    + {preset}
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                value={form.boundaries}
                onChange={(e) => setForm({ ...form, boundaries: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>
        )}

        {/* Step 4: Style, Sign-off & Personal Knowledge Base */}
        {step === 3 && (
          <div className="space-y-3">
            <div className="space-y-2">
              {(currentStep.styles || []).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setForm({ ...form, style: st.id })}
                  className={`w-full text-left p-3 rounded-xl border transition ${
                    form.style === st.id
                      ? 'bg-[#351e2b] border-[#ed87a5]'
                      : 'bg-[#241722] border-[#49303d] hover:border-[#a75b75]'
                  }`}
                >
                  <div className="text-xs font-bold text-[#fff5f7]">{st.label}</div>
                  <div className="text-[11px] text-[#bfb0b9] mt-0.5">{st.example}</div>
                </button>
              ))}
            </div>

            <div>
              <label className="block text-[11px] text-[#bfb0b9] mb-1.5">{currentStep.signoffLabel}</label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {(currentStep.signoffPresets || []).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setForm({ ...form, signoff: preset })}
                    className={`px-2.5 py-1 rounded-full text-[11px] border transition ${
                      form.signoff === preset
                        ? 'bg-[#351e2b] border-[#ed87a5] text-[#fff5f7]'
                        : 'bg-[#241722] border-[#49303d] text-[#bfb0b9]'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <input
                value={form.signoff}
                onChange={(e) => setForm({ ...form, signoff: e.target.value })}
                className={inputClass}
              />
            </div>

            <div className="space-y-2">
              <div>
                <label className="block text-[11px] text-[#bfb0b9] mb-1.5">{currentStep.nationalityLabel}</label>
                {currentStep.nationalityHint ? (
                  <p className="text-[10px] text-[#8f7a86] mb-1.5">{currentStep.nationalityHint}</p>
                ) : null}
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {(currentStep.nationalityPresets || []).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setForm({ ...form, nationality: preset })}
                      className={`px-2.5 py-1 rounded-full text-[11px] border transition ${
                        (form.nationality || '').toLowerCase() === preset.toLowerCase()
                          ? 'bg-[#351e2b] border-[#ed87a5] text-[#fff5f7]'
                          : 'bg-[#241722] border-[#49303d] text-[#bfb0b9]'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <input
                  value={form.nationality || ''}
                  onChange={(e) => setForm({ ...form, nationality: e.target.value })}
                  placeholder={currentStep.nationalityPlaceholder}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#bfb0b9] mb-1.5">{currentStep.generalDetailsLabel}</label>
                <input
                  value={form.general_details || ''}
                  onChange={(e) => setForm({ ...form, general_details: e.target.value })}
                  placeholder={currentStep.generalDetailsPlaceholder}
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-[#bfb0b9] mb-1.5">{currentStep.aboutLabel}</label>
              <textarea
                rows={3}
                value={form.about_me}
                onChange={(e) => setForm({ ...form, about_me: e.target.value })}
                placeholder={currentStep.aboutPlaceholder}
                className={inputClass}
              />
            </div>
          </div>
        )}

        {/* Step 5: Building Entrance Video (How to arrive) */}
        {step === 4 && (
          <div className="space-y-3">
            <p className="text-xs text-[#bfb0b9]">{currentStep.optionalNote}</p>

            <input
              ref={entranceVideoInputRef}
              type="file"
              accept="video/mp4,video/quicktime,video/webm,video/mov"
              onChange={(e) => handleVideoUpload(e, 'entrance_video_url', setUploadingEntranceVideo, entranceVideoInputRef)}
              className="hidden"
            />

            {form.entrance_video_url ? (
              <div className="relative rounded-xl overflow-hidden border border-[#49303d] bg-[#1c131c]">
                <video
                  src={form.entrance_video_url}
                  controls
                  playsInline
                  className="w-full max-h-52 object-contain bg-black"
                />
                <button
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, entrance_video_url: '' }))}
                  className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/75 text-white flex items-center justify-center hover:bg-rose-600"
                  aria-label="Remove entrance video"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={uploadingEntranceVideo}
                onClick={() => entranceVideoInputRef.current?.click()}
                className="w-full py-8 rounded-xl border border-dashed border-[#a75b75] bg-[#241722] hover:border-[#ed87a5] flex flex-col items-center justify-center gap-2 text-xs text-[#f5a9bf] transition"
              >
                {uploadingEntranceVideo ? (
                  <Loader2 className="w-6 h-6 animate-spin text-[#ed87a5]" />
                ) : (
                  <Video className="w-6 h-6 text-[#ed87a5]" />
                )}
                <span>{uploadingEntranceVideo ? currentStep.uploading : currentStep.addVideo}</span>
              </button>
            )}
          </div>
        )}

        {/* Step 6: Photos & Video (Optional) */}
        {step === 5 && (
          <div className="space-y-4">
            <p className="text-xs text-[#bfb0b9]">{currentStep.optionalNote}</p>

            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handlePhotoUpload}
              className="hidden"
            />

            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {(form.photo_urls || []).map((url, idx) => (
                <div key={idx} className="relative aspect-square rounded-xl overflow-hidden border border-[#49303d] bg-[#1c131c]">
                  <img src={url} alt={`Photo ${idx + 1}`} className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        photo_urls: prev.photo_urls.filter((_, i) => i !== idx),
                      }))
                    }
                    className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-rose-600"
                    aria-label="Remove photo"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}

              {(form.photo_urls || []).length < 5 && (
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => photoInputRef.current?.click()}
                  className="aspect-square rounded-xl border border-dashed border-[#a75b75] bg-[#241722] hover:border-[#ed87a5] flex flex-col items-center justify-center gap-1 text-[11px] text-[#f5a9bf] p-2 transition"
                >
                  {uploadingPhoto ? (
                    <Loader2 className="w-5 h-5 animate-spin text-[#ed87a5]" />
                  ) : (
                    <Camera className="w-5 h-5 text-[#ed87a5]" />
                  )}
                  <span className="text-center leading-tight">
                    {uploadingPhoto ? currentStep.uploading : currentStep.addPhotos}
                  </span>
                </button>
              )}
            </div>

            <input
              ref={escortVideoInputRef}
              type="file"
              accept="video/mp4,video/quicktime,video/webm,video/mov"
              onChange={(e) => handleVideoUpload(e, 'escort_video_url', setUploadingEscortVideo, escortVideoInputRef)}
              className="hidden"
            />

            {form.escort_video_url ? (
              <div className="relative rounded-xl overflow-hidden border border-[#49303d] bg-[#1c131c]">
                <video
                  src={form.escort_video_url}
                  controls
                  playsInline
                  className="w-full max-h-48 object-contain bg-black"
                />
                <button
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, escort_video_url: '' }))}
                  className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/75 text-white flex items-center justify-center hover:bg-rose-600"
                  aria-label="Remove profile video"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={uploadingEscortVideo}
                onClick={() => escortVideoInputRef.current?.click()}
                className="w-full py-4 rounded-xl border border-dashed border-[#a75b75] bg-[#241722] hover:border-[#ed87a5] flex items-center justify-center gap-2 text-xs text-[#f5a9bf] transition"
              >
                {uploadingEscortVideo ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#ed87a5]" />
                ) : (
                  <Video className="w-4 h-4 text-[#ed87a5]" />
                )}
                <span>{uploadingEscortVideo ? currentStep.uploading : currentStep.addVideo}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Footer Navigation — above bottom tab bar, no scroll hijack */}
      <div className="relative z-30 pt-1 pb-2">
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#49303d] bg-[#161016] px-2 py-2">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => goToStep(Math.max(0, step - 1))}
            className="px-4 py-2.5 rounded-xl bg-[#241722] border border-[#49303d] disabled:opacity-40 text-xs font-semibold text-[#fff5f7] flex items-center gap-1"
          >
            <ChevronLeft className="w-4 h-4" />
            {c.back}
          </button>

          {step < c.steps.length - 1 ? (
            <button
              type="button"
              onClick={() => goToStep(Math.min(c.steps.length - 1, step + 1))}
              className="hc-primary px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1"
            >
              {c.next}
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={saving || (!profileLoaded && !wizardHasRates(form))}
              onClick={handleSave}
              className="hc-primary px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              <span>{c.save}</span>
            </button>
          )}
        </div>
      </div>

      {savedMsg && (
        <div className="text-xs font-semibold text-emerald-300 bg-emerald-950/50 border border-emerald-700/50 rounded-xl px-3 py-2 flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#ed87a5]" />
          <span>{c.saved}</span>
        </div>
      )}

      {showDone && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#100a0e]/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border border-[#e7b4c6] bg-[#120d10] px-6 py-8 text-center shadow-[0_30px_80px_-24px_rgba(0,0,0,0.65)]">
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-[#e7b4c6]/15">
              <CheckCircle className="h-8 w-8 text-[#e7b4c6]" />
            </div>
            <h2 className="hc-serif text-2xl font-semibold text-[#f6f1f3]">Congratulations</h2>
            <p className="mt-2 text-sm text-[#c4b3bc]">You are all set up.</p>
            <button
              type="button"
              onClick={() => {
                setShowDone(false);
                if (pendingSave) onSaved(pendingSave);
              }}
              className="mt-6 w-full rounded-2xl bg-[#e7b4c6] px-4 py-3.5 text-sm font-semibold text-[#2a1520] transition hover:bg-[#f0c4d2]"
            >
              Continue
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
