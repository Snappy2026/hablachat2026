import React, { useEffect, useRef, useState } from 'react';
import './landing.css';
import { useLanguage } from '../context/LanguageContext';
import { getWeeklyCharge } from '../services/api';

const CONTACT_EMAIL = 'support@hablachat.app';
const CONTACT_PHONE = '07532606026';

const CHATS = [
  {
    name: 'Jamie S.',
    initials: 'JS',
    avatar: 'avatar1',
    original: 'en',
    time: '09:41',
    badge: '1',
    incoming: {
      en: 'Hello, can you share more information?',
      es: 'Hola, ¿puedes compartir más información?',
      pt: 'Olá, pode enviar mais informações?',
    },
    outgoing: {
      en: "Hi! I'm the messaging assistant. Happy to help.",
      es: '¡Hola! Soy el asistente de mensajes. Con gusto te ayudo.',
      pt: 'Olá! Sou a assistente de mensagens. Vou ajudar com prazer.',
    },
  },
  {
    name: 'María R.',
    initials: 'MR',
    avatar: 'avatar2',
    original: 'es',
    time: '09:38',
    incoming: {
      en: 'Hello, do you have more details?',
      es: 'Hola, ¿tienes más detalles?',
      pt: 'Olá, você tem mais detalhes?',
    },
    outgoing: {
      en: "Hello! I'm the messaging assistant. What would you like to know?",
      es: '¡Hola! Soy el asistente de mensajes. ¿Qué te gustaría saber?',
      pt: 'Olá! Sou a assistente de mensagens. O que você gostaria de saber?',
    },
  },
  {
    name: 'Ana L.',
    initials: 'AL',
    avatar: 'avatar3',
    original: 'pt',
    time: '09:22',
    incoming: {
      en: 'Hi, how are you?',
      es: 'Hola, ¿todo bien?',
      pt: 'Oi, tudo bem?',
    },
    outgoing: {
      en: "Hi! I'm the messaging assistant. How can I help?",
      es: '¡Hola! Soy el asistente de mensajes. ¿Cómo puedo ayudarte?',
      pt: 'Olá! Sou a assistente de mensagens. Como posso ajudar?',
    },
  },
];

