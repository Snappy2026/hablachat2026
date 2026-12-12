import React from 'react';
import { CinematicHero } from '@/components/ui/cinematic-hero';
import { useLanguage } from '../context/LanguageContext';

const COPY = {
  en: {
    tagline1: 'Time is Valuable.',
    tagline2: 'Every Client important.',
    tagline3: '24hr Receptionist.',
    workSmart: 'Work Smart',
    cardHeading: 'Sounds like you.',
    cardDescription: 'Replies to your messages, speaks to your clients, can send them photos and book them in.',
    ctaHeading: 'Meet HablaChat',
    ctaDescription: 'Manage every conversation in your own language. Personalise the tone, then let it reply, send photos, and book them in.',
    ctaPoints: [
      'Replies to every client',
      'Gives them all the info',
      'Sends photos',
      'Gives instructions to the door',
      'Alerts you when they are arriving',
      'You can take charge anytime',
      'Everything you need to make more money',
    ],
    cta: 'Get started',
    signIn: 'Sign in',
    priceSuffix: 'per week · English, Spanish and Portuguese',
    phoneEyebrow: 'Today',
    phoneTitle: 'Inbox',
    metricLabel: 'Languages',
    metricSublabel: 'English · Spanish · Portuguese',
    feature1: 'Replies in your tone',
    detail1: 'Same voice, every client.',
    feature2: 'Books them in',
    detail2: 'Time, street, then the door.',
    badge1: 'Sends photos',
    badge1sub: 'When they ask',
    badge2: 'Confirms the time',
    badge2sub: 'You stay in control',
    sideTitle: 'The new way to work.',
    benefits: ['Your bookings', 'More money', 'Replies in seconds', 'Never miss one'],
  },
  es: {
    tagline1: 'El tiempo es valioso.',
    tagline2: 'Cada cliente importa.',
    tagline3: 'Recepción 24h.',
    workSmart: 'Trabaja mejor',
    cardHeading: 'Suena como tú.',
    cardDescription: 'Responde tus mensajes, habla con tus clientes, puede enviarles fotos y agendarlos.',
    ctaHeading: 'Conoce HablaChat',
    ctaDescription: 'Gestiona cada conversación en tu idioma. Personaliza el tono y deja que responda, envíe fotos y los agende.',
    ctaPoints: [
      'Responde a cada cliente',
      'Les da toda la información',
      'Envía fotos',
      'Da las instrucciones hasta la puerta',
      'Te avisa cuando están llegando',
      'Puedes tomar el control cuando quieras',
      'Todo lo que necesitas para ganar más',
    ],
    cta: 'Empezar',
    signIn: 'Entrar',
    priceSuffix: 'por semana · Inglés, español y portugués',
    phoneEyebrow: 'Hoy',
    phoneTitle: 'Mensajes',
    metricLabel: 'Idiomas',
    metricSublabel: 'Inglés · Español · Portugués',
    feature1: 'Responde con tu tono',
    detail1: 'La misma voz, cada cliente.',
    feature2: 'Los agenda',
    detail2: 'Hora, calle y luego la puerta.',
    badge1: 'Envía fotos',
    badge1sub: 'Cuando las piden',
    badge2: 'Confirma la hora',
    badge2sub: 'Tú sigues al mando',
    sideTitle: 'La nueva forma de trabajar.',
    benefits: ['Tus reservas', 'Más dinero', 'Responde al momento', 'No pierdes ninguna'],
  },
  pt: {
    tagline1: 'O tempo é valioso.',
    tagline2: 'Cada cliente importa.',
    tagline3: 'Recepção 24h.',
    workSmart: 'Trabalhe melhor',
    cardHeading: 'Parece você.',
    cardDescription: 'Responde suas mensagens, fala com seus clientes, pode enviar fotos e agendá-los.',
    ctaHeading: 'Conheça a HablaChat',
    ctaDescription: 'Gerencie cada conversa no seu idioma. Personalize o tom e deixe que responda, envie fotos e faça o agendamento.',
    ctaPoints: [
      'Responde a cada cliente',
      'Dá todas as informações',
      'Envia fotos',
      'Dá as instruções até a porta',
      'Avisa quando eles estão chegando',
      'Você assume quando quiser',
      'Tudo o que você precisa para ganhar mais',
    ],
    cta: 'Começar',
    signIn: 'Entrar',
    priceSuffix: 'por semana · Inglês, espanhol e português',
    phoneEyebrow: 'Hoje',
    phoneTitle: 'Mensagens',
    metricLabel: 'Idiomas',
    metricSublabel: 'Inglês · Espanhol · Português',
    feature1: 'Responde no seu tom',
    detail1: 'A mesma voz, cada cliente.',
    feature2: 'Faz o agendamento',
    detail2: 'Hora, rua e depois a porta.',
    badge1: 'Envia fotos',
    badge1sub: 'Quando pedem',
    badge2: 'Confirma o horário',
    badge2sub: 'Você continua no controle',
    sideTitle: 'O novo jeito de trabalhar.',
    benefits: ['Suas reservas', 'Mais dinheiro', 'Responde na hora', 'Não perde nenhuma'],
  },
  de: {
    tagline1: 'Zeit ist wertvoll.',
    tagline2: 'Jeder Kunde zählt.',
    tagline3: 'Rezeption rund um die Uhr.',
    workSmart: 'Arbeite klug',
    cardHeading: 'Klingt wie du.',
    cardDescription: 'Antwortet auf deine Nachrichten, spricht mit deinen Kunden, kann Fotos schicken und sie einbuchen.',
    ctaHeading: 'Lern HablaChat kennen',
    ctaDescription: 'Führ jedes Gespräch in deiner Sprache. Stell den Ton ein, dann antwortet sie, schickt Fotos und bucht sie ein.',
    ctaPoints: [
      'Antwortet jedem Kunden',
      'Gibt ihnen alle Infos',
      'Schickt Fotos',
      'Gibt die Anweisungen bis zur Tür',
      'Warnt dich, wenn sie ankommen',
      'Du kannst jederzeit übernehmen',
      'Alles, was du brauchst, um mehr zu verdienen',
    ],
    cta: 'Loslegen',
    signIn: 'Anmelden',
    priceSuffix: 'pro Woche · Englisch, Spanisch und Portugiesisch',
    phoneEyebrow: 'Heute',
    phoneTitle: 'Posteingang',
    metricLabel: 'Sprachen',
    metricSublabel: 'Englisch · Spanisch · Portugiesisch',
    feature1: 'Antwortet in deinem Ton',
    detail1: 'Dieselbe Stimme, jeder Kunde.',
    feature2: 'Bucht sie ein',
    detail2: 'Zeit, Straße, dann die Tür.',
    badge1: 'Schickt Fotos',
    badge1sub: 'Wenn sie fragen',
    badge2: 'Bestätigt die Zeit',
    badge2sub: 'Du behältst die Kontrolle',
    sideTitle: 'Die neue Art zu arbeiten.',
    benefits: ['Deine Buchungen', 'Mehr Geld', 'Antwortet sofort', 'Keinen Termin verpassen'],
  },
  fr: {
    tagline1: 'Le temps est précieux.',
    tagline2: 'Chaque client compte.',
    tagline3: 'Réception 24h.',
    workSmart: 'Travaille malin',
    cardHeading: 'Ça te ressemble.',
    cardDescription: 'Répond à tes messages, parle à tes clients, peut leur envoyer des photos et les réserver.',
    ctaHeading: 'Rencontre HablaChat',
    ctaDescription: 'Gère chaque conversation dans ta langue. Règle le ton, puis elle répond, envoie des photos et prend les rendez-vous.',
    ctaPoints: [
      'Répond à chaque client',
      'Leur donne toutes les infos',
      'Envoie des photos',
      "Donne les instructions jusqu'à la porte",
      "T'alerte quand ils arrivent",
      'Tu peux reprendre la main à tout moment',
      'Tout ce qu’il faut pour gagner plus',
    ],
    cta: 'Commencer',
    signIn: 'Connexion',
    priceSuffix: 'par semaine · anglais, espagnol et portugais',
    phoneEyebrow: "Aujourd'hui",
    phoneTitle: 'Messages',
    metricLabel: 'Langues',
    metricSublabel: 'Anglais · Espagnol · Portugais',
    feature1: 'Répond avec ton ton',
    detail1: 'La même voix, chaque client.',
    feature2: 'Les réserve',
    detail2: "L'heure, la rue, puis la porte.",
    badge1: 'Envoie des photos',
    badge1sub: 'Quand ils demandent',
    badge2: "Confirme l'heure",
    badge2sub: 'Tu gardes le contrôle',
    sideTitle: 'La nouvelle façon de travailler.',
    benefits: ['Tes réservations', "Plus d'argent", 'Répond tout de suite', 'Aucun rendez-vous raté'],
  },
  it: {
    tagline1: 'Il tempo è prezioso.',
    tagline2: 'Ogni cliente conta.',
    tagline3: 'Reception 24 ore.',
    workSmart: 'Lavora smart',
    cardHeading: 'Sembra te.',
    cardDescription: 'Risponde ai tuoi messaggi, parla con i tuoi clienti, può inviare foto e prenotarli.',
    ctaHeading: 'Incontra HablaChat',
    ctaDescription: 'Gestisci ogni conversazione nella tua lingua. Imposta il tono, poi lei risponde, invia foto e fissa gli appuntamenti.',
    ctaPoints: [
      'Risponde a ogni cliente',
      'Dà tutte le informazioni',
      'Invia foto',
      'Dà le istruzioni fino alla porta',
      'Ti avvisa quando stanno arrivando',
      'Puoi prendere il controllo quando vuoi',
      'Tutto quello che serve per guadagnare di più',
    ],
    cta: 'Inizia',
    signIn: 'Accedi',
    priceSuffix: 'a settimana · inglese, spagnolo e portoghese',
    phoneEyebrow: 'Oggi',
    phoneTitle: 'Messaggi',
    metricLabel: 'Lingue',
    metricSublabel: 'Inglese · Spagnolo · Portoghese',
    feature1: 'Risponde col tuo tono',
    detail1: 'La stessa voce, ogni cliente.',
    feature2: 'Li prenota',
    detail2: 'Orario, strada, poi la porta.',
    badge1: 'Invia foto',
    badge1sub: 'Quando le chiedono',
    badge2: "Conferma l'orario",
    badge2sub: 'Resti tu al comando',
    sideTitle: 'Il nuovo modo di lavorare.',
    benefits: ['Le tue prenotazioni', 'Più soldi', 'Risponde subito', 'Non perdi un appuntamento'],
  },
};

