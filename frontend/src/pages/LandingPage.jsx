import React, { useState } from 'react';
import { Globe, Mail, Shield, User, ChevronRight, CheckCheck } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

const HC_STRINGS = {
  en: {
    h1: 'Your messages.',
    h2: 'Your rules.',
    h3: 'Your time.',
    sub: 'Monitor your conversations, protect your privacy, and stay in control of every interaction.',
    demo: 'Explore the demo',
    getStarted: 'Get Started Now',
    login: 'Login',
    monitor: 'AI Monitoring: Active',
    inbox: 'Inbox',
    take: 'Take Over Control',
    privacy: 'Privacy by design',
    control: 'Always in your control',
    language: 'Multilingual inbox',
    previewRows: [
      { name: 'Daniel', msg: 'Thanks for the info!', time: '10:24 AM' },
      { name: 'Marco', msg: 'Got it, appreciate you!', time: '9:57 AM' },
      { name: 'Andrés', msg: 'Sounds good, talk soon!', time: '9:21 AM' },
    ],
    sim: 'Simulation only · No live messages are sent.',
    interactive: 'Interactive product preview',
    demoTitle: 'Meet your inbox.',
    demoDesc: 'Try a fictional conversation, simulate a routine acknowledgement or take over a sensitive enquiry.',
    search: 'Search conversations',
    pause: 'Pause all',
    resume: 'Resume all',
    active: 'Demo active',
    paused: 'Paused',
    manual: 'You are in control',
    attention: 'Needs your attention',
    watch: 'The assistant is monitoring this demo conversation.',
    write: 'Write your message…',
    send: 'Send in demo',
    simulate: 'Simulate message',
    sensitive: 'Test privacy alert',
    back: 'Inbox',
    ai: 'AI assistant · demo',
    you: 'You · demo',
    contact: 'Contact',
    howTag: 'Simple by design',
    howTitle: 'Three steps to your own space.',
    step1: 'Choose your language',
    step1d: 'Set your preferred interface language.',
    step2: 'Set your boundaries',
    step2d: 'Decide when to pause and protect personal details.',
    step3: 'Monitor your inbox',
    step3d: 'Review activity or take control whenever needed.',
    end: 'Your inbox. Your space.',
    endDesc: 'Start with your dedicated UK number and uncensored AI assistant.',
    footer: 'Powered by HablaChat · Discreet AI Messaging',
    received: 'Hi, did you receive my message?',
    ack: 'Hello, I’m the automated assistant. Your message has been received.',
    private: 'Can you share your personal phone number?',
    initial: 'Thanks for the info!',
    second: 'Got it, appreciate you!',
    third: 'Sounds good, talk soon!',
    status: 'Monitoring · simulation',
    resumeAi: 'Resume AI',
    demoChannel: 'demo channel',
    translateOn: 'Show original',
    translateOff: 'Translate demo',
    perWeek: '/week',
  },
  es: {
    h1: 'Tus mensajes.',
    h2: 'Tus reglas.',
    h3: 'Tu tiempo.',
    sub: 'Monitorea tus conversaciones, protege tu privacidad y mantén el control de cada interacción.',
    demo: 'Explorar la demo',
    getStarted: 'Comenzar Ahora',
    login: 'Entrar',
    monitor: 'Monitoreo con IA: Activo',
    inbox: 'Bandeja de entrada',
    take: 'Tomar el control',
    privacy: 'Privacidad integrada',
    control: 'Siempre en tu control',
    language: 'Bandeja multilingüe',
    previewRows: [
      { name: 'Daniel', msg: '¡Gracias por la información!', time: '10:24 a. m.' },
      { name: 'Marco', msg: '¡Entendido, te lo agradezco!', time: '9:57 a. m.' },
      { name: 'Andrés', msg: '¡Perfecto, hablamos pronto!', time: '9:21 a. m.' },
    ],
    sim: 'Solo simulación · No se envían mensajes reales.',
    interactive: 'Vista interactiva del producto',
    demoTitle: 'Conoce tu bandeja.',
    demoDesc: 'Prueba una conversación ficticia, simula una confirmación o toma el control de una consulta delicada.',
    search: 'Buscar conversaciones',
    pause: 'Pausar todo',
    resume: 'Reanudar todo',
    active: 'Demo activa',
    paused: 'En pausa',
    manual: 'Tú tienes el control',
    attention: 'Necesita tu atención',
    watch: 'El asistente monitorea esta conversación de demostración.',
    write: 'Escribe tu mensaje…',
    send: 'Enviar en demo',
    simulate: 'Simular mensaje',
    sensitive: 'Probar alerta de privacidad',
    back: 'Bandeja',
    ai: 'Asistente IA · demo',
    you: 'Tú · demo',
    contact: 'Contacto',
    howTag: 'Simple por diseño',
    howTitle: 'Tres pasos para tu propio espacio.',
    step1: 'Elige tu idioma',
    step1d: 'Configura el idioma de la interfaz.',
    step2: 'Define tus límites',
    step2d: 'Decide cuándo pausar y protege tus datos personales.',
    step3: 'Monitorea tus mensajes',
    step3d: 'Revisa la actividad o toma el control cuando quieras.',
    end: 'Tu bandeja. Tu espacio.',
    endDesc: 'Comienza con tu número dedicado y asistente IA sin censura.',
    footer: 'Powered by HablaChat · Mensajería IA Discreta',
    received: 'Hola, ¿recibiste mi mensaje?',
    ack: 'Hola, soy el asistente automático. Hemos recibido tu mensaje.',
    private: '¿Puedes compartir tu número personal?',
    initial: '¡Gracias por la información!',
    second: '¡Entendido, te lo agradezco!',
    third: '¡Perfecto, hablamos pronto!',
    status: 'Monitoreo · simulación',
    resumeAi: 'Reanudar IA',
    demoChannel: 'canal de demostración',
    translateOn: 'Ver original',
    translateOff: 'Traducir demo',
    perWeek: '/semana',
  },
  pt: {
    h1: 'Suas mensagens.',
    h2: 'Suas regras.',
    h3: 'Seu tempo.',
    sub: 'Monitore suas conversas, proteja sua privacidade e mantenha o controle de cada interação.',
    demo: 'Explorar a demo',
    getStarted: 'Começar Agora',
    login: 'Entrar',
    monitor: 'Monitoramento com IA: Ativo',
    inbox: 'Caixa de entrada',
    take: 'Tomar o controle',
    privacy: 'Privacidade por padrão',
    control: 'Sempre no seu controle',
    language: 'Caixa de entrada multilíngue',
    previewRows: [
      { name: 'Daniel', msg: 'Obrigado pelas informações!', time: '10:24' },
      { name: 'Marco', msg: 'Entendido, agradeço!', time: '9:57' },
      { name: 'Andrés', msg: 'Perfeito, conversamos em breve!', time: '9:21' },
    ],
    sim: 'Apenas simulação · Nenhuma mensagem real é enviada.',
    interactive: 'Prévia interativa do produto',
    demoTitle: 'Conheça sua caixa de entrada.',
    demoDesc: 'Teste uma conversa fictícia, simule uma confirmação ou assuma o controle de uma consulta delicada.',
    search: 'Buscar conversas',
    pause: 'Pausar tudo',
    resume: 'Retomar tudo',
    active: 'Demo ativa',
    paused: 'Pausado',
    manual: 'Você está no controle',
    attention: 'Precisa da sua atenção',
    watch: 'O assistente está monitorando esta conversa de demonstração.',
    write: 'Digite sua mensagem…',
    send: 'Enviar na demo',
    simulate: 'Simular mensagem',
    sensitive: 'Testar alerta de privacidade',
    back: 'Caixa',
    ai: 'Assistente IA · demo',
    you: 'Você · demo',
    contact: 'Contato',
    howTag: 'Simples por natureza',
    howTitle: 'Três passos para seu próprio espaço.',
    step1: 'Escolha seu idioma',
    step1d: 'Configure o idioma da interface.',
    step2: 'Defina seus limites',
    step2d: 'Decida quando pausar e proteja seus dados pessoais.',
    step3: 'Monitore suas mensagens',
    step3d: 'Confira a atividade ou assuma o controle quando quiser.',
    end: 'Sua caixa. Seu espaço.',
    endDesc: 'Comece com seu número dedicado e assistente IA sem censura.',
    footer: 'Powered by HablaChat · Mensagens IA Discretas',
    received: 'Olá, recebeu minha mensagem?',
    ack: 'Olá, sou o assistente automático. Recebemos sua mensagem.',
    private: 'Pode compartilhar seu número pessoal?',
    initial: 'Obrigado pelas informações!',
    second: 'Entendido, agradeço!',
    third: 'Perfeito, conversamos em breve!',
    status: 'Monitoramento · simulação',
    resumeAi: 'Retomar IA',
    demoChannel: 'canal de demonstração',
    translateOn: 'Ver original',
    translateOff: 'Traduzir demo',
    perWeek: '/semana',
  },
};

