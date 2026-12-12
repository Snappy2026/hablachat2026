import React, { useEffect, useRef, useState } from 'react';
import { Bell, Blocks, Hand, Moon, Phone, ShieldCheck, Sparkles, Image } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import BrandLogo from '../components/BrandLogo';

const COPY = {
  en: {
    signIn: 'Sign in',
    eyebrow: 'Your personal AI assistant',
    line1: 'Your AI never sleeps.',
    line2: 'But you can.',
    lead: 'Less stress. More freedom. More time for you.',
    body: 'Stop spending hours answering and translating messages. HablaChat helps manage your WhatsApp and SMS conversations around the clock, communicates in your style and respects your boundaries.',
    closer: 'Less time on your phone. More time for yourself.',
    cta: 'Get Started Today',
    footerTag: 'Bespoke AI conversation & Booking system.',
    legalLine: 'This platform is a booking system only and conforms to the relevant laws.',
    privacy: 'Privacy',
    terms: 'Terms',
    privacyBody: 'HablaChat keeps your account, your line, and the messages it handles so the assistant can reply for you.',
    termsBody: 'You stay in control of your replies, your number, and your bookings.',
    phoneEyebrow: 'Today',
    phoneTitle: 'Inbox',
    clientMsg: 'Are you free tonight?',
    replyMsg: 'Yes babe, what time works?',
    chips: ['Sends photos', 'Confirms the time', 'Replies in seconds', 'Your bookings'],
    featureHead: 'Feature',
    meansHead: 'What it means for you',
    features: [
      ['24/7 AI replies', 'Enjoy uninterrupted sleep'],
      ['Bespoke Industry Software', 'Shaped around the way you work'],
      ['Personalised AI', 'Messages reflect your communication style'],
      ['Approved media sharing', 'Less repetitive work'],
      ['Private notifications', 'No need to constantly check your phone'],
      ['Manual Override', 'You remain in control'],
      ['Dedicated UK number', 'Protect your personal number'],
    ],
  },
  es: {
    signIn: 'Entrar',
    eyebrow: 'Tu asistente de IA personal',
    line1: 'Tu IA nunca duerme.',
    line2: 'Tú sí puedes.',
    lead: 'Menos estrés. Más libertad. Más tiempo para ti.',
    body: 'Deja de pasar horas respondiendo y traduciendo mensajes. HablaChat ayuda a gestionar tus conversaciones de WhatsApp y SMS a todas horas, habla con tu estilo y respeta tus límites.',
    closer: 'Menos tiempo en el teléfono. Más tiempo para ti.',
    cta: 'Empieza hoy',
    footerTag: 'Sistema de conversación con IA y reservas a medida.',
    legalLine: 'Esta plataforma es solo un sistema de reservas y cumple las leyes aplicables.',
    privacy: 'Privacidad',
    terms: 'Términos',
    privacyBody: 'HablaChat guarda tu cuenta, tu línea y los mensajes que gestiona para que el asistente responda por ti.',
    termsBody: 'Tú sigues al mando de tus respuestas, tu número y tus reservas.',
    phoneEyebrow: 'Hoy',
    phoneTitle: 'Mensajes',
    clientMsg: '¿Estás libre esta noche?',
    replyMsg: 'Sí babe, ¿a qué hora?',
    chips: ['Envía fotos', 'Confirma la hora', 'Responde al momento', 'Tus reservas'],
    featureHead: 'Función',
    meansHead: 'Qué significa para ti',
    features: [
      ['Respuestas de IA 24/7', 'Duerme sin interrupciones'],
      ['Software a medida del sector', 'Hecho alrededor de tu forma de trabajar'],
      ['IA personalizada', 'Los mensajes reflejan tu forma de comunicarte'],
      ['Medios aprobados', 'Menos trabajo repetitivo'],
      ['Avisos privados', 'No tienes que mirar tu teléfono todo el tiempo'],
      ['Control manual', 'Tú sigues al mando'],
      ['Número UK dedicado', 'Protege tu número personal'],
    ],
  },
  pt: {
    signIn: 'Entrar',
    eyebrow: 'Sua assistente de IA pessoal',
    line1: 'Sua IA nunca dorme.',
    line2: 'Você pode.',
    lead: 'Menos estresse. Mais liberdade. Mais tempo para você.',
    body: 'Pare de passar horas respondendo e traduzindo mensagens. O HablaChat ajuda a gerenciar suas conversas de WhatsApp e SMS o tempo todo, fala no seu estilo e respeita seus limites.',
    closer: 'Menos tempo no celular. Mais tempo para você.',
    cta: 'Comece hoje',
    footerTag: 'Sistema de conversa com IA e reservas sob medida.',
    legalLine: 'Esta plataforma é apenas um sistema de reservas e está em conformidade com as leis aplicáveis.',
    privacy: 'Privacidade',
    terms: 'Termos',
    privacyBody: 'O HablaChat guarda sua conta, sua linha e as mensagens que gerencia para a assistente responder por você.',
    termsBody: 'Você continua no comando das suas respostas, do seu número e das suas reservas.',
    phoneEyebrow: 'Hoje',
    phoneTitle: 'Mensagens',
    clientMsg: 'Você está livre hoje?',
    replyMsg: 'Sim, que horas fica bom?',
    chips: ['Envia fotos', 'Confirma o horário', 'Responde na hora', 'Suas reservas'],
    featureHead: 'Recurso',
    meansHead: 'O que significa para você',
    features: [
      ['Respostas de IA 24/7', 'Durma sem interrupções'],
      ['Software sob medida do setor', 'Feito em torno do seu jeito de trabalhar'],
      ['IA personalizada', 'As mensagens refletem o seu jeito de falar'],
      ['Mídia aprovada', 'Menos trabalho repetitivo'],
      ['Avisos privados', 'Sem precisar olhar o seu celular o tempo todo'],
      ['Controle manual', 'Você continua no comando'],
      ['Número UK exclusivo', 'Protege o seu número pessoal'],
    ],
  },
  de: {
    signIn: 'Anmelden',
    eyebrow: 'Deine persönliche KI-Assistentin',
    line1: 'Deine KI schläft nie.',
    line2: 'Du schon.',
    lead: 'Weniger Stress. Mehr Freiheit. Mehr Zeit für dich.',
    body: 'Hör auf, Stunden mit Antworten und Übersetzen zu verbringen. HablaChat führt deine WhatsApp- und SMS-Gespräche rund um die Uhr, schreibt in deinem Stil und respektiert deine Grenzen.',
    closer: 'Weniger Zeit am Handy. Mehr Zeit für dich.',
    cta: 'Heute starten',
    footerTag: 'Maßgeschneidertes KI-Gesprächs- und Buchungssystem.',
    legalLine: 'Diese Plattform ist nur ein Buchungssystem und entspricht den geltenden Gesetzen.',
    privacy: 'Datenschutz',
    terms: 'AGB',
    privacyBody: 'HablaChat speichert dein Konto, deine Leitung und die Nachrichten, die es führt, damit die Assistentin für dich antwortet.',
    termsBody: 'Du behältst die Kontrolle über deine Antworten, deine Nummer und deine Buchungen.',
    phoneEyebrow: 'Heute',
    phoneTitle: 'Posteingang',
    clientMsg: 'Hast du heute Zeit?',
    replyMsg: 'Ja, welche Uhrzeit passt?',
    chips: ['Schickt Fotos', 'Bestätigt die Zeit', 'Antwortet sofort', 'Deine Buchungen'],
    featureHead: 'Funktion',
    meansHead: 'Was es für dich bedeutet',
    features: [
      ['KI-Antworten rund um die Uhr', 'Ungestört schlafen'],
      ['Branchensoftware nach Maß', 'Gebaut um deine Art zu arbeiten'],
      ['Personalisierte KI', 'Nachrichten in deinem Stil'],
      ['Freigegebene Medien', 'Weniger Wiederholung'],
      ['Private Benachrichtigungen', 'Nicht ständig auf dein Handy schauen'],
      ['Manueller Eingriff', 'Du behältst die Kontrolle'],
      ['Eigene britische Nummer', 'Schützt deine private Nummer'],
    ],
  },
  fr: {
    signIn: 'Connexion',
    eyebrow: 'Ton assistante IA personnelle',
    line1: 'Ton IA ne dort jamais.',
    line2: 'Toi, tu peux.',
    lead: 'Moins de stress. Plus de liberté. Plus de temps pour toi.',
    body: 'Arrête de passer des heures à répondre et à traduire. HablaChat gère tes conversations WhatsApp et SMS à toute heure, écrit dans ton style et respecte tes limites.',
    closer: 'Moins de temps sur ton téléphone. Plus de temps pour toi.',
    cta: "Commence aujourd'hui",
    footerTag: 'Système de conversation IA et de réservation sur mesure.',
    legalLine: 'Cette plateforme est uniquement un système de réservation et respecte les lois applicables.',
    privacy: 'Confidentialité',
    terms: 'Conditions',
    privacyBody: 'HablaChat conserve ton compte, ta ligne et les messages qu’il gère pour que l’assistante réponde à ta place.',
    termsBody: 'Tu gardes le contrôle de tes réponses, de ton numéro et de tes réservations.',
    phoneEyebrow: "Aujourd'hui",
    phoneTitle: 'Messages',
    clientMsg: 'Tu es libre ce soir ?',
    replyMsg: 'Oui, quelle heure te va ?',
    chips: ['Envoie des photos', "Confirme l'heure", 'Répond tout de suite', 'Tes réservations'],
    featureHead: 'Fonction',
    meansHead: 'Ce que ça change pour toi',
    features: [
      ['Réponses IA 24h/24', 'Dormir sans interruption'],
      ['Logiciel métier sur mesure', 'Conçu autour de ta façon de travailler'],
      ['IA personnalisée', "Les messages reflètent ta façon d'écrire"],
      ['Médias approuvés', 'Moins de travail répétitif'],
      ['Notifications privées', 'Plus besoin de surveiller ton téléphone'],
      ['Contrôle manuel', 'Tu gardes le contrôle'],
      ['Numéro britannique dédié', 'Protège ton numéro personnel'],
    ],
  },
  it: {
    signIn: 'Accedi',
    eyebrow: 'La tua assistente IA personale',
    line1: 'La tua IA non dorme mai.',
    line2: 'Tu puoi.',
    lead: 'Meno stress. Più libertà. Più tempo per te.',
    body: 'Smetti di passare ore a rispondere e a tradurre. HablaChat gestisce le tue conversazioni WhatsApp e SMS a tutte le ore, scrive nel tuo stile e rispetta i tuoi limiti.',
    closer: 'Meno tempo al telefono. Più tempo per te.',
    cta: 'Inizia oggi',
    footerTag: 'Sistema di conversazione IA e prenotazione su misura.',
    legalLine: 'Questa piattaforma è solo un sistema di prenotazione ed è conforme alle leggi applicabili.',
    privacy: 'Privacy',
    terms: 'Termini',
    privacyBody: 'HablaChat conserva il tuo account, la tua linea e i messaggi che gestisce così l’assistente risponde per te.',
    termsBody: 'Resti tu a decidere sulle risposte, sul numero e sulle prenotazioni.',
    phoneEyebrow: 'Oggi',
    phoneTitle: 'Messaggi',
    clientMsg: 'Sei libera stasera?',
    replyMsg: 'Sì, a che ora ti va?',
    chips: ['Invia foto', "Conferma l'orario", 'Risponde subito', 'Le tue prenotazioni'],
    featureHead: 'Funzione',
    meansHead: 'Cosa significa per te',
    features: [
      ['Risposte IA 24 ore su 24', 'Dormire senza interruzioni'],
      ['Software su misura per il settore', 'Fatto intorno al tuo modo di lavorare'],
      ['IA personalizzata', 'I messaggi riflettono il tuo modo di scrivere'],
      ['Media approvati', 'Meno lavoro ripetitivo'],
      ['Notifiche private', 'Non devi controllare il telefono di continuo'],
      ['Controllo manuale', 'Resti tu a decidere'],
      ['Numero UK dedicato', 'Protegge il tuo numero personale'],
    ],
  },
};