function MessageIcon() {
  return (
    <svg className="w-4 h-4 text-[#f3b4c8]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 12a8 8 0 0 1-8 8H7l-4 3V12a8 8 0 1 1 18 0z" />
    </svg>
  );
}

function CalendarIcon() {
  return (
    <svg className="w-4 h-4 text-[#8dceb4]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M16 3v4M8 3v4M3 10h18" />
    </svg>
  );
}

function PhotoIcon() {
  return (
    <svg className="w-4 h-4 text-[#f3b4c8]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <circle cx="9" cy="10" r="1.6" />
      <path d="M21 15l-5-4-9 7" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg className="w-4 h-4 text-[#8dceb4]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8v5l3 2" />
    </svg>
  );
}

function WalletIcon() {
  return (
    <svg className="w-3.5 h-3.5 text-[#f3b4c8]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="6" width="18" height="13" rx="2" />
      <path d="M3 10h18" />
      <circle cx="16.5" cy="14.5" r="1" fill="currentColor" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg className="w-3.5 h-3.5 text-[#8dceb4]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="8" />
      <path d="M8.5 12.5l2.2 2.2 4.8-5" />
    </svg>
  );
}

export default function LandingPage({ onGetStarted, onOpenAdmin = () => {} }) {
  const { language, setLanguage, supportedLanguages } = useLanguage();
  const c = COPY[language] || COPY.en;

  return (
    <div className="bg-[#100a0e] text-[#fff5f7]" style={{ fontFamily: '"KalenorOX", "Inter", sans-serif' }}>
      <nav className="fixed top-0 inset-x-0 z-40 flex items-center justify-between gap-2 px-3 sm:px-8 py-4 bg-gradient-to-b from-[#100a0e] via-[#100a0e]/80 to-transparent">
        <div className="text-[18px] sm:text-[26px] font-medium leading-none tracking-tight shrink-0">
          <span className="text-[#e88baa]">✦</span> HablaChat
        </div>
        <div className="flex items-center gap-2 min-w-0">
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            aria-label="Language"
            className="min-w-0 max-w-[132px] sm:max-w-none bg-[#29121f]/90 text-[#fff5f8] border border-white/10 rounded-full px-2.5 sm:px-3.5 py-2 text-xs font-medium focus:outline-none focus:border-[#e88baa] cursor-pointer"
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
            className="shrink-0 whitespace-nowrap bg-[#fff5f7] text-[#211019] rounded-full px-3 sm:px-4 py-2 text-xs font-semibold"
          >
            {c.signIn}
          </button>
        </div>
      </nav>

      <CinematicHero
        className="hc-cinematic"
        brandName={c.sideTitle}
        sideBenefits={c.benefits}
        tagline1={c.tagline1}
        tagline2={c.tagline2}
        tagline3={c.tagline3}
        coverLine={c.workSmart}
        cardHeading={c.cardHeading}
        cardDescription={<span className="text-white/80">{c.cardDescription}</span>}
        cardCoverImage="/hero.jpg"
        cardCoverAlt="HablaChat"
        cardAspectRatio={3 / 4}
        dockCardAtEnd
        phoneEyebrow={c.phoneEyebrow}
        phoneTitle={c.phoneTitle}
        phoneAvatar="✦"
        phonePreviewImage="/hero.jpg"
        phonePreviewAlt="HablaChat"
        phonePreviewTag={c.feature1}
        metricValue={3}
        metricLabel={c.metricLabel}
        metricSublabel={c.metricSublabel}
        ctaHeading={c.ctaHeading}
        ctaPoints={c.ctaPoints}
        showSecondaryCta={false}
        showDitherWave
        ctaButtonsVariant="dither"
        scrollDistancePx={4600}
        phoneFeatures={[
          {
            icon: <MessageIcon />,
            title: c.feature1,
            subtitle: c.detail1,
            tag: 'SMS',
            accent: 'blue',
          },
          {
            icon: <CalendarIcon />,
            title: c.feature2,
            subtitle: c.detail2,
            tag: 'OK',
            accent: 'emerald',
          },
        ]}
        badges={[
          {
            icon: <PhotoIcon />,
            title: c.badge1,
            subtitle: c.badge1sub,
          },
          {
            icon: <ClockIcon />,
            title: c.badge2,
            subtitle: c.badge2sub,
          },
        ]}
        mobileBadges={[
          { icon: <PhotoIcon />, title: c.badge1 },
          { icon: <ClockIcon />, title: c.badge2 },
          { icon: <CalendarIcon />, title: c.benefits[0] },
          { icon: <WalletIcon />, title: c.benefits[1] },
          { icon: <MessageIcon />, title: c.benefits[2] },
          { icon: <CheckIcon />, title: c.benefits[3] },
        ]}
        primaryCta={{
          label: c.cta,
          sublabel: 'HablaChat',
          href: '#start',
          onClick: onGetStarted,
        }}
        secondaryCta={{
          label: c.signIn,
          sublabel: 'HablaChat',
          href: '#signin',
          onClick: onOpenAdmin,
        }}
      />
    </div>
  );
}