const COPY = {
  en: {
    skip: 'Skip to content',
    navHow: 'How it works',
    navFeatures: 'Features',
    navPrice: 'Pricing',
    login: 'Log in',
    heroEyebrow: 'Your personal AI assistant',
    heroTitle: 'Your AI never sleeps.',
    heroAccent: 'But you can.',
    heroLead: 'Less stress. More freedom. More time for you.',
    heroCopy: 'HablaChat replies to all\nWhatsApp and SMS 24/7\nVerify Clients\nMakes Bookings',
    heroCTA: 'Get your AI assistant',
    seeDemo: 'See how it works',
    heroTag: 'Available around the clock. Always under your control.',
    photoHero: 'Woman relaxing on a burgundy sofa while reading her phone',
    painEyebrow: 'Sound familiar?',
    painTitle: 'Does your phone',
    painAccent: 'control your life?',
    pains: ['Endless messages', 'Constant translating', 'Interrupted sleep', 'No time for yourself', 'Repetitive enquiries'],
    painIcons: ['i-chat', 'i-globe', 'i-moon', 'i-clock', 'i-filter'],
    lifeTag: 'Make time for you',
    lifeTitle: 'You live. AI replies.',
    photoLife: 'Woman enjoying a peaceful moment with coffee',
    solutionEyebrow: 'The simple solution',
    solutionTitle: 'We set everything up for you.',
    solutionAccent: 'You simply log in.',
    solutionCopy: 'No technical knowledge. No complicated software. Our team personalises your assistant around your language, communication style and privacy preferences.',
    steps: [
      ['1. Sign up', 'Choose your plan and language.', 'i-user'],
      ['2. We set it up', 'Our team configures your personalised assistant.', 'i-spark'],
      ['3. Log in and go', 'Monitor conversations and take control whenever you need.', 'i-phone'],
    ],
    solutionCTA: 'Make it yours',
    aiActive: 'AI active',
    paused: 'AI paused',
    inbox: 'Inbox',
    conversation: 'Conversation',
    phoneTip: 'Read messages in your preferred language.',
    aiReply: 'AI assistant',
    translate: 'View translation',
    hideTranslation: 'Hide translation',
    pause: 'Pause AI',
    resume: 'Resume AI',
    demoBadge: 'You stay in control',
    demoLabel: 'Interactive preview · sample conversations',
    languages: { en: 'English', es: 'Spanish', pt: 'Portuguese' },
    features: [
      ['24/7 AI assistance', 'Stay connected without being glued to your phone.', 'i-zap'],
      ['Multilingual', 'English, Español and Português.', 'i-globe'],
      ['Your boundaries', 'Define your tone, preferences and limits.', 'i-filter'],
      ['Approved media', 'Share photos and videos you choose.', 'i-image'],
      ['Private alerts', 'Get notified when your attention is needed.', 'i-bell'],
      ['Manual takeover', 'Pause your assistant whenever you want.', 'i-shield'],
    ],
    priceEyebrow: 'Simple, transparent pricing',
    priceTitle: 'Invest in',
    priceAccent: 'your time.',
    priceLead: 'We set everything up for you. You simply log in.',
    weekly: 'Weekly',
    monthly: 'Monthly',
    saveBadge: 'SAVE {n}%+',
    perWeek: '/ week',
    perMonth: '/ month',
    saveYear: 'Save {amount} per year*',
    flexible: 'Flexible weekly billing',
    indTag: 'Personal',
    indName: 'Independent',
    indDesc: 'Your own personal AI assistant. More time, less stress.',
    indFeatures: [
      'One personalised AI assistant',
      'Your own messaging inbox',
      'Personal privacy controls',
      'Private mobile notifications',
      'Personalised onboarding',
      'All core features included',
    ],
    indCta: 'Get Started',
    agTag: 'Monthly',
    agName: 'Agency',
    agDesc: 'For teams managing multiple communication accounts.',
    agRate: 'Up to 5 profiles',
    agFeatures: [
      'Everything in Independent',
      'Multiple account management',
      'Individual AI profiles',
      'Centralised dashboard',
      'Dedicated onboarding support',
      'All core features included',
    ],
    agCta: 'Contact Sales',
    sharedTitle: 'Everything you need. Included.',
    sharedLead: 'All the core benefits, on both plans.',
    benefits: [
      ['24/7 AI messaging assistance', 'hc-zap'],
      ['English, Spanish & Portuguese', 'hc-globe'],
      ['WhatsApp & SMS inbox', 'hc-chat'],
      ['Approved photo & video sharing', 'hc-image'],
      ['Personalised AI communication', 'hc-settings'],
      ['Private mobile notifications', 'hc-bell'],
      ['Privacy and personal boundaries', 'hc-shield'],
      ['Manual takeover at any time', 'hc-hand'],
      ['Done-for-you setup', 'hc-spark'],
      ['Personal onboarding support', 'hc-headset'],
    ],
    setupStrong: 'No complicated setup. No technical knowledge.',
    setupRest: 'We do the hard work. You simply log in.',
    priceNote: '*Annual savings compared with 52 weekly payments. Agency is billed monthly.',
    faqEyebrow: 'Everything you need to know',
    faqTitle: 'Frequently asked questions',
    faqCopy: 'Get to know your assistant before you sign up.',
    faqs: [
      ['Do I need any technical knowledge?', 'No. Our team takes care of personalising your assistant, then you log in to the app.'],
      ['Can I take over from my AI at any time?', "You're in control: you can pause the assistant and respond yourself."],
      ['Will my personal phone number remain private?', 'Your personal number is intended for private notifications, separate from your messaging inbox.'],
      ['Can I choose how my AI communicates?', 'Yes. Tell us your preferred language, tone and boundaries so your assistant can communicate in a way that reflects your preferences. AI replies should be clearly identified.'],
      ['Which languages are supported?', 'HablaChat is designed for English, Latin American Spanish and Brazilian Portuguese.'],
    ],
    endEyebrow: 'Your time. Your rules.',
    endTitle: 'Less typing. Less translating.',
    endAccent: 'More living.',
    endCTA: 'Get your time back',
    privacy: 'Privacy',
    terms: 'Terms',
    privacyBody: [
      'HablaChat stores your account, your messaging line, the messages the assistant handles, booking details, and client-check results. We keep them so the assistant can reply, you can read the conversation, and bookings can be recorded.',
      'We use that information to run your account and to send and receive WhatsApp and SMS. We do not sell your messages or your clients’ numbers.',
      'A personal number you give us for notifications is kept separate from the messaging inbox.',
      'You can ask us to close the account and delete the stored messages by emailing the address in the footer. We keep a record only where the law requires it.',
    ],
    termsBody: [
      'By using HablaChat you agree to these terms. If you do not agree, do not use the site or the assistant.',
      'You must be 18, or the age of majority where you are. You confirm that using an adult booking service is legal where you access it, and that you will not let a minor use your account, your line, or the messages.',
      'You stay in control of your replies, your number, and your bookings. You can pause the assistant and answer yourself. You are responsible for the information you give it and for what is sent from your line.',
      'Use HablaChat only for lawful bookings between adults. Do not use it where anyone under 18 is involved, or for trafficking, exploitation, fraud, or harassment. The details you give us must be true.',
      'We may update these terms. The version on this page is the one that applies, and continuing to use HablaChat after a change means you accept it. The service can be interrupted for maintenance or where the law requires it.',
      'HablaChat is a booking assistant. It does not replace your own judgement about a client.',
    ],
    backTop: 'Back to top ↑',
    clientChecks: 'Client Verifications',
    legalLine: 'This platform is a booking system only and conforms to the relevant laws.',
    close: 'Close',
  },
  es: {
    skip: 'Saltar al contenido',
    navHow: 'Cómo funciona',
    navFeatures: 'Funciones',
    navPrice: 'Precios',
    login: 'Iniciar sesión',
    heroEyebrow: 'Tu asistente personal de IA',
    heroTitle: 'Tu IA nunca duerme.',
    heroAccent: 'Pero tú sí.',
    heroLead: 'Menos estrés. Más libertad. Más tiempo para ti.',
    heroCopy: 'HablaChat responde a todo\nWhatsApp y SMS las 24 horas\nVerifica clientes\nHace las reservas',
    heroCTA: 'Quiero mi asistente de IA',
    seeDemo: 'Mira cómo funciona',
    heroTag: 'Disponible las 24 horas. Siempre bajo tu control.',
    photoHero: 'Mujer relajada en un sofá burdeos mirando su teléfono',
    painEyebrow: '¿Te suena familiar?',
    painTitle: '¿Tu teléfono',
    painAccent: 'controla tu vida?',
    pains: ['Mensajes sin fin', 'Traducciones constantes', 'Sueño interrumpido', 'Sin tiempo para ti', 'Consultas repetitivas'],
    painIcons: ['i-chat', 'i-globe', 'i-moon', 'i-clock', 'i-filter'],
    lifeTag: 'Haz tiempo para ti',
    lifeTitle: 'Tú vives. Tu IA responde.',
    photoLife: 'Mujer disfrutando un momento tranquilo con café',
    solutionEyebrow: 'La solución más sencilla',
    solutionTitle: 'Configuramos todo por ti.',
    solutionAccent: 'Tú solo inicias sesión.',
    solutionCopy: 'Sin conocimientos técnicos ni configuraciones complicadas. Nuestro equipo personaliza tu asistente según tu idioma, estilo de comunicación y preferencias de privacidad.',
    steps: [
      ['1. Regístrate', 'Elige tu plan e idioma.', 'i-user'],
      ['2. Lo configuramos', 'Nuestro equipo prepara tu asistente personalizado.', 'i-spark'],
      ['3. Inicia sesión y listo', 'Supervisa tus conversaciones y toma el control cuando lo necesites.', 'i-phone'],
    ],
    solutionCTA: 'Hazlo tuyo',
    aiActive: 'IA activa',
    paused: 'IA pausada',
    inbox: 'Bandeja',
    conversation: 'Conversación',
    phoneTip: 'Lee mensajes en tu idioma preferido.',
    aiReply: 'Asistente de IA',
    translate: 'Ver traducción',
    hideTranslation: 'Ocultar traducción',
    pause: 'Pausar IA',
    resume: 'Reactivar IA',
    demoBadge: 'Tú mantienes el control',
    demoLabel: 'Demostración interactiva · conversaciones de ejemplo',
    languages: { en: 'Inglés', es: 'Español', pt: 'Portugués' },
    features: [
      ['Asistencia de IA 24/7', 'Mantente en contacto sin estar pegada al teléfono.', 'i-zap'],
      ['Multilingüe', 'Inglés, español y portugués.', 'i-globe'],
      ['Tus límites', 'Define tu tono, preferencias y límites.', 'i-filter'],
      ['Contenido autorizado', 'Comparte las fotos y videos que tú elijas.', 'i-image'],
      ['Alertas privados', 'Recibe notificaciones cuando se necesite tu atención.', 'i-bell'],
      ['Control manual', 'Pausa tu asistente cuando quieras.', 'i-shield'],
    ],
    priceEyebrow: 'Precios sencillos y transparentes',
    priceTitle: 'Invierte en',
    priceAccent: 'tu tiempo.',
    priceLead: 'Configuramos todo por ti. Tú solo inicias sesión.',
    weekly: 'Semanal',
    monthly: 'Mensual',
    saveBadge: 'AHORRA {n}%+',
    perWeek: '/ semana',
    perMonth: '/ mes',
    saveYear: 'Ahorra {amount} al año*',
    flexible: 'Facturación semanal flexible',
    indTag: 'Personal',
    indName: 'Independiente',
    indDesc: 'Tu propia asistente de IA. Más tiempo, menos estrés.',
    indFeatures: [
      'Una asistente de IA personalizada',
      'Tu propia bandeja de mensajes',
      'Controles de privacidad personales',
      'Notificaciones privadas al móvil',
      'Configuración personalizada',
      'Todas las funciones principales',
    ],
    indCta: 'Empieza',
    agTag: 'Mensual',
    agName: 'Agencia',
    agDesc: 'Para equipos que gestionan varias cuentas.',
    agRate: 'Hasta 5 perfiles',
    agFeatures: [
      'Todo lo de Independiente',
      'Gestión de varias cuentas',
      'Perfiles de IA individuales',
      'Panel centralizado',
      'Acompañamiento dedicado',
      'Todas las funciones principales',
    ],
    agCta: 'Contactar ventas',
    sharedTitle: 'Todo lo que necesitas. Incluido.',
    sharedLead: 'Las ventajas principales, en ambos planes.',
    benefits: [
      ['Asistencia de mensajería con IA 24/7', 'hc-zap'],
      ['Inglés, español y portugués', 'hc-globe'],
      ['Bandeja de WhatsApp y SMS', 'hc-chat'],
      ['Fotos y videos que tú apruebas', 'hc-image'],
      ['Comunicación de IA personalizada', 'hc-settings'],
      ['Notificaciones privadas al móvil', 'hc-bell'],
      ['Privacidad y límites personales', 'hc-shield'],
      ['Control manual en cualquier momento', 'hc-hand'],
      ['Configuración hecha por nosotros', 'hc-spark'],
      ['Acompañamiento personal', 'hc-headset'],
    ],
    setupStrong: 'Sin configuraciones complicadas. Sin conocimientos técnicos.',
    setupRest: 'Nosotros hacemos el trabajo. Tú solo inicias sesión.',
    priceNote: '*Ahorro anual frente a 52 pagos semanales. La agencia se cobra al mes.',
    faqEyebrow: 'Todo lo que necesitas saber',
    faqTitle: 'Preguntas frecuentes',
    faqCopy: 'Conoce tu asistente antes de registrarte.',
    faqs: [
      ['¿Necesito conocimientos técnicos?', 'No. Nuestro equipo personaliza tu asistente; después solo tienes que iniciar sesión en la aplicación.'],
      ['¿Puedo tomar el control en cualquier momento?', 'Tú tienes el control: puedes pausar el asistente y responder directamente.'],
      ['¿Mi número personal seguirá siendo privado?', 'Tu número personal está destinado a notificaciones privadas, separado de tu bandeja de mensajes.'],
      ['¿Puedo elegir cómo se comunica mi IA?', 'Sí. Indícanos tu idioma, tono y límites preferidos. Las respuestas de IA deben estar claramente identificadas.'],
      ['¿Qué idiomas admite?', 'HablaChat está diseñado para inglés, español latinoamericano y portugués brasileño.'],
    ],
    endEyebrow: 'Tu tiempo. Tus reglas.',
    endTitle: 'Menos mensajes. Menos traducciones.',
    endAccent: 'Más tiempo para vivir.',
    endCTA: 'Recupera tu tiempo',
    privacy: 'Privacidad',
    terms: 'Términos',
    privacyBody: [
      'HablaChat guarda tu cuenta, tu línea de mensajes, los mensajes que gestiona el asistente, los datos de las reservas y el resultado de la verificación de clientes. Los guardamos para que el asistente pueda responder, tú puedas leer la conversación y quede constancia de las reservas.',
      'Usamos esa información para operar tu cuenta y para enviar y recibir WhatsApp y SMS. No vendemos tus mensajes ni los números de tus clientes.',
      'Si nos das un número personal para avisos, lo separamos de la bandeja de mensajes.',
      'Puedes pedirnos que cerremos la cuenta y borremos los mensajes guardados escribiendo al correo del pie de página. Conservamos un registro solo cuando la ley lo exige.',
    ],
    termsBody: [
      'Al usar HablaChat aceptas estos términos. Si no estás de acuerdo, no uses el sitio ni el asistente.',
      'Debes tener 18 años o la mayoría de edad donde te encuentres. Confirmas que usar un servicio de reservas para adultos es legal desde donde accedes, y que no dejarás que un menor use tu cuenta, tu línea o los mensajes.',
      'Tú sigues al mando de tus respuestas, tu número y tus reservas. Puedes pausar el asistente y contestar tú. Eres responsable de la información que le das y de lo que se envía desde tu línea.',
      'Usa HablaChat solo para reservas legales entre adultos. No lo uses si interviene alguien menor de 18 años, ni para trata, explotación, fraude o acoso. Los datos que nos das deben ser verdaderos.',
      'Podemos actualizar estos términos. La versión de esta página es la que se aplica, y si sigues usando HablaChat después de un cambio, la aceptas. El servicio puede interrumpirse por mantenimiento o cuando la ley lo exija.',
      'HablaChat es un asistente de reservas. No sustituye tu propio criterio sobre un cliente.',
    ],
    backTop: 'Volver arriba ↑',
    clientChecks: 'Client Verifications',
    legalLine: 'Esta plataforma es solo un sistema de reservas y cumple las leyes aplicables.',
    close: 'Cerrar',
  },
  pt: {
    skip: 'Pular para o conteúdo',
    navHow: 'Como funciona',
    navFeatures: 'Recursos',
    navPrice: 'Preços',
    login: 'Entrar',
    heroEyebrow: 'Sua assistente pessoal de IA',
    heroTitle: 'Sua IA nunca dorme.',
    heroAccent: 'Mas você pode.',
    heroLead: 'Menos estresse. Mais liberdade. Mais tempo para você.',
    heroCopy: 'O HablaChat responde a todo\nWhatsApp e SMS 24 horas\nVerifica clientes\nFaz as reservas',
    heroCTA: 'Quero minha assistente de IA',
    seeDemo: 'Veja como funciona',
    heroTag: 'Disponível 24 horas. Sempre sob seu controle.',
    photoHero: 'Mulher relaxando em um sofá bordô enquanto olha o celular',
    painEyebrow: 'Parece familiar?',
    painTitle: 'Seu celular',
    painAccent: 'controla sua vida?',
    pains: ['Mensagens sem fim', 'Traduções constantes', 'Sono interrompido', 'Sem tempo para você', 'Perguntas repetitivas'],
    painIcons: ['i-chat', 'i-globe', 'i-moon', 'i-clock', 'i-filter'],
    lifeTag: 'Reserve tempo para você',
    lifeTitle: 'Você vive. Sua IA responde.',
    photoLife: 'Mulher aproveitando um momento tranquilo com café',
    solutionEyebrow: 'A solução mais simples',
    solutionTitle: 'Configuramos tudo para você.',
    solutionAccent: 'É só entrar no aplicativo.',
    solutionCopy: 'Sem conhecimento técnico nem configurações complicadas. Nossa equipe personaliza sua assistente de acordo com seu idioma, estilo de comunicação e preferências de privacidade.',
    steps: [
      ['1. Cadastre-se', 'Escolha seu plano e idioma.', 'i-user'],
      ['2. Nós configuramos', 'Nossa equipe prepara sua assistente personalizada.', 'i-spark'],
      ['3. Entre e pronto', 'Acompanhe suas conversas e assuma o controle quando precisar.', 'i-phone'],
    ],
    solutionCTA: 'Personalize a sua',
    aiActive: 'IA ativa',
    paused: 'IA pausada',
    inbox: 'Mensagens',
    conversation: 'Conversa',
    phoneTip: 'Leia mensagens no seu idioma preferido.',
    aiReply: 'Assistente de IA',
    translate: 'Ver tradução',
    hideTranslation: 'Ocultar tradução',
    pause: 'Pausar IA',
    resume: 'Reativar IA',
    demoBadge: 'Você mantém o controle',
    demoLabel: 'Demonstração interativa · conversas de exemplo',
    languages: { en: 'Inglês', es: 'Espanhol', pt: 'Português' },
    features: [
      ['Assistência de IA 24/7', 'Mantenha-se conectada sem ficar presa ao celular.', 'i-zap'],
      ['Multilíngue', 'Inglês, espanhol e português.', 'i-globe'],
      ['Seus limites', 'Defina seu tom, preferências e limites.', 'i-filter'],
      ['Mídia aprovada', 'Compartilhe as fotos e os vídeos que você escolher.', 'i-image'],
      ['Alertas privados', 'Receba notificações quando sua atenção for necessária.', 'i-bell'],
      ['Controle manual', 'Pause sua assistente quando quiser.', 'i-shield'],
    ],
    priceEyebrow: 'Preços simples e transparentes',
    priceTitle: 'Invista no',
    priceAccent: 'seu tempo.',
    priceLead: 'Configuramos tudo para você. É só entrar no aplicativo.',
    weekly: 'Semanal',
    monthly: 'Mensal',
    saveBadge: 'ECONOMIZE {n}%+',
    perWeek: '/ semana',
    perMonth: '/ mês',
    saveYear: 'Economize {amount} por ano*',
    flexible: 'Cobrança semanal flexível',
    indTag: 'Pessoal',
    indName: 'Independente',
    indDesc: 'Sua própria assistente de IA. Mais tempo, menos estresse.',
    indFeatures: [
      'Uma assistente de IA personalizada',
      'Sua própria caixa de mensagens',
      'Controles de privacidade pessoais',
      'Notificações privadas no celular',
      'Configuração personalizada',
      'Todos os recursos principais',
    ],
    indCta: 'Começar',
    agTag: 'Mensal',
    agName: 'Agência',
    agDesc: 'Para equipes que gerenciam várias contas.',
    agRate: 'Até 5 perfis',
    agFeatures: [
      'Tudo do plano Independente',
      'Gestão de várias contas',
      'Perfis de IA individuais',
      'Painel centralizado',
      'Acompanhamento dedicado',
      'Todos os recursos principais',
    ],
    agCta: 'Falar com vendas',
    sharedTitle: 'Tudo o que você precisa. Incluído.',
    sharedLead: 'Os benefícios principais, nos dois planos.',
    benefits: [
      ['Assistência de mensagens com IA 24/7', 'hc-zap'],
      ['Inglês, espanhol e português', 'hc-globe'],
      ['Caixa de WhatsApp e SMS', 'hc-chat'],
      ['Fotos e vídeos que você aprova', 'hc-image'],
      ['Comunicação de IA personalizada', 'hc-settings'],
      ['Notificações privadas no celular', 'hc-bell'],
      ['Privacidade e limites pessoais', 'hc-shield'],
      ['Controle manual a qualquer momento', 'hc-hand'],
      ['Configuração feita por nós', 'hc-spark'],
      ['Acompanhamento pessoal', 'hc-headset'],
    ],
    setupStrong: 'Sem configuração complicada. Sem conhecimento técnico.',
    setupRest: 'Nós fazemos o trabalho. É só entrar no aplicativo.',
    priceNote: '*Economia anual em relação a 52 pagamentos semanais. A agência é cobrada por mês.',
    faqEyebrow: 'Tudo o que você precisa saber',
    faqTitle: 'Perguntas frequentes',
    faqCopy: 'Conheça sua assistente antes de se cadastrar.',
    faqs: [
      ['Preciso de conhecimento técnico?', 'Não. Nossa equipe personaliza sua assistente; depois é só entrar no aplicativo.'],
      ['Posso assumir o controle a qualquer momento?', 'Você está no controle: pode pausar a assistente e responder diretamente.'],
      ['Meu número pessoal continuará privado?', 'Seu número pessoal é destinado a notificações privadas, separado da sua caixa de mensagens.'],
      ['Posso escolher como minha IA se comunica?', 'Sim. Informe seu idioma, tom e limites preferidos. As respostas da IA devem ser claramente identificadas.'],
      ['Quais idiomas são compatíveis?', 'HablaChat foi projetado para inglês, espanhol latino-americano e português brasileiro.'],
    ],
    endEyebrow: 'Seu tempo. Suas regras.',
    endTitle: 'Menos mensagens. Menos traduções.',
    endAccent: 'Mais tempo para viver.',
    endCTA: 'Recupere seu tempo',
    privacy: 'Privacidade',
    terms: 'Termos',
    privacyBody: [
      'O HablaChat guarda sua conta, sua linha de mensagens, as mensagens que a assistente gerencia, os dados das reservas e o resultado da verificação de clientes. Guardamos isso para a assistente responder, para você ler a conversa e para as reservas ficarem registradas.',
      'Usamos essas informações para operar sua conta e para enviar e receber WhatsApp e SMS. Não vendemos suas mensagens nem os números dos seus clientes.',
      'Se você nos passar um número pessoal para avisos, ele fica separado da caixa de mensagens.',
      'Você pode pedir o encerramento da conta e a exclusão das mensagens guardadas pelo e-mail do rodapé. Mantemos um registro apenas quando a lei exige.',
    ],
    termsBody: [
      'Ao usar o HablaChat você aceita estes termos. Se não concordar, não use o site nem a assistente.',
      'Você precisa ter 18 anos ou a maioridade do lugar onde está. Você confirma que usar um serviço de reservas para adultos é legal de onde acessa, e que não vai deixar um menor usar sua conta, sua linha ou as mensagens.',
      'Você continua no controle das suas respostas, do seu número e das suas reservas. Pode pausar a assistente e responder você mesmo. Você é responsável pelas informações que passa e pelo que é enviado da sua linha.',
      'Use o HablaChat só para reservas legais entre adultos. Não use se envolver alguém menor de 18 anos, nem para tráfico, exploração, fraude ou assédio. Os dados que você nos passa precisam ser verdadeiros.',
      'Podemos atualizar estes termos. A versão nesta página é a que vale, e continuar usando o HablaChat depois de uma mudança significa que você aceita. O serviço pode ser interrompido para manutenção ou quando a lei exigir.',
      'O HablaChat é um assistente de reservas. Ele não substitui o seu próprio julgamento sobre um cliente.',
    ],
    backTop: 'Voltar ao topo ↑',
    clientChecks: 'Client Verifications',
    legalLine: 'Esta plataforma é apenas um sistema de reservas e está em conformidade com as leis aplicáveis.',
    close: 'Fechar',
  },
};