const CHIP_SPOTS = [
  'left-2 top-[8%] sm:left-[10%]',
  'right-2 top-[22%] sm:right-[10%]',
  'left-2 top-[48%] sm:left-[6%]',
  'right-2 bottom-[12%] sm:right-[8%]',
];

function PhoneStage({ copy }) {
  const stageRef = useRef(null);

  useEffect(() => {
    const node = stageRef.current;
    if (!node) return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) node.classList.add('is-in');
      },
      { threshold: 0.35 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <section className="relative overflow-hidden px-3 pb-24 pt-4 sm:px-8">
      <div ref={stageRef} className="hc-phone-stage relative mx-auto h-[560px] w-full max-w-3xl sm:h-[620px]">
        {copy.chips.map((label, index) => (
          <div
            key={label}
            className={`hc-chip absolute z-20 flex items-center gap-2 rounded-2xl border border-white/10 bg-[#1a1218]/80 px-2.5 py-2 shadow-lg backdrop-blur-md ${CHIP_SPOTS[index]}`}
            style={{ animationDelay: `${0.35 + index * 0.45}s` }}
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#e88baa]/30 bg-[#e88baa]/15 text-[13px] text-[#f3b4c8]">✦</span>
            <span className="whitespace-nowrap text-[13px] font-semibold text-white">{label}</span>
          </div>
        ))}

        <div className="absolute left-1/2 top-6 -translate-x-1/2">
          <div className="hc-phone-rise">
          <div className="hc-phone-float relative h-[500px] w-[244px] sm:h-[540px] sm:w-[264px]">
            <div className="absolute inset-0 rounded-[2.6rem] bg-[#111] shadow-[inset_0_0_0_2px_#52525b,inset_0_0_0_7px_#000,0_40px_80px_-20px_rgba(0,0,0,0.85)]" />
            <div className="absolute inset-[7px] overflow-hidden rounded-[2.2rem] bg-[#140c12] text-white">
              <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(110deg,rgba(255,255,255,0.08)_0%,transparent_45%)]" />
              <div className="absolute left-1/2 top-[6px] z-10 flex h-7 w-24 -translate-x-1/2 items-center justify-end rounded-full bg-black px-3">
                <span className="h-1.5 w-1.5 rounded-full bg-[#e88baa] shadow-[0_0_8px_rgba(232,139,170,0.9)]" />
              </div>
              <div className="flex h-full flex-col px-4 pb-6 pt-12">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <span className="mb-0.5 block text-[9px] font-bold uppercase tracking-[0.18em] text-[#f3b4c8]">{copy.phoneEyebrow}</span>
                    <span className="text-base font-semibold tracking-tight">{copy.phoneTitle}</span>
                  </div>
                </div>
                <div className="mt-auto space-y-2.5 pb-3">
                  <div className="hc-bubble max-w-[85%] rounded-2xl rounded-bl-md bg-white/10 px-3 py-2 text-[12px] leading-snug" style={{ animationDelay: '0.4s' }}>
                    {copy.clientMsg}
                  </div>
                  <div className="hc-bubble ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-[#e88baa]/25 px-3 py-2 text-[12px] leading-snug" style={{ animationDelay: '1.1s' }}>
                    {copy.replyMsg}
                  </div>
                  <div className="hc-bubble max-w-[70%] rounded-2xl rounded-bl-md bg-white/10 px-3 py-2 text-[12px] leading-snug" style={{ animationDelay: '1.8s' }}>
                    9pm
                  </div>
                </div>
                <div className="absolute bottom-2 left-1/2 h-1 w-24 -translate-x-1/2 rounded-full bg-white/20" />
              </div>
            </div>
          </div>
          </div>
        </div>
      </div>
    </section>
  );
}

