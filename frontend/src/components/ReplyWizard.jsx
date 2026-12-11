import React, { useState, useEffect, useRef } from 'react';
import {
  Volume2, Mic, MicOff, Check, Sparkles, ChevronRight, ChevronLeft, Loader2, Camera, X
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { getReplyWizard, saveReplyWizard, parseVoiceWizard, uploadPhoto } from '../services/api';

const WIZARD_COPY = {
  en: {
    speechLang: 'en-GB',
    title: 'Voice & Guided Reply Setup',
    subtitle: 'Tap the speaker to listen, or tap the mic to answer by voice.',
    listen: 'Listen',
    autoRead: 'Auto-read',
    speakAll: 'Tap & Speak Everything',
    speakStep: 'Speak Answer',
    listening: 'Listening… speak now',
    processing: 'Understanding your voice…',
    micUnsupported: 'Voice input is not supported in this browser — you can tap the options or type below.',
    stepOf: 'Step',
    next: 'Next',
    back: 'Back',
    save: 'Save My Replies',
    saved: 'Saved! Your AI replies are ready.',
    steps: [
      {
        title: 'What are your rates?',
        spoken: 'Step 1. What are your rates for 30 minutes and 1 hour, and do you allow discounts?',
        rate30: '30 mins rate',
        rate60: '1 hour rate',
        rateOvernight: 'Overnight (optional)',
        discounts: 'Discounts rule',
        discountPresets: ['No discounts', 'Only in person for 1h+', 'Regulars only'],
      },
      {
        title: 'Where & how do clients arrive?',
        spoken: 'Step 2. What is your door or flat number, and what should clients do when they arrive outside?',
        door: 'Door / Flat number',
        alertPhone: 'My real phone (for booking SMS alerts)',
        arrival: 'Arrival instructions',
        arrivalPresets: [
          'Message when in the street and buzz when at the door.',
          'Call or text when outside, I will buzz you in.',
          'Wait at the corner and text me for the door number.',
        ],
      },
      {
        title: 'Services & boundaries',
        spoken: 'Step 3. Tap the services you offer and tell me any hard limits or boundaries.',
        servicesLabel: 'Tap what you offer',
        boundariesLabel: 'Your boundaries / limits',
        boundaryPresets: ['Protected only', 'No bareback', 'No rush / respectful only', 'Deposit for outcalls'],
      },
      {
        title: 'How do you like to text?',
        spoken: 'Step 4. Choose how your texts should sound and how you sign off.',
        styles: [
          { id: 'flirty', label: 'Flirty & Warm', example: '"Yes babe I’m free! thanks babe x"' },
          { id: 'direct', label: 'Short & Direct', example: '"Yes I’m free at 7pm. Door 5 x"' },
          { id: 'polite', label: 'Polite & Discreet', example: '"Hello, I am available then. Thank you x"' },
        ],
        signoffLabel: 'Sign-off',
        signoffPresets: ['thanks babe x', 'x', 'xx', 'babe x'],
        aboutLabel: 'About me & my vibe (AI knowledge base)',
        aboutPlaceholder: 'Tap & speak a few words about yourself, your look, languages, or hours…',
      },
      {
        title: 'Add photos (Optional)',
        spoken: 'Step 5. If you want, tap to add up to 5 photos for clients. This is completely optional.',
        optionalNote: 'Totally optional — skip or tap to add up to 5 photos.',
        addPhotos: 'Tap to add photos',
        uploading: 'Uploading…',
      },
    ],
  },
  es: {
    speechLang: 'es-419',
    title: 'Configuración por Voz y Guía',
    subtitle: 'Toca el altavoz para escuchar, o toca el micrófono para responder hablando.',
    listen: 'Escuchar',
    autoRead: 'Leer solo',
    speakAll: 'Toca y Habla Todo',
    speakStep: 'Responder por Voz',
    listening: 'Escuchando… habla ahora',
    processing: 'Entendiendo tu voz…',
    micUnsupported: 'Tu navegador no soporta voz — puedes tocar las opciones o escribir abajo.',
    stepOf: 'Paso',
    next: 'Siguiente',
    back: 'Atrás',
    save: 'Guardar Mis Respuestas',
    saved: '¡Guardado! Tu asistente IA ya está listo.',
    steps: [
      {
        title: '¿Cuáles son tus tarifas?',
        spoken: 'Paso 1. ¿Cuánto cobras por 30 minutos y por 1 hora, y haces descuentos?',
        rate30: 'Tarifa 30 min',
        rate60: 'Tarifa 1 hora',
        rateOvernight: 'Noche completa (opcional)',
        discounts: 'Regla de descuentos',
        discountPresets: ['Sin descuentos', 'Solo en persona para 1h+', 'Solo clientes habituales'],
      },
      {
        title: '¿Cómo llegan los clientes?',
        spoken: 'Paso 2. ¿Cuál es tu número de puerta o piso, y qué debe hacer el cliente al llegar?',
        door: 'Puerta / Piso',
        alertPhone: 'Mi teléfono real (alertas de reservas por SMS)',
        arrival: 'Instrucciones de llegada',
        arrivalPresets: [
          'Escríbeme cuando estés en la calle y toca el timbre al llegar.',
          'Avísame cuando estés afuera y te abro.',
          'Espera en la esquina y escríbeme para darte la puerta.',
        ],
      },
      {
        title: 'Servicios y límites',
        spoken: 'Paso 3. Toca los servicios que ofreces y dime tus límites.',
        servicesLabel: 'Toca lo que ofreces',
        boundariesLabel: 'Tus límites',
        boundaryPresets: ['Siempre con protección', 'Sin natural', 'Trato respetuoso', 'Señal para salidas'],
      },
      {
        title: '¿Cómo te gusta escribir?',
        spoken: 'Paso 4. Elige el estilo de tus mensajes y cómo te despides.',
        styles: [
          { id: 'flirty', label: 'Cariñosa y Coqueta', example: '"¡Sí amor estoy libre! gracias amor x"' },
          { id: 'direct', label: 'Corta y Directa', example: '"Sí, libre a las 7pm. Puerta 5 x"' },
          { id: 'polite', label: 'Amable y Discreta', example: '"Hola, estoy disponible a esa hora. Gracias x"' },
        ],
        signoffLabel: 'Despedida',
        signoffPresets: ['gracias amor x', 'besos x', 'x', 'besitos x'],
        aboutLabel: 'Sobre mí y mi estilo (base de conocimiento IA)',
        aboutPlaceholder: 'Toca y di unas palabras sobre ti, tu físico, idiomas u horarios…',
      },
      {
        title: 'Añadir fotos (Opcional)',
        spoken: 'Paso 5. Si quieres, toca para subir hasta 5 fotos para tus clientes. Es totalmente opcional.',
        optionalNote: 'Totalmente opcional — puedes omitir o subir hasta 5 fotos.',
        addPhotos: 'Toca para subir fotos',
        uploading: 'Subiendo…',
      },
    ],
  },
  pt: {
    speechLang: 'pt-BR',
    title: 'Configuração por Voz e Guia',
    subtitle: 'Toque no alto-falante para ouvir, ou toque no microfone para responder falando.',
    listen: 'Ouvir',
    autoRead: 'Ler auto',
    speakAll: 'Toque e Fale Tudo',
    speakStep: 'Responder por Voz',
    listening: 'Ouvindo… pode falar',
    processing: 'Entendendo sua voz…',
    micUnsupported: 'Seu navegador não suporta voz — você pode tocar nas opções ou digitar abaixo.',
    stepOf: 'Passo',
    next: 'Próximo',
    back: 'Voltar',
    save: 'Salvar Minhas Respostas',
    saved: 'Salvo! Suas respostas automáticas estão prontas.',
    steps: [
      {
        title: 'Quais são seus valores?',
        spoken: 'Passo 1. Quanto você cobra por 30 minutos e por 1 hora, e você dá desconto?',
        rate30: 'Valor 30 min',
        rate60: 'Valor 1 hora',
        rateOvernight: 'Pernoite (opcional)',
        discounts: 'Regra de descontos',
        discountPresets: ['Sem descontos', 'Só pessoalmente acima de 1h', 'Só clientes fixos'],
      },
      {
        title: 'Como os clientes chegam?',
        spoken: 'Passo 2. Qual é o número da sua porta ou apartamento, e o que o cliente faz ao chegar?',
        door: 'Porta / Apartamento',
        alertPhone: 'Meu telefone real (alertas de reserva por SMS)',
        arrival: 'Instruções de chegada',
        arrivalPresets: [
          'Mande mensagem quando estiver na rua e toque o interfone.',
          'Avise quando chegar na porta que eu abro.',
          'Espere na esquina e me avise para passar o número.',
        ],
      },
      {
        title: 'Serviços e limites',
        spoken: 'Passo 3. Toque nos serviços que você faz e diga seus limites.',
        servicesLabel: 'Toque no que você oferece',
        boundariesLabel: 'Seus limites',
        boundaryPresets: ['Só com proteção', 'Sem natural', 'Sem pressa / só educados', 'Sinal para saída'],
      },
      {
        title: 'Como você gosta de responder?',
        spoken: 'Passo 4. Escolha o estilo das suas mensagens e sua assinatura.',
        styles: [
          { id: 'flirty', label: 'Carinhosa e Envolvente', example: '"Sim amor estou livre! obrigada amor x"' },
          { id: 'direct', label: 'Curta e Direta', example: '"Sim, livre às 19h. Porta 5 x"' },
          { id: 'polite', label: 'Educada e Discreta', example: '"Olá, estou disponível nesse horário. Obrigada x"' },
        ],
        signoffLabel: 'Assinatura',
        signoffPresets: ['obrigada amor x', 'beijos x', 'x', 'bjs x'],
        aboutLabel: 'Sobre mim e meu estilo (base de conhecimento IA)',
        aboutPlaceholder: 'Toque e fale um pouco sobre você, aparência, idiomas ou horários…',
      },
      {
        title: 'Adicionar fotos (Opcional)',
        spoken: 'Passo 5. Se quiser, toque para adicionar até 5 fotos para os clientes. É totalmente opcional.',
        optionalNote: 'Totalmente opcional — pode pular ou enviar até 5 fotos.',
        addPhotos: 'Toque para enviar fotos',
        uploading: 'Enviando…',
      },
    ],
  },
};

const SERVICE_OPTIONS = ['Incall', 'Outcall', 'GFE', 'OWO', 'Couples', 'Massage', 'Overnight', 'Dinner Date'];

export default function ReplyWizard({ modelName = '', onSaved = () => {}, compact = false }) {
  const { language, setLanguage } = useLanguage();
  const langKey = WIZARD_COPY[language] ? language : 'en';
  const c = WIZARD_COPY[langKey];

  const [step, setStep] = useState(0);
  const [autoRead, setAutoRead] = useState(false);
  const [tapToSpeak, setTapToSpeak] = useState(true);
  const [activeField, setActiveField] = useState(null);
  const [listeningMode, setListeningMode] = useState(null); // null | 'all' | 'step' | 'field'
  const [transcript, setTranscript] = useState('');
  const [parsingVoice, setParsingVoice] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [savedMsg, setSavedMsg] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const recognitionRef = useRef(null);
  const photoInputRef = useRef(null);

  const [form, setForm] = useState({
    model_name: modelName || 'Anna',
    rate_30: '£80',
    rate_60: '£130',
    rate_overnight: '',
    discounts: 'No discounts',
    door_number: 'Door 5',
    arrival_note: 'Message when in the street and buzz when at the door.',
    services: ['Incall', 'GFE', 'Massage'],
    boundaries: 'Protected only, respectful clients only.',
    style: 'flirty',
    signoff: 'thanks babe x',
    about_me: '',
    alert_phone: '',
    extra_notes: '',
    photo_urls: [],
  });

  useEffect(() => {
    getReplyWizard()
      .then((data) => {
        if (data) {
          setForm((prev) => ({
            ...prev,
            ...data,
            model_name: modelName || data.model_name || prev.model_name,
          }));
        }
      })
      .catch(() => {});
  }, [modelName]);

  const speakText = (text) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = c.speechLang;
    utter.rate = 0.96;
    window.speechSynthesis.speak(utter);
  };

  useEffect(() => {
    if (autoRead) {
      speakText(c.steps[step].spoken);
    }
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [step, langKey, autoRead]);

  const stopListening = () => {
    try {
      recognitionRef.current?.stop();
    } catch {}
    setListeningMode(null);
    setActiveField(null);
  };

  const startFieldListening = (fieldName) => {
    setVoiceError('');
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceError(c.micUnsupported);
      return;
    }

    if (listeningMode === 'field' && activeField === fieldName) {
      stopListening();
      return;
    }

    stopListening();

    const rec = new SpeechRec();
    rec.lang = c.speechLang;
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    recognitionRef.current = rec;
    setListeningMode('field');
    setActiveField(fieldName);

    rec.onresult = (event) => {
      let spoken = (event.results?.[0]?.[0]?.transcript || '').trim();
      setTranscript(spoken);
      setListeningMode(null);
      setActiveField(null);
      if (!spoken) return;

      // Format pure numbers in rate fields as £XX
      if (fieldName.startsWith('rate_')) {
        const onlyNum = spoken.match(/^\d{2,4}$/);
        if (onlyNum) spoken = `£${onlyNum[0]}`;
      }
      setForm((prev) => ({ ...prev, [fieldName]: spoken }));
    };

    rec.onerror = () => {
      setListeningMode(null);
      setActiveField(null);
    };
    rec.onend = () => {
      setListeningMode(null);
      setActiveField(null);
    };

    try {
      rec.start();
    } catch {
      setListeningMode(null);
      setActiveField(null);
    }
  };

  const handleFieldFocus = (fieldName) => {
    if (tapToSpeak) {
      startFieldListening(fieldName);
    }
  };

  const fieldClass = (fieldName) =>
    `w-full bg-[#1c131c] border rounded-xl px-3 py-2 text-xs text-[#fff5f7] focus:outline-none transition ${
      activeField === fieldName
        ? 'border-[#ed87a5] ring-2 ring-[#ed87a5]/40'
        : 'border-[#49303d] focus:border-[#ed87a5]'
    }`;

  const startListening = (mode) => {
    setVoiceError('');
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceError(c.micUnsupported);
      return;
    }

    if (listeningMode) {
      recognitionRef.current?.stop();
      setListeningMode(null);
      return;
    }

    const rec = new SpeechRec();
    rec.lang = c.speechLang;
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    recognitionRef.current = rec;
    setListeningMode(mode);

    rec.onresult = async (event) => {
      const spoken = event.results?.[0]?.[0]?.transcript || '';
      setTranscript(spoken);
      setListeningMode(null);
      if (!spoken.trim()) return;

      if (mode === 'all') {
        setParsingVoice(true);
        try {
          const res = await parseVoiceWizard(spoken, langKey, form.model_name);
          if (res?.extracted) {
            setForm((prev) => ({ ...prev, ...res.extracted }));
          }
        } catch {
          setForm((prev) => ({ ...prev, extra_notes: spoken }));
        } finally {
          setParsingVoice(false);
        }
      } else {
        // Apply directly to current step
        if (step === 0) {
          const nums = spoken.match(/\d{2,4}/g) || [];
          setForm((prev) => ({
            ...prev,
            rate_30: nums[0] ? `£${nums[0]}` : prev.rate_30,
            rate_60: nums[1] ? `£${nums[1]}` : prev.rate_60,
            discounts: /no discount|sin descuento|sem desconto/i.test(spoken) ? c.steps[0].discountPresets[0] : prev.discounts,
          }));
        } else if (step === 1) {
          setForm((prev) => ({ ...prev, arrival_note: spoken }));
        } else if (step === 2) {
          setForm((prev) => ({ ...prev, boundaries: spoken }));
        } else if (step === 3) {
          setForm((prev) => ({ ...prev, signoff: spoken }));
        }
      }
    };

    rec.onerror = () => {
      setListeningMode(null);
    };
    rec.onend = () => {
      setListeningMode(null);
    };

    rec.start();
  };

  const toggleService = (srv) => {
    setForm((prev) => {
      const exists = prev.services.includes(srv);
      return {
        ...prev,
        services: exists ? prev.services.filter((s) => s !== srv) : [...prev.services, srv],
      };
    });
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

  const handleSave = async () => {
    setSaving(true);
    setSavedMsg(false);
    try {
      const res = await saveReplyWizard(form);
      setSavedMsg(true);
      onSaved(res);
      setTimeout(() => setSavedMsg(false), 4000);
    } catch (err) {
      console.error('Error saving reply wizard:', err);
    } finally {
      setSaving(false);
    }
  };

  const currentStep = c.steps[step];

  return (
    <div className={`rounded-3xl border border-[#49303d] bg-[#1c131c]/90 ${compact ? 'p-4' : 'p-5 sm:p-6'} space-y-4`}>
      {/* Header + Voice Language Selector */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="hc-serif font-semibold text-lg text-[#fff5f7] flex items-center gap-2">
            <span className="text-[#ed87a5]">✦</span>
            <span>{c.title}</span>
          </h3>
          <p className="text-xs text-[#bfb0b9] mt-0.5">{c.subtitle}</p>
        </div>

        <div className="flex items-center gap-1.5">
          {[
            { code: 'en', label: '🇬🇧 EN' },
            { code: 'es', label: '🇪🇸 ES' },
            { code: 'pt', label: '🇧🇷 PT' },
          ].map((l) => (
            <button
              key={l.code}
              type="button"
              onClick={() => setLanguage(l.code)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${
                langKey === l.code
                  ? 'bg-[#351e2b] border-[#ed87a5] text-[#fff5f7]'
                  : 'bg-[#241722] border-[#49303d] text-[#bfb0b9] hover:text-[#fff5f7]'
              }`}
            >
              {l.label}
            </button>
          ))}
        </div>
      </div>

      {/* Quick "Speak Everything" + Speaker Auto-Read Bar */}
      <div className="flex flex-wrap items-center gap-2 bg-[#100a0e]/70 border border-[#49303d] rounded-2xl p-2.5">
        <button
          type="button"
          onClick={() => startListening('all')}
          className={`flex-1 min-w-[180px] flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition ${
            listeningMode === 'all'
              ? 'bg-rose-600 text-white animate-pulse'
              : 'hc-primary'
          }`}
        >
          {parsingVoice ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : listeningMode === 'all' ? (
            <MicOff className="w-4 h-4" />
          ) : (
            <Mic className="w-4 h-4" />
          )}
          <span>
            {parsingVoice ? c.processing : listeningMode === 'all' ? c.listening : c.speakAll}
          </span>
        </button>

        <button
          type="button"
          onClick={() => speakText(currentStep.spoken)}
          className="bg-[#241722] hover:border-[#ed87a5] border border-[#49303d] text-[#fff5f7] px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
        >
          <Volume2 className="w-4 h-4 text-[#ed87a5]" />
          <span>{c.listen}</span>
        </button>

        <button
          type="button"
          onClick={() => setTapToSpeak((v) => !v)}
          className={`px-3 py-2.5 rounded-xl text-xs font-semibold border transition flex items-center gap-1.5 ${
            tapToSpeak
              ? 'bg-[#351e2b] border-[#ed87a5] text-[#fff5f7]'
              : 'bg-[#241722] border-[#49303d] text-[#bfb0b9]'
          }`}
        >
          <Mic className="w-3.5 h-3.5 text-[#ed87a5]" />
          <span>{tapToSpeak ? 'Tap Box & Speak: ON' : 'Tap Box & Speak: OFF'}</span>
        </button>

        <button
          type="button"
          onClick={() => setAutoRead((v) => !v)}
          className={`px-3 py-2.5 rounded-xl text-xs font-semibold border transition ${
            autoRead
              ? 'bg-[#351e2b] border-[#ed87a5] text-[#ed87a5]'
              : 'bg-[#241722] border-[#49303d] text-[#bfb0b9]'
          }`}
        >
          🔊 {c.autoRead}
        </button>
      </div>

      {activeField && (
        <div className="text-xs font-semibold text-[#fff5f7] bg-[#351e2b] border border-[#ed87a5] rounded-xl px-3 py-2 flex items-center justify-between animate-pulse">
          <span className="flex items-center gap-2">
            <Mic className="w-3.5 h-3.5 text-[#ed87a5]" />
            {c.listening}
          </span>
          <button type="button" onClick={stopListening} className="text-[11px] underline text-[#f5a9bf]">
            Stop
          </button>
        </div>
      )}

      {transcript && (
        <div className="text-[11px] text-[#e0ced8] bg-[#2a202c] border border-[#49303d] rounded-xl px-3 py-2">
          “{transcript}”
        </div>
      )}

      {voiceError && (
        <div className="text-[11px] text-[#ffcbb4] bg-[#503325]/60 border border-[#805342] rounded-xl px-3 py-2">
          {voiceError}
        </div>
      )}

      {/* Step Progress Pills */}
      <div className="flex items-center gap-1.5">
        {c.steps.map((st, idx) => (
          <button
            key={st.title}
            type="button"
            onClick={() => setStep(idx)}
            className={`flex-1 h-1.5 rounded-full transition ${
              idx === step ? 'bg-[#ed87a5]' : idx < step ? 'bg-[#a75b75]' : 'bg-[#33202c]'
            }`}
            aria-label={`${c.stepOf} ${idx + 1}`}
          />
        ))}
      </div>

      {/* Active Step Card */}
      <div className="bg-[#100a0e]/60 border border-[#49303d] rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="text-[10px] uppercase tracking-widest text-[#ed87a5] font-semibold">
              {c.stepOf} {step + 1} / {c.steps.length}
            </span>
            <h4 className="font-bold text-sm text-[#fff5f7]">{currentStep.title}</h4>
          </div>

          <button
            type="button"
            onClick={() => startListening('step')}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border flex items-center gap-1.5 transition ${
              listeningMode === 'step'
                ? 'bg-rose-600 border-rose-400 text-white animate-pulse'
                : 'bg-[#351e2b] border-[#a75b75] text-[#f5a9bf] hover:border-[#ed87a5]'
            }`}
          >
            <Mic className="w-3.5 h-3.5" />
            <span>{listeningMode === 'step' ? c.listening : c.speakStep}</span>
          </button>
        </div>

        {/* Step 1: Rates */}
        {step === 0 && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] text-[#bfb0b9] mb-1">{currentStep.rate30}</label>
                <input
                  value={form.rate_30}
                  onFocus={() => handleFieldFocus('rate_30')}
                  onChange={(e) => setForm({ ...form, rate_30: e.target.value })}
                  className={fieldClass('rate_30')}
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#bfb0b9] mb-1">{currentStep.rate60}</label>
                <input
                  value={form.rate_60}
                  onFocus={() => handleFieldFocus('rate_60')}
                  onChange={(e) => setForm({ ...form, rate_60: e.target.value })}
                  className={fieldClass('rate_60')}
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#bfb0b9] mb-1">{currentStep.rateOvernight}</label>
                <input
                  value={form.rate_overnight}
                  onFocus={() => handleFieldFocus('rate_overnight')}
                  onChange={(e) => setForm({ ...form, rate_overnight: e.target.value })}
                  placeholder="£600"
                  className={fieldClass('rate_overnight')}
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-[#bfb0b9] mb-1.5">{currentStep.discounts}</label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {currentStep.discountPresets.map((preset) => (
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
                onFocus={() => handleFieldFocus('discounts')}
                onChange={(e) => setForm({ ...form, discounts: e.target.value })}
                className={fieldClass('discounts')}
              />
            </div>
          </div>
        )}

        {/* Step 2: Door & Arrival */}
        {step === 1 && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-[#bfb0b9] mb-1">{currentStep.door}</label>
                <input
                  value={form.door_number}
                  onFocus={() => handleFieldFocus('door_number')}
                  onChange={(e) => setForm({ ...form, door_number: e.target.value })}
                  placeholder="Door 5"
                  className={fieldClass('door_number')}
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#bfb0b9] mb-1">{currentStep.alertPhone}</label>
                <input
                  value={form.alert_phone}
                  onFocus={() => handleFieldFocus('alert_phone')}
                  onChange={(e) => setForm({ ...form, alert_phone: e.target.value })}
                  placeholder="+447..."
                  className={fieldClass('alert_phone')}
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] text-[#bfb0b9] mb-1.5">{currentStep.arrival}</label>
              <div className="flex flex-col gap-1.5 mb-2">
                {currentStep.arrivalPresets.map((preset) => (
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
                onFocus={() => handleFieldFocus('arrival_note')}
                onChange={(e) => setForm({ ...form, arrival_note: e.target.value })}
                className={fieldClass('arrival_note')}
              />
            </div>
          </div>
        )}

        {/* Step 3: Services & Boundaries */}
        {step === 2 && (
          <div className="space-y-3">
            <div>
              <label className="block text-[11px] text-[#bfb0b9] mb-1.5">{currentStep.servicesLabel}</label>
              <div className="flex flex-wrap gap-1.5">
                {SERVICE_OPTIONS.map((srv) => {
                  const active = form.services.includes(srv);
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
              <label className="block text-[11px] text-[#bfb0b9] mb-1.5">{currentStep.boundariesLabel}</label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {currentStep.boundaryPresets.map((preset) => (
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
                onFocus={() => handleFieldFocus('boundaries')}
                onChange={(e) => setForm({ ...form, boundaries: e.target.value })}
                className={fieldClass('boundaries')}
              />
            </div>
          </div>
        )}

        {/* Step 4: Style & Sign-off */}
        {step === 3 && (
          <div className="space-y-3">
            <div className="space-y-2">
              {currentStep.styles.map((st) => (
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
                {currentStep.signoffPresets.map((preset) => (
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
                onFocus={() => handleFieldFocus('signoff')}
                onChange={(e) => setForm({ ...form, signoff: e.target.value })}
                className={fieldClass('signoff')}
              />
            </div>

            <div>
              <label className="block text-[11px] text-[#bfb0b9] mb-1.5">{currentStep.aboutLabel}</label>
              <textarea
                rows={3}
                value={form.about_me}
                onFocus={() => handleFieldFocus('about_me')}
                onChange={(e) => setForm({ ...form, about_me: e.target.value })}
                placeholder={currentStep.aboutPlaceholder}
                className={fieldClass('about_me')}
              />
            </div>
          </div>
        )}

        {/* Step 5: Photos (Optional) */}
        {step === 4 && (
          <div className="space-y-3">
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
          </div>
        )}
      </div>

      {/* Footer Navigation */}
      <div className="flex items-center justify-between gap-2 pt-1">
        <button
          type="button"
          disabled={step === 0}
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          className="px-4 py-2.5 rounded-xl bg-[#241722] border border-[#49303d] disabled:opacity-40 text-xs font-semibold text-[#fff5f7] flex items-center gap-1"
        >
          <ChevronLeft className="w-4 h-4" />
          {c.back}
        </button>

        {step < c.steps.length - 1 ? (
          <button
            type="button"
            onClick={() => setStep((s) => Math.min(c.steps.length - 1, s + 1))}
            className="hc-primary px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1"
          >
            {c.next}
            <ChevronRight className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="hc-primary px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            <span>{c.save}</span>
          </button>
        )}
      </div>

      {savedMsg && (
        <div className="text-xs font-semibold text-emerald-300 bg-emerald-950/50 border border-emerald-700/50 rounded-xl px-3 py-2 flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#ed87a5]" />
          <span>{c.saved}</span>
        </div>
      )}
    </div>
  );
}