function Ico({ name }) {
  return (
    <svg aria-hidden="true">
      <use href={`#${name}`} />
    </svg>
  );
}

function Sprite() {
  return (
    <svg className="sprite" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <symbol id="i-chat" viewBox="0 0 24 24"><path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5 9 9 0 0 1-3.3-.6L3 22l1.7-5.5a8.5 8.5 0 1 1 16.3-5Z" /><path d="M8 12h.01M12 12h.01M16 12h.01" strokeWidth="3" /></symbol>
      <symbol id="i-globe" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a15 15 0 0 1 0 18 15 15 0 0 1 0-18Z" /></symbol>
      <symbol id="i-moon" viewBox="0 0 24 24"><path d="M20.9 14A9 9 0 1 1 10 3.1 7 7 0 0 0 20.9 14Z" /><path d="M17 3v6m-3-3h6" /></symbol>
      <symbol id="i-clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l4 2" /></symbol>
      <symbol id="i-filter" viewBox="0 0 24 24"><path d="M4 6h16M7 12h10M10 18h4" /><circle cx="7" cy="6" r="2" fill="currentColor" /><circle cx="16" cy="12" r="2" fill="currentColor" /></symbol>
      <symbol id="i-user" viewBox="0 0 24 24"><circle cx="9" cy="7" r="3.5" /><path d="M2 21v-3a7 7 0 0 1 14 0v3M19 7v8m-4-4h8" /></symbol>
      <symbol id="i-spark" viewBox="0 0 24 24"><path d="M12 2 14.6 9.4 22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6L12 2Z" /></symbol>
      <symbol id="i-phone" viewBox="0 0 24 24"><rect x="6" y="2" width="12" height="20" rx="3" /><path d="M10 5h4M11 19h2" /></symbol>
      <symbol id="i-zap" viewBox="0 0 24 24"><path d="m13 2-9 12h7l-1 8 10-12h-7l1-8Z" /></symbol>
      <symbol id="i-shield" viewBox="0 0 24 24"><path d="M12 2 4 5v7c0 5 4.5 8.5 8 10 3.5-1.5 8-5 8-10V5l-8-3Z" /><path d="m8 12 3 3 5-6" /></symbol>
      <symbol id="i-bell" viewBox="0 0 24 24"><path d="M18 8a6 6 0 1 0-12 0c0 6-2 8-3 9h18c-1-1-3-3-3-9M10 21h4" /></symbol>
      <symbol id="i-image" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="8" cy="9" r="1.5" /><path d="m3 17 6-5 5 4 3-3 4 4" /></symbol>
      <symbol id="i-check" viewBox="0 0 24 24"><path d="m5 12 4 4L19 6" /></symbol>
      <symbol id="i-arrow" viewBox="0 0 24 24"><path d="M4 12h15m-6-6 6 6-6 6" /></symbol>
      <symbol id="hc-check" viewBox="0 0 24 24"><path d="m5 12 4 4 10-10" /></symbol>
      <symbol id="hc-user" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" /><path d="M4 21v-2a8 8 0 0 1 16 0v2" /></symbol>
      <symbol id="hc-users" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5" /><path d="M2 21v-2a7 7 0 0 1 14 0v2M16 5a3.5 3.5 0 0 1 0 7m6 9v-2a7 7 0 0 0-4-6" /></symbol>
      <symbol id="hc-zap" viewBox="0 0 24 24"><path d="m13 2-9 12h7l-1 8 10-12h-7l1-8z" /></symbol>
      <symbol id="hc-globe" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a15 15 0 0 1 0 18 15 15 0 0 1 0-18z" /></symbol>
      <symbol id="hc-chat" viewBox="0 0 24 24"><path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5 9 9 0 0 1-3.3-.6L3 22l1.7-5.5a8.5 8.5 0 1 1 16.3-5z" /><path d="M8 12h.1m3.9 0h.1m3.9 0h.1" strokeWidth="2.9" /></symbol>
      <symbol id="hc-image" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="8" cy="9" r="1.5" /><path d="m3 17 6-5 5 4 3-3 4 4" /></symbol>
      <symbol id="hc-settings" viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16" /><circle cx="8" cy="7" r="2" fill="currentColor" /><circle cx="16" cy="12" r="2" fill="currentColor" /><circle cx="10" cy="17" r="2" fill="currentColor" /></symbol>
      <symbol id="hc-bell" viewBox="0 0 24 24"><path d="M18 8a6 6 0 1 0-12 0c0 6-2 8-3 9h18c-1-1-3-3-3-9M10 21h4" /></symbol>
      <symbol id="hc-shield" viewBox="0 0 24 24"><path d="m12 2-8 3v7c0 5 4.5 8.5 8 10 3.5-1.5 8-5 8-10V5l-8-3z" /><path d="m8 12 3 3 5-6" /></symbol>
      <symbol id="hc-hand" viewBox="0 0 24 24"><path d="M8 12V5a2 2 0 1 1 4 0v6-8a2 2 0 1 1 4 0v8-6a2 2 0 1 1 4 0v9a8 8 0 0 1-8 8h-1a7 7 0 0 1-6-3l-3-4a2 2 0 0 1 3-2l3 3z" /></symbol>
      <symbol id="hc-spark" viewBox="0 0 24 24"><path d="m12 2 2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6z" /></symbol>
      <symbol id="hc-headset" viewBox="0 0 24 24"><path d="M3 13v-2a9 9 0 0 1 18 0v4a5 5 0 0 1-5 5h-3" /><rect x="3" y="11" width="4" height="7" rx="2" /><rect x="17" y="11" width="4" height="7" rx="2" /></symbol>
      <symbol id="hc-arrow" viewBox="0 0 24 24"><path d="M4 12h15m-6-6 6 6-6 6" /></symbol>
    </svg>
  );
}