const FEATURE_ICONS = [Moon, Blocks, Sparkles, Image, Bell, Hand, Phone];

const PLAN_LABELS = {
  en: { weekly: 'Weekly', monthly: 'Monthly', badge: 'Best value' },
  es: { weekly: 'Semanal', monthly: 'Mensual', badge: 'Mejor precio' },
  pt: { weekly: 'Semanal', monthly: 'Mensal', badge: 'Melhor valor' },
  de: { weekly: 'Wöchentlich', monthly: 'Monatlich', badge: 'Bester Preis' },
  fr: { weekly: 'Par semaine', monthly: 'Par mois', badge: 'Meilleur prix' },
  it: { weekly: 'Settimanale', monthly: 'Mensile', badge: 'Miglior prezzo' },
};

const PLANS = [
  { id: 'independent_weekly', price: '£45', periodKey: 'weekly' },
  { id: 'independent_monthly', price: '£130', periodKey: 'monthly', badge: true },
];

function SubscriptionCard({ copy, language, onGetStarted }) {
  const labels = PLAN_LABELS[language] || PLAN_LABELS.en;
  const [planId, setPlanId] = useState('independent_monthly');

  const start = () => {
    localStorage.setItem('onboarding_plan', planId);
    onGetStarted();
  };

  return (
    <section className="px-5 pb-24 pt-4">
      <div
        className="relative mx-auto max-w-[380px] rounded-[28px] border border-[#e7b4c6] bg-[#120d10] px-6 pb-6 pt-16 text-[#f6f1f3] shadow-[0_30px_80px_-24px_rgba(0,0,0,0.65)]"
        style={{ fontFamily: 'Inter, system-ui, sans-serif' }}
      >
        <div className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2">
          <div className="flex h-[74px] w-[68px] items-center justify-center bg-[#e7b4c6] [clip-path:polygon(50%_0,100%_16%,100%_52%,50%_100%,0_52%,0_16%)]">
            <div className="flex h-[66px] w-[60px] items-center justify-center bg-[#120d10] [clip-path:polygon(50%_0,100%_16%,100%_52%,50%_100%,0_52%,0_16%)]">
              <ShieldCheck className="mb-1 h-7 w-7 text-[#e7b4c6]" strokeWidth={1.75} />
            </div>
          </div>
        </div>

        <BrandLogo className="mx-auto h-16" />

        <ul className="mt-6 space-y-3.5">
          {copy.features.map(([feature, means], index) => {
            const Icon = FEATURE_ICONS[index] || Sparkles;
            return (
              <li key={feature} className="flex items-start gap-3">
                <Icon className="mt-0.5 h-5 w-5 shrink-0 text-[#e7b4c6]" strokeWidth={1.75} />
                <span>
                  <span className="block text-[15px] font-medium leading-snug text-[#f6f1f3]">{feature}</span>
                  <span className="block text-[13px] leading-snug text-[#c4b3bc]">{means}</span>
                </span>
              </li>
            );
          })}
        </ul>

        <div className="mt-6 space-y-2.5" role="radiogroup" aria-label={copy.featureHead}>
          {PLANS.map((plan) => {
            const selected = plan.id === planId;
            return (
              <button
                key={plan.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setPlanId(plan.id)}
                className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3.5 text-left transition ${
                  selected ? 'border border-[#e7b4c6] bg-white/[0.04]' : 'border border-[#e7b4c6]/35 bg-transparent'
                }`}
              >
                <span className={`flex h-5 w-5 items-center justify-center rounded-full border ${selected ? 'border-[#e7b4c6]' : 'border-[#e7b4c6]/50'}`}>
                  {selected && <span className="h-2.5 w-2.5 rounded-full bg-[#e7b4c6]" />}
                </span>
                <span className="text-[16px] font-semibold text-[#f6f1f3]">{plan.price}</span>
                <span className="text-[15px] text-[#c4b3bc]">{labels[plan.periodKey]}</span>
                {plan.badge && (
                  <span className="ml-auto rounded-full border border-[#e7b4c6] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-[#e7b4c6]">
                    {labels.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={start}
          className="mt-4 w-full rounded-2xl bg-[#e7b4c6] px-4 py-3.5 text-[16px] font-semibold text-[#2a1520] transition hover:bg-[#f0c4d2]"
        >
          {copy.cta}
        </button>
      </div>
    </section>
  );
}

const CONTACT_EMAIL = 'hello@hablachat.app';
const CONTACT_PHONE = '07532606026';

function SiteFooter({ copy, onGetStarted, onOpenAdmin }) {
  const [notice, setNotice] = useState(null);
  const openNotice = (key) => setNotice((current) => (current === key ? null : key));

  return (
    <footer className="border-t border-white/10 px-5 py-12 sm:px-12">
      <div className="mx-auto flex max-w-5xl flex-col gap-6" style={{ fontFamily: 'Inter, system-ui, sans-serif' }}>
        <div className="flex items-start justify-between gap-6">
          <div className="min-w-0 max-w-md">
            <BrandLogo className="h-14" />
            <p className="mt-1 text-sm text-[#b7a6af]">{copy.footerTag}</p>
            <div className="mt-4 flex items-center gap-2.5">
              <img src="/client-verifications.png" alt="" className="h-11 w-auto" />
              <span className="text-sm text-[#f6f1f3]">Client Verifications</span>
            </div>
            <a href={`mailto:${CONTACT_EMAIL}`} className="mt-3 block text-[11px] text-[#c4b3bc] hover:text-[#e7b4c6] sm:text-xs">
              {CONTACT_EMAIL}
            </a>
            <a href={`tel:+44${CONTACT_PHONE.slice(1)}`} className="mt-1 block text-[11px] text-[#c4b3bc] hover:text-[#e7b4c6] sm:text-xs">
              Tel. {CONTACT_PHONE}
            </a>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1.5 text-[11px] sm:text-xs">
            <button type="button" onClick={onOpenAdmin} className="text-[#c4b3bc] hover:text-[#e7b4c6]">
              {copy.signIn}
            </button>
            <button type="button" onClick={onGetStarted} className="text-[#c4b3bc] hover:text-[#e7b4c6]">
              {copy.cta}
            </button>
            <button type="button" onClick={() => openNotice('privacy')} className="text-[#c4b3bc] hover:text-[#e7b4c6]" aria-expanded={notice === 'privacy'}>
              {copy.privacy}
            </button>
            <button type="button" onClick={() => openNotice('terms')} className="text-[#c4b3bc] hover:text-[#e7b4c6]" aria-expanded={notice === 'terms'}>
              {copy.terms}
            </button>
          </div>
        </div>
        {notice && (
          <div className="mt-6 max-w-xl rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm leading-relaxed text-[#c4b3bc]">
            <p className="mb-1 font-semibold text-[#f6f1f3]">{notice === 'privacy' ? copy.privacy : copy.terms}</p>
            <p>{notice === 'privacy' ? copy.privacyBody : copy.termsBody}</p>
          </div>
        )}
        <p className="mt-2 text-xs leading-relaxed text-[#8f7d87]">
          <span>© 2026 HablaChat</span>
          <span className="ml-3">{copy.legalLine}</span>
        </p>
      </div>
    </footer>
  );
}

export default function LandingPage({ onGetStarted, onOpenAdmin = () => {} }) {
  const { language, setLanguage, supportedLanguages } = useLanguage();
  const c = COPY[language] || COPY.en;

  return (
    <div className="bg-[#0c090c] text-[#f7f2f4]" style={{ fontFamily: '"KalenorOX", "Iowan Old Style", "Palatino Linotype", serif' }}>
      <nav className="fixed top-0 inset-x-0 z-40 flex items-center justify-between gap-2 bg-gradient-to-b from-[#0c090c] via-[#0c090c]/80 to-transparent px-4 py-4 sm:px-10">
        <BrandLogo className="h-9 shrink-0 sm:h-12" />
        <div className="flex min-w-0 items-center gap-2">
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            aria-label="Language"
            className="min-w-0 max-w-[132px] cursor-pointer rounded-full border border-white/10 bg-[#29121f]/90 px-2.5 py-2 text-xs font-medium text-[#fff5f8] focus:border-[#e88baa] focus:outline-none sm:max-w-none sm:px-3.5"
            style={{ fontFamily: 'Inter, system-ui, sans-serif' }}
          >
            {supportedLanguages.map((item) => (
              <option key={item.code} value={item.code} className="bg-[#170e17] text-[#fff5f8]">
                {item.flag} {item.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={onOpenAdmin}
            className="shrink-0 whitespace-nowrap rounded-full bg-[#fff5f7] px-3 py-2 text-xs font-semibold text-[#211019] sm:px-4"
            style={{ fontFamily: 'Inter, system-ui, sans-serif' }}
          >
            {c.signIn}
          </button>
        </div>
      </nav>

      <section className="relative flex min-h-[100svh] flex-col justify-center overflow-hidden px-5 pb-16 pt-24 sm:px-12 lg:px-20">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 bg-[url('/hero.jpg')] bg-cover bg-[position:70%_center] opacity-[0.34] max-[650px]:bg-[position:100%_28%] max-[650px]:opacity-40" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0c090c] via-[#0c090c]/80 to-[#0c090c]/25 max-[650px]:bg-gradient-to-b max-[650px]:from-[#0c090c]/70 max-[650px]:via-[#0c090c]/45 max-[650px]:to-[#0c090c]/75" />
        </div>
        <div className="relative max-w-4xl">
          <p
            className="mb-6 text-[11px] font-medium uppercase tracking-[0.28em] text-[#e7a8bc] sm:text-xs"
            style={{ fontFamily: 'Inter, system-ui, sans-serif' }}
          >
            {c.eyebrow}
          </p>
          <h1 className="max-w-[26ch] text-[clamp(2.7rem,7.2vw,5.6rem)] font-medium leading-[0.92] tracking-[-0.035em] text-[#f6f1f3]">
            {c.line1}
            <br />
            <span className="text-[#d7a8ba]">{c.line2}</span>
          </h1>
          <p
            className="mt-8 max-w-xl text-lg font-semibold text-white sm:text-xl"
            style={{ fontFamily: 'Inter, system-ui, sans-serif' }}
          >
            {c.lead}
          </p>
          <p
            className="mt-3 max-w-xl text-[15px] leading-relaxed text-[#c4b3bc] sm:text-base"
            style={{ fontFamily: 'Inter, system-ui, sans-serif' }}
          >
            {c.body}
          </p>
          <p
            className="mt-3 max-w-xl text-[15px] leading-relaxed text-[#c4b3bc] sm:text-base"
            style={{ fontFamily: 'Inter, system-ui, sans-serif' }}
          >
            {c.closer}
          </p>
          <button
            type="button"
            onClick={onGetStarted}
            className="mt-8 rounded-full bg-[#e7b4c6] px-7 py-3.5 text-sm font-semibold text-[#2a1520] transition hover:bg-[#f0c4d2]"
            style={{ fontFamily: 'Inter, system-ui, sans-serif' }}
          >
            {c.cta} <span aria-hidden="true">→</span>
          </button>
          <div className="mt-8 flex items-center justify-center gap-3 sm:justify-start" style={{ fontFamily: 'Inter, system-ui, sans-serif' }}>
            <img src="/client-verifications.png" alt="" className="h-14 w-auto" />
            <span className="text-sm font-medium text-[#f6f1f3]">Client Verifications</span>
          </div>
        </div>
      </section>

      <PhoneStage copy={c} />
      <SubscriptionCard copy={c} language={language} onGetStarted={onGetStarted} />
      <SiteFooter copy={c} onGetStarted={onGetStarted} onOpenAdmin={onOpenAdmin} />
    </div>
  );
}