const INITIAL_CONTACTS = [
  { name: 'Daniel', channel: 'WhatsApp', locale: 'es', manual: false, attention: false, messages: [{ key: 'initial', locale: 'es', who: 'contact' }] },
  { name: 'Marco', channel: 'SMS', locale: 'pt', manual: false, attention: false, messages: [{ key: 'second', locale: 'pt', who: 'contact' }] },
  { name: 'Andrés', channel: 'WhatsApp', locale: 'en', manual: false, attention: false, messages: [{ key: 'third', locale: 'en', who: 'contact' }] },
];

export default function LandingPage({ onGetStarted, weeklyCharge, onOpenAdmin = () => {} }) {
  const { language, setLanguage, supportedLanguages } = useLanguage();
  const activeLocale = HC_STRINGS[language] ? language : 'en';
  const s = HC_STRINGS[activeLocale];

  const [contacts, setContacts] = useState(INITIAL_CONTACTS);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [globalActive, setGlobalActive] = useState(true);
  const [translated, setTranslated] = useState(false);
  const [search, setSearch] = useState('');
  const [reply, setReply] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);

  const currentContact = contacts[currentIdx];
  const running = globalActive && !currentContact.manual && !currentContact.attention;

  const getMsgText = (m) => {
    if (m.text) return m.text;
    const dictKey = translated ? activeLocale : (m.locale || activeLocale);
    return (HC_STRINGS[dictKey] || HC_STRINGS.en)[m.key] || m.key;
  };

  const handleToggleTakeover = () => {
    setContacts((prev) =>
      prev.map((c, idx) => {
        if (idx !== currentIdx) return c;
        if (c.manual || c.attention) return { ...c, manual: false, attention: false };
        return { ...c, manual: true };
      })
    );
  };

  const handleSimulate = () => {
    setContacts((prev) =>
      prev.map((c, idx) => {
        if (idx !== currentIdx) return c;
        const nextMsgs = [...c.messages, { key: 'received', locale: c.locale, who: 'contact' }];
        if (globalActive && !c.manual && !c.attention) {
          nextMsgs.push({ key: 'ack', locale: c.locale, who: 'ai' });
        }
        return { ...c, messages: nextMsgs };
      })
    );
  };

  const handleSensitive = () => {
    setContacts((prev) =>
      prev.map((c, idx) => {
        if (idx !== currentIdx) return c;
        return {
          ...c,
          attention: true,
          manual: true,
          messages: [...c.messages, { key: 'private', locale: c.locale, who: 'contact' }],
        };
      })
    );
  };

  const handleSend = () => {
    const trimmed = reply.trim();
    if (!trimmed || running) return;
    setContacts((prev) =>
      prev.map((c, idx) =>
        idx === currentIdx ? { ...c, messages: [...c.messages, { text: trimmed, who: 'you' }] } : c
      )
    );
    setReply('');
  };

  const filteredContacts = contacts
    .map((c, idx) => ({ ...c, idx }))
    .filter((c) => c.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="min-h-screen bg-[#100a0e] text-[#fff5f7] overflow-y-auto no-scrollbar">
      {/* ─── Hero Section (matches mobile & desktop showcase) ─── */}
      <section className="hc-hero pb-12">
        <div className="relative z-10 max-w-[540px] md:max-w-[960px] mx-auto px-5 sm:px-6">
          {/* Top Nav */}
          <nav className="flex items-center justify-between gap-2 py-5">
            <a href="#" className="hc-serif font-semibold text-xl sm:text-2xl flex items-center gap-2 whitespace-nowrap text-[#fff5f7]">
              <span className="text-[#ed87a5] text-2xl">✦</span>
              HablaChat
            </a>

            <div className="flex items-center gap-2">
              <button
                onClick={onOpenAdmin}
                className="bg-[#241722]/85 hover:border-[#ed87a5] border border-[#49303d] rounded-full px-3 py-1.5 text-xs font-medium flex items-center gap-1.5 transition backdrop-blur-md"
              >
                <User className="w-3.5 h-3.5 text-[#ed87a5]" />
                {s.login}
              </button>

              <div className="relative flex items-center bg-[#241722]/85 hover:border-[#ed87a5] border border-[#49303d] rounded-full pl-2.5 pr-2 py-1.5 backdrop-blur-md">
                <Globe className="w-3.5 h-3.5 text-[#ed87a5] mr-1.5 flex-shrink-0" />
                <select
                  aria-label="Language"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="bg-transparent text-xs text-[#fff5f7] focus:outline-none cursor-pointer pr-1 max-w-[130px]"
                >
                  {supportedLanguages.map((l) => (
                    <option key={l.code} value={l.code} className="bg-[#1c131c] text-[#fff5f7]">
                      {l.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </nav>

          {/* Hero Copy */}
          <div className="pt-4 pb-6 max-w-[460px]">
            <h1 className="hc-serif font-medium text-[42px] sm:text-[56px] leading-[1.02] tracking-[-1.5px] text-[#fff5f7] drop-shadow-[0_2px_14px_rgba(0,0,0,0.65)]">
              <span className="block">{s.h1}</span>
              <span className="block">{s.h2}</span>
              <span className="block">{s.h3}</span>
            </h1>

            <p className="text-sm sm:text-base text-[#e0ced8] leading-relaxed mt-3.5 mb-5 drop-shadow-[0_1px_8px_rgba(0,0,0,0.75)]">
              {s.sub}
            </p>

            <div className="flex flex-wrap items-center gap-2.5">
              <a
                href="#demo"
                className="hc-primary rounded-full px-6 py-3 text-sm sm:text-base inline-flex items-center gap-1.5 transition active:scale-95"
              >
                {s.demo}
                <ChevronRight className="w-4 h-4" />
              </a>
              <button
                onClick={onGetStarted}
                className="hc-outline rounded-full px-5 py-3 text-xs sm:text-sm font-semibold inline-flex items-center gap-1 transition active:scale-95"
              >
                {s.getStarted} · £{weeklyCharge || '75'}{s.perWeek}
              </button>
            </div>
          </div>

          {/* Embedded Glass Inbox Card */}
          <div className="rounded-2xl border border-[#49303d] bg-[#1c131c]/85 backdrop-blur-md p-4 sm:p-5 shadow-[0_24px_60px_rgba(0,0,0,0.65)]">
            {/* Card Header */}
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#49303d]/60">
              <div className="hc-serif text-base sm:text-lg font-semibold flex items-center gap-1.5 text-[#fff5f7]">
                <span className="text-[#ed87a5]">✦</span> HablaChat
              </div>
              <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs border border-[#526e5c] bg-[#264332]/40 text-[#b9efc8] rounded-full px-2.5 py-1 whitespace-nowrap">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                {s.monitor}
              </span>
            </div>

            {/* Inbox Sub-header */}
            <div className="flex items-center justify-between gap-2 py-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#fff5f7]">
                <Mail className="w-4 h-4 text-[#bfb0b9]" />
                {s.inbox}
              </div>
              <a
                href="#demo"
                className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs border border-[#a75b75] bg-[#351e2b]/80 hover:border-[#ed87a5] text-[#f5a9bf] rounded-lg px-2.5 py-1.5 transition"
              >
                <User className="w-3.5 h-3.5" />
                {s.take}
              </a>
            </div>

            {/* Conversation Rows */}
            <div className="divide-y divide-[#4d303e]/60">
              {s.previewRows.map((row) => (
                <a
                  key={row.name}
                  href="#demo"
                  className="flex items-center gap-3 py-3 hover:bg-[#2a1825]/50 rounded-lg px-1 transition"
                >
                  <div className="w-9 h-9 rounded-full bg-[#382330] border border-[#573847] flex items-center justify-center font-semibold text-sm text-[#fff5f7] flex-shrink-0">
                    {row.name[0]}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-[#fff5f7] leading-tight">{row.name}</div>
                    <div className="flex items-center gap-1 text-xs text-[#c8b8c1] truncate mt-0.5">
                      <span className="truncate">{row.msg}</span>
                      <CheckCheck className="w-3.5 h-3.5 text-[#bfb0b9] flex-shrink-0" />
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1 flex-shrink-0">
                    <span className="text-[11px] text-[#b9a8b2]">{row.time}</span>
                    <span className="w-2 h-2 rounded-full bg-[#ed87a5]" />
                  </div>
                </a>
              ))}
            </div>
          </div>

          {/* 3 Compact Feature Tiles below Inbox Card */}
          <div className="grid grid-cols-3 gap-2.5 mt-4">
            <div className="hc-tile p-3.5 sm:p-4 text-center flex flex-col items-center justify-center">
              <Shield className="w-5 h-5 text-[#ed87a5] mb-2" />
              <div className="text-[11px] sm:text-xs font-medium text-[#fff5f7] leading-snug">{s.privacy}</div>
            </div>
            <div className="hc-tile p-3.5 sm:p-4 text-center flex flex-col items-center justify-center">
              <User className="w-5 h-5 text-[#ed87a5] mb-2" />
              <div className="text-[11px] sm:text-xs font-medium text-[#fff5f7] leading-snug">{s.control}</div>
            </div>
            <div className="hc-tile p-3.5 sm:p-4 text-center flex flex-col items-center justify-center">
              <Globe className="w-5 h-5 text-[#ed87a5] mb-2" />
              <div className="text-[11px] sm:text-xs font-medium text-[#fff5f7] leading-snug">{s.language}</div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── Interactive Demo Inbox ─── */}
      <section id="demo" className="py-14 sm:py-20 border-t border-[#33202c]">
        <div className="max-w-[960px] mx-auto px-5 sm:px-6">
          <div className="text-xs tracking-[2.2px] font-semibold uppercase text-[#ed87a5]">
            {s.interactive}
          </div>
          <h2 className="hc-serif font-medium text-3xl sm:text-4xl leading-[1.1] tracking-[-1px] mt-2 mb-2">
            {s.demoTitle}
          </h2>
          <p className="text-[#bfb0b9] text-sm sm:text-base max-w-2xl">{s.demoDesc}</p>

          <div className="grid grid-cols-1 md:grid-cols-[1fr_2fr] border border-[#49303d] rounded-3xl bg-[#170f17] overflow-hidden min-h-[520px] mt-6">
            {/* Inbox Sidebar */}
            <aside className={`border-b md:border-b-0 md:border-r border-[#49303d] ${mobileOpen ? 'hidden md:block' : 'block'}`}>
              <div className="p-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold text-base m-0">{s.inbox}</h3>
                  <span
                    className={`text-xs rounded-full px-2.5 py-1 border ${
                      globalActive
                        ? 'border-[#526e5c] bg-[#264332]/40 text-[#b9efc8]'
                        : 'text-[#ffcbb4] bg-[#503325] border-[#805342]'
                    }`}
                  >
                    {globalActive ? s.active : s.paused}
                  </span>
                </div>
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={s.search}
                  aria-label="Search"
                  className="w-full bg-[#100a0e] border border-[#49303d] px-3 py-2.5 text-white rounded-xl mt-4 mb-2 text-sm focus:outline-none focus:border-[#ed87a5]"
                />
                <button
                  onClick={() => setGlobalActive((g) => !g)}
                  className="w-full bg-[#241722] hover:border-[#ed87a5] border border-[#49303d] rounded-xl py-2.5 text-sm transition"
                >
                  {globalActive ? s.pause : s.resume}
                </button>
              </div>

              <div>
                {filteredContacts.map((c) => {
                  const lastMsg = c.messages[c.messages.length - 1];
                  const isSelected = currentIdx === c.idx;
                  return (
                    <button
                      key={c.name}
                      onClick={() => {
                        setCurrentIdx(c.idx);
                        setReply('');
                        setMobileOpen(true);
                      }}
                      className={`flex items-center gap-3 w-full text-left border-b border-[#32232e] p-4 transition ${
                        isSelected ? 'bg-[#33202e] border-l-[3px] border-l-[#ed87a5]' : 'hover:bg-[#241722]/60'
                      }`}
                    >
                      <div className="w-10 h-10 rounded-full bg-[#573847] flex items-center justify-center font-semibold flex-shrink-0">
                        {c.name[0]}
                      </div>
                      <div className="min-w-0 flex-1">
                        <strong className="block text-sm text-[#fff5f7]">{c.name}</strong>
                        <small className="block text-xs text-[#bfb0b9] truncate">
                          {getMsgText(lastMsg)}
                        </small>
                        <em className="text-[11px] text-[#ed87a5] not-italic">
                          {c.channel} · {c.locale.toUpperCase()}
                        </em>
                      </div>
                      {c.attention && (
                        <small className="text-[11px] text-[#ffcbb4]">{s.attention}</small>
                      )}
                    </button>
                  );
                })}
              </div>
            </aside>

            {/* Chat Panel */}
            <section className={`flex flex-col min-w-0 ${mobileOpen ? 'flex' : 'hidden md:flex'}`}>
              <div className="p-4 sm:p-5 border-b border-[#49303d]">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <button
                    onClick={() => setMobileOpen(false)}
                    className="md:hidden bg-[#241722] border border-[#49303d] rounded-xl px-3 py-1.5 text-xs"
                  >
                    ← {s.back}
                  </button>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-base m-0">{currentContact.name}</h3>
                    <p className="text-xs text-[#bfb0b9] m-0">
                      {currentContact.channel} · {currentContact.locale.toUpperCase()} · {s.demoChannel}
                    </p>
                  </div>
                  <button
                    onClick={handleToggleTakeover}
                    className="hc-outline rounded-xl px-3.5 py-2 text-xs sm:text-sm font-medium transition"
                  >
                    {currentContact.manual || currentContact.attention ? s.resumeAi : s.take}
                  </button>
                </div>

                <p className="text-xs text-[#e0ced8] mt-3 mb-2">
                  {currentContact.attention ? s.attention : running ? s.status : s.manual}
                </p>

                <button
                  onClick={() => setTranslated((v) => !v)}
                  className="bg-[#241722] hover:border-[#ed87a5] border border-[#49303d] rounded-xl px-3 py-1.5 text-xs transition"
                >
                  {translated ? s.translateOn : s.translateOff}
                </button>
              </div>

              <div className="flex flex-col gap-3.5 p-5 min-h-[250px] max-h-[360px] overflow-y-auto flex-1">
                {currentContact.messages.map((m, i) => (
                  <div
                    key={i}
                    className={`px-4 py-3 rounded-2xl max-w-[84%] text-sm ${
                      m.who === 'contact'
                        ? 'bg-[#2a202c] self-start'
                        : 'bg-[#4d2b42] self-end'
                    }`}
                  >
                    <div>{getMsgText(m)}</div>
                    <small className="block text-[11px] text-[#b9a8b2] mt-1">
                      {s[m.who]}
                    </small>
                  </div>
                ))}
              </div>

              <div className="p-4 sm:p-5 border-t border-[#49303d]">
                {running ? (
                  <div className="text-sm text-[#e0ced8] mb-3">{s.watch}</div>
                ) : (
                  <div className="mb-3">
                    <textarea
                      value={reply}
                      onChange={(e) => setReply(e.target.value)}
                      placeholder={s.write}
                      className="w-full bg-[#100a0e] text-white border border-[#49303d] rounded-xl p-3 min-h-[72px] text-sm focus:outline-none focus:border-[#ed87a5]"
                    />
                    <button
                      onClick={handleSend}
                      className="hc-primary rounded-xl px-4 py-2 text-sm mt-2 transition"
                    >
                      {s.send}
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap gap-2.5">
                  <button
                    onClick={handleSimulate}
                    className="bg-[#241722] hover:border-[#ed87a5] border border-[#49303d] rounded-xl px-3.5 py-2 text-xs sm:text-sm transition"
                  >
                    {s.simulate}
                  </button>
                  <button
                    onClick={handleSensitive}
                    className="bg-[#241722] hover:border-[#ed87a5] border border-[#49303d] rounded-xl px-3.5 py-2 text-xs sm:text-sm transition"
                  >
                    {s.sensitive}
                  </button>
                </div>
                <div className="text-xs text-[#bfb0b9] mt-2.5">{s.sim}</div>
              </div>
            </section>
          </div>
        </div>
      </section>

      {/* ─── How It Works (01 / 02 / 03) ─── */}
      <section className="py-14 sm:py-16 border-t border-[#33202c]">
        <div className="max-w-[960px] mx-auto px-5 sm:px-6">
          <div className="text-xs tracking-[2.2px] font-semibold uppercase text-[#ed87a5]">
            {s.howTag}
          </div>
          <h2 className="hc-serif font-medium text-3xl sm:text-4xl leading-[1.1] tracking-[-1px] mt-2 mb-8">
            {s.howTitle}
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <article className="border-t border-[#805365] pt-5">
              <span className="hc-serif text-4xl text-[#ed87a5]">01</span>
              <h3 className="text-lg font-semibold mt-2 mb-1">{s.step1}</h3>
              <p className="text-sm text-[#bfb0b9]">{s.step1d}</p>
            </article>
            <article className="border-t border-[#805365] pt-5">
              <span className="hc-serif text-4xl text-[#ed87a5]">02</span>
              <h3 className="text-lg font-semibold mt-2 mb-1">{s.step2}</h3>
              <p className="text-sm text-[#bfb0b9]">{s.step2d}</p>
            </article>
            <article className="border-t border-[#805365] pt-5">
              <span className="hc-serif text-4xl text-[#ed87a5]">03</span>
              <h3 className="text-lg font-semibold mt-2 mb-1">{s.step3}</h3>
              <p className="text-sm text-[#bfb0b9]">{s.step3d}</p>
            </article>
          </div>
        </div>
      </section>

      {/* ─── Final CTA ─── */}
      <section
        className="py-16 border-t border-[#33202c] text-center"
        style={{ background: 'radial-gradient(ellipse at center, #3a1a2c, transparent 65%)' }}
      >
        <div className="max-w-[960px] mx-auto px-5 sm:px-6">
          <h2 className="hc-serif font-medium text-3xl sm:text-4xl mb-2">{s.end}</h2>
          <p className="text-[#bfb0b9] text-sm sm:text-base mb-6">{s.endDesc}</p>
          <button
            onClick={onGetStarted}
            className="hc-primary rounded-full px-8 py-4 text-base transition active:scale-95"
          >
            {s.getStarted} · £{weeklyCharge || '75'}{s.perWeek}
          </button>
        </div>
      </section>

      {/* ─── Footer ─── */}
      <footer className="py-7 border-t border-[#49303d] text-[#bfb0b9]">
        <div className="max-w-[960px] mx-auto px-5 sm:px-6 flex items-center justify-between gap-4 flex-wrap">
          <a href="#" className="hc-serif font-semibold text-lg flex items-center gap-2 text-[#fff5f7]">
            <span className="text-[#ed87a5]">✦</span> HablaChat
          </a>
          <span
            onClick={onOpenAdmin}
            className="text-xs cursor-pointer hover:text-[#fff5f7] transition"
          >
            {s.footer}
          </span>
        </div>
      </footer>
    </div>
  );
}