const LANGS = [
  { code: 'en', flag: '🇬🇧', name: 'English' },
  { code: 'es', flag: '🇪🇸', name: 'Español' },
  { code: 'pt', flag: '🇧🇷', name: 'Português' },
];

function LanguageMenu({ lang, onChange }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const current = LANGS.find((item) => item.code === lang) || LANGS[0];

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className={`language-picker${open ? ' open' : ''}`} ref={rootRef}>
      <button
        type="button"
        className="language-current"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Language: ${current.name}`}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="flag" aria-hidden="true">{current.flag}</span>
        <span className="language-name">{current.name}</span>
        <svg className="language-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      {open && (
        <ul className="language-menu" role="listbox" aria-label="Language">
          {LANGS.map((item) => (
            <li key={item.code}>
              <button
                type="button"
                role="option"
                aria-selected={item.code === lang}
                onClick={() => {
                  onChange(item.code);
                  setOpen(false);
                }}
              >
                <span className="flag" aria-hidden="true">{item.flag}</span>
                {item.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function money(amount) {
  return `£${amount.toLocaleString('en-GB')}`;
}

export default function LandingPage({ onGetStarted, onOpenAdmin = () => {} }) {
  const { language, setLanguage } = useLanguage();
  const lang = COPY[language] ? language : 'en';
  const c = COPY[lang];
  const [period, setPeriod] = useState('monthly');
  const [chatOpen, setChatOpen] = useState(false);
  const [selectedChat, setSelectedChat] = useState(0);
  const [translated, setTranslated] = useState(false);
  const [aiOn, setAiOn] = useState(true);
  const [notice, setNotice] = useState(null);
  const [prices, setPrices] = useState({
    independentWeekly: 45,
    independentMonthly: 130,
    agencyMonthly: 390,
  });
  const dialogRef = useRef(null);
  const independentAmount = period === 'weekly' ? prices.independentWeekly : prices.independentMonthly;
  const yearlySave = prices.independentWeekly * 52 - prices.independentMonthly * 12;
  const savePercent = prices.independentWeekly > 0
    ? Math.floor((1 - (prices.independentMonthly * 12) / (prices.independentWeekly * 52)) * 100)
    : 0;
  const chat = CHATS[selectedChat];
  const translationTarget = chat.original === lang ? (lang === 'en' ? 'es' : 'en') : lang;

  useEffect(() => {
    document.title = `HablaChat — ${c.heroTitle} ${c.heroAccent}`;
  }, [c.heroTitle, c.heroAccent]);

  useEffect(() => {
    getWeeklyCharge()
      .then((data) => {
        if (!data) return;
        setPrices({
          independentWeekly: Number(data.independent_weekly ?? data.weekly_charge ?? 45),
          independentMonthly: Number(data.independent_monthly ?? 130),
          agencyMonthly: Number(data.agency_monthly ?? 390),
        });
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (notice && !dialog.open) dialog.showModal();
    if (!notice && dialog.open) dialog.close();
  }, [notice]);

  const start = (kind) => {
    const plan = kind === 'agency'
      ? 'agency_monthly'
      : period === 'weekly'
        ? 'independent_weekly'
        : 'independent_monthly';
    localStorage.setItem('onboarding_plan', plan);
    localStorage.setItem('onboarding_billing', period);
    onGetStarted();
  };

  return (
    <div className="hc-site">
      <Sprite />
      <a href="#main" className="skip-link">{c.skip}</a>
      <header className="nav-shell">
        <div className="container nav">
          <a className="brand" href="#top" aria-label="HablaChat home">
            <img src="/site/full/logo-rose-gold.png" alt="HablaChat" width="2172" height="724" />
          </a>
          <nav className="desktop-nav" aria-label="Main navigation">
            <a href="#how">{c.navHow}</a>
            <a href="#features">{c.navFeatures}</a>
            <a href="#pricing">{c.navPrice}</a>
            <a href="#faq">FAQ</a>
          </nav>
          <div className="nav-actions">
            <LanguageMenu lang={lang} onChange={setLanguage} />
            <button type="button" className="button button-small button-pink" onClick={onOpenAdmin}>
              {c.login}
            </button>
          </div>
        </div>
      </header>

      <main id="main">
        <section className="hero" id="top">
          <picture className="hero-picture">
            <source srcSet="/site/web/hero.webp" type="image/webp" />
            <img src="/site/full/hero.png" alt={c.photoHero} width="1672" height="941" />
          </picture>
          <div className="hero-shade" />
          <div className="container hero-content">
            <span className="kicker"><span className="pulse" /><span>{c.heroEyebrow}</span></span>
            <h1><span>{c.heroTitle}</span><em>{c.heroAccent}</em></h1>
            <p className="hero-lead">{c.heroLead}</p>
            <p className="hero-copy">{c.heroCopy}</p>
            <div className="hero-cta">
              <a className="button button-pink" href="#pricing">{c.heroCTA} <Ico name="i-arrow" /></a>
              <a className="text-link" href="#demo">{c.seeDemo}</a>
            </div>
            <div className="language-links" aria-label="Choose a language">
              {[['en', '🇬🇧', 'English'], ['es', '🇪🇸', 'Español'], ['pt', '🇧🇷', 'Português']].map(([code, flag, name], index) => (
                <React.Fragment key={code}>
                  {index > 0 && <span className="separator" />}
                  <button type="button" aria-pressed={lang === code} onClick={() => setLanguage(code)}>
                    <span className="flag">{flag}</span> {name}
                  </button>
                </React.Fragment>
              ))}
            </div>
          </div>
          <div className="hero-caption"><span className="pulse" /><span>{c.heroTag}</span></div>
        </section>

        <section className="pain-strip" aria-labelledby="pain-heading">
          <div className="container pain-grid">
            <div className="pain-heading">
              <span className="kicker">{c.painEyebrow}</span>
              <h2 id="pain-heading"><span>{c.painTitle}</span><br /><em>{c.painAccent}</em></h2>
            </div>
            {c.pains.map((label, index) => (
              <div className="pain-card" key={label}>
                <Ico name={c.painIcons[index]} />
                <span>{label}</span>
              </div>
            ))}
          </div>
        </section>

        <section id="how" className="solution section">
          <div className="container solution-grid">
            <div className="lifestyle">
              <picture>
                <source srcSet="/site/web/lifestyle.webp" type="image/webp" />
                <img src="/site/full/lifestyle.png" alt={c.photoLife} width="1024" height="1536" />
              </picture>
              <div className="lifestyle-overlay">
                <span className="kicker">{c.lifeTag}</span>
                <strong>{c.lifeTitle}</strong>
              </div>
            </div>
            <div className="solution-copy">
              <span className="kicker">{c.solutionEyebrow}</span>
              <h2><span>{c.solutionTitle}</span><em>{c.solutionAccent}</em></h2>
              <p>{c.solutionCopy}</p>
              <ol className="steps">
                {c.steps.map(([title, body, icon]) => (
                  <li key={title}>
                    <div className="step-icon"><Ico name={icon} /></div>
                    <div><strong>{title}</strong><span>{body}</span></div>
                  </li>
                ))}
              </ol>
              <a href="#pricing" className="text-link pink-link">{c.solutionCTA} <Ico name="i-arrow" /></a>
            </div>
            <div className="demo-area" id="demo">
              <div className="demo-orbit" />
              <div className="phone" aria-label="Interactive messaging interface demonstration">
                <div className="phone-top"><span>9:41</span><span className="phone-notch" /><span>● ▰</span></div>
                <div className="phone-head">
                  <span className="phone-brand">✦ Habla<span>Chat</span></span>
                  <span className={`ai-status${aiOn ? '' : ' paused'}`}>
                    <i /><span>{aiOn ? c.aiActive : c.paused}</span>
                  </span>
                </div>
                <div className="phone-tabs">
                  <button type="button" aria-pressed={!chatOpen} onClick={() => setChatOpen(false)}>{c.inbox}</button>
                  <button type="button" aria-pressed={chatOpen} onClick={() => setChatOpen(true)}>{c.conversation}</button>
                </div>
                <div className="phone-panel" hidden={chatOpen}>
                  {CHATS.map((item, index) => (
                    <button
                      className="message-row"
                      type="button"
                      key={item.name}
                      onClick={() => {
                        setSelectedChat(index);
                        setTranslated(false);
                        setChatOpen(true);
                      }}
                    >
                      <span className={`avatar ${item.avatar}`}>{item.initials}</span>
                      <span><b>{item.name}</b><small>{item.incoming[lang]}</small></span>
                      <span className="message-meta">{item.time}{item.badge ? <i>{item.badge}</i> : null}</span>
                    </button>
                  ))}
                  <div className="phone-tip"><Ico name="i-globe" /><span>{c.phoneTip}</span></div>
                </div>
                <div className="phone-panel" hidden={!chatOpen}>
                  <div className="chat-person">{chat.name}</div>
                  <div className="bubble incoming">{chat.incoming[chat.original]}</div>
                  <div className="bubble outgoing">
                    <span>{chat.outgoing[chat.original]}</span>
                    <small>{c.aiReply}</small>
                  </div>
                  <button className="translation-toggle" type="button" aria-expanded={translated} onClick={() => setTranslated((value) => !value)}>
                    <Ico name="i-globe" />
                    <span>{translated ? c.hideTranslation : c.translate}</span>
                  </button>
                  <div className="translated" hidden={!translated}>
                    {c.languages[translationTarget]}: {chat.incoming[translationTarget]}
                  </div>
                </div>
                <button className="phone-button" type="button" onClick={() => setAiOn((value) => !value)}>
                  {aiOn ? c.pause : c.resume}
                </button>
                <div className="phone-bottom"><span className="phone-home" /></div>
              </div>
              <div className="demo-badge"><Ico name="i-shield" /><span>{c.demoBadge}</span></div>
              <p className="demo-label">{c.demoLabel}</p>
            </div>
          </div>
        </section>

        <section className="features-section" id="features">
          <div className="container">
            <div className="features">
              {c.features.map(([title, body, icon]) => (
                <article key={title}>
                  <Ico name={icon} />
                  <strong>{title}</strong>
                  <p>{body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="pricing" aria-labelledby="hc-heading">
          <div className="hc-container">
            <header className="hc-header">
              <div className="hc-kicker">{c.priceEyebrow}</div>
              <h2 id="hc-heading">{c.priceTitle} <em>{c.priceAccent}</em></h2>
              <p>{c.priceLead}</p>
              <div className="hc-toggle" role="group" aria-label="Billing frequency">
                <button type="button" aria-pressed={period === 'weekly'} onClick={() => setPeriod('weekly')}>{c.weekly}</button>
                <button type="button" aria-pressed={period === 'monthly'} onClick={() => setPeriod('monthly')}>
                  {c.monthly} <span className="hc-save">{savePercent > 0 ? c.saveBadge.replace('{n}', savePercent) : c.monthly}</span>
                </button>
              </div>
            </header>
            <div className="hc-plans">
              <article className="hc-card hc-card--primary">
                <div className="hc-card-header">
                  <span className="hc-symbol"><Ico name="hc-user" /></span>
                  <span className="hc-tag hc-tag--pink">{c.indTag}</span>
                </div>
                <h3>{c.indName}</h3>
                <p className="hc-description">{c.indDesc}</p>
                <div className="hc-price" aria-live="polite">
                  <span className="hc-amount">{money(independentAmount)}</span>
                  <span className="hc-period">{period === 'monthly' ? c.perMonth : c.perWeek}</span>
                </div>
                <p className="hc-rate-label">{period === 'monthly' && yearlySave > 0 ? c.saveYear.replace('{amount}', money(yearlySave)) : c.flexible}</p>
                <ul>
                  {c.indFeatures.map((item) => (
                    <li key={item}><Ico name="hc-check" />{item}</li>
                  ))}
                </ul>
                <button className="hc-action" type="button" onClick={() => start('independent')}>
                  {c.indCta} <Ico name="hc-arrow" />
                </button>
              </article>
              <article className="hc-card">
                <div className="hc-card-header">
                  <span className="hc-symbol"><Ico name="hc-users" /></span>
                  <span className="hc-tag">{c.agTag}</span>
                </div>
                <h3>{c.agName}</h3>
                <p className="hc-description">{c.agDesc}</p>
                <div className="hc-price" aria-live="polite">
                  <span className="hc-amount">{money(prices.agencyMonthly)}</span>
                  <span className="hc-period">{c.perMonth}</span>
                </div>
                <p className="hc-rate-label">{c.agRate}</p>
                <ul>
                  {c.agFeatures.map((item) => (
                    <li key={item}><Ico name="hc-check" />{item}</li>
                  ))}
                </ul>
                <button className="hc-action hc-action--outline" type="button" onClick={() => start('agency')}>
                  {c.agCta} <Ico name="hc-arrow" />
                </button>
              </article>
            </div>
            <div className="hc-shared">
              <div className="hc-shared-header">
                <h3>{c.sharedTitle}</h3>
                <p>{c.sharedLead}</p>
              </div>
              <ul className="hc-benefits">
                {c.benefits.map(([label, icon]) => (
                  <li key={label}>
                    <span className="hc-benefit-icon"><Ico name={icon} /></span>
                    {label}
                  </li>
                ))}
              </ul>
              <div className="hc-setup">
                <Ico name="hc-spark" />
                <span><strong>{c.setupStrong}</strong><br />{c.setupRest}</span>
              </div>
            </div>
            <p className="hc-note">{c.priceNote}</p>
          </div>
        </section>

        <section className="faq section" id="faq">
          <div className="container faq-grid">
            <div>
              <span className="kicker">{c.faqEyebrow}</span>
              <h2>{c.faqTitle}</h2>
              <p>{c.faqCopy}</p>
            </div>
            <div className="faq-list">
              {c.faqs.map(([question, answer]) => (
                <details key={question}>
                  <summary>{question}</summary>
                  <p>{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="final-cta">
          <div className="container final-inner">
            <div>
              <span className="kicker">{c.endEyebrow}</span>
              <h2><span>{c.endTitle}</span><em>{c.endAccent}</em></h2>
            </div>
            <a href="#pricing" className="button button-pink">{c.endCTA} <Ico name="i-arrow" /></a>
          </div>
        </section>
      </main>

      <footer>
        <div className="container footer-grid">
          <a className="brand footer-brand" href="#top">
            <img src="/site/full/logo-rose-gold.png" alt="HablaChat" width="2172" height="724" />
          </a>
          <span>© {new Date().getFullYear()} HablaChat</span>
          <div className="footer-links">
            <button type="button" onClick={onOpenAdmin}>{c.login}</button>
            <button type="button" onClick={() => setNotice('privacy')}>{c.privacy}</button>
            <button type="button" onClick={() => setNotice('terms')}>{c.terms}</button>
            <a href="#top">{c.backTop}</a>
          </div>
        </div>
        <div className="container footer-extra">
          <div className="verify-lockup">
            <img src="/client-verifications.png" alt="" />
            <span>{c.clientChecks}</span>
          </div>
          <div className="footer-contact">
            <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
            <a href={`tel:+44${CONTACT_PHONE.slice(1)}`}>Tel. {CONTACT_PHONE}</a>
            <span>{c.legalLine}</span>
          </div>
        </div>
      </footer>

      <dialog
        ref={dialogRef}
        onClose={() => setNotice(null)}
        onClick={(event) => {
          if (event.target === dialogRef.current) setNotice(null);
        }}
      >
        <div className="modal-content">
          <button className="modal-close" type="button" aria-label={c.close} onClick={() => setNotice(null)}>×</button>
          <span className="kicker">HablaChat</span>
          <h2>{notice === 'terms' ? c.terms : c.privacy}</h2>
          {(notice === 'terms' ? c.termsBody : c.privacyBody).map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>
      </dialog>
    </div>
  );
}
