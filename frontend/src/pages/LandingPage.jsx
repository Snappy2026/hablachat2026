import React from 'react';
import { useLanguage } from '../context/LanguageContext';

const COPY = {
  en: {
    eyebrow: 'YOUR PERSONAL AI ASSISTANT',
    line1: 'Your voice.',
    line2: 'Your language.',
    line3: 'Your AI.',
    subtitle: 'AI messaging that sounds like you.',
    description:
      'Manage conversations in your own language. Personalise your assistant and communicate naturally in English while staying in control.',
    cta: 'Meet Your AI Assistant →',
    priceSuffix: 'per week · English, Spanish & Portuguese',
    signIn: 'Sign In',
    feature1: 'Speak your language',
    detail1: 'Manage your multilingual inbox without constantly translating messages.',
    feature2: 'Your personality',
    detail2: "Personalise your assistant's tone and communication preferences.",
    valueLine: 'Replies to your messages, speaks to your clients, can send them photos & book them in.',
    valueTag: 'Save money and work smart.',
  },
  es: {
    eyebrow: 'TU ASISTENTE PERSONAL DE IA',
    line1: 'Tu voz.',
    line2: 'Tu idioma.',
    line3: 'Tu IA.',
    subtitle: 'Una IA que escribe con tu estilo.',
    description:
      'Gestiona tus conversaciones en tu propio idioma. Personaliza tu asistente y comunícate en inglés natural sin perder el control.',
    cta: 'Conoce tu asistente de IA →',
    priceSuffix: 'por semana · Inglés, español y portugués',
    signIn: 'Iniciar sesión',
    feature1: 'Habla tu idioma',
    detail1: 'Gestiona tus mensajes sin traducir constantemente.',
    feature2: 'Tu personalidad',
    detail2: 'Personaliza el tono y el estilo de comunicación.',
    valueLine: 'Responde tus mensajes, habla con tus clientes, puede enviarles fotos y agendarlos.',
    valueTag: 'Ahorra dinero y trabaja inteligente.',
  },
  pt: {
    eyebrow: 'SUA ASSISTENTE PESSOAL DE IA',
    line1: 'Sua voz.',
    line2: 'Seu idioma.',
    line3: 'Sua IA.',
    subtitle: 'Uma IA que escreve do seu jeito.',
    description:
      'Gerencie suas conversas no seu idioma. Personalize sua assistente e comunique-se em inglês natural sem perder o controle.',
    cta: 'Conheça sua assistente de IA →',
    priceSuffix: 'por semana · Inglês, espanhol e português',
    signIn: 'Entrar',
    feature1: 'Fale seu idioma',
    detail1: 'Gerencie suas mensagens sem precisar traduzir o tempo todo.',
    feature2: 'Sua personalidade',
    detail2: 'Personalize o tom e o estilo de comunicação.',
    valueLine: 'Responde suas mensagens, fala com seus clientes, pode enviar fotos e agendá-los.',
    valueTag: 'Economize dinheiro e trabalhe de forma inteligente.',
  },
};

export default function LandingPage({ onGetStarted, weeklyCharge, onOpenAdmin = () => {} }) {
  const { language, setLanguage, supportedLanguages } = useLanguage();
  const langKey = COPY[language] ? language : 'en';
  const c = COPY[langKey];
  const displayPrice = weeklyCharge ? Number(weeklyCharge).toFixed(0) : '45';

  return (
    <div
      className="min-h-screen bg-[#10090e] text-[#fff5f8] flex flex-col"
      style={{ fontFamily: '"KalenorOX", "Inter", sans-serif' }}
    >
      {/* Top Navigation */}
      <nav className="w-[min(1180px,92%)] mx-auto flex items-center justify-between py-6 gap-3">
        <div
          className="text-[24px] sm:text-[28px] font-medium leading-none tracking-tight"
          style={{ fontFamily: '"KalenorOX", sans-serif' }}
        >
          <span className="text-[#e88baa]">✦</span> HablaChat
        </div>

        <div className="flex items-center gap-2.5">
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            aria-label="Language"
            className="bg-[#29121f] text-[#fff5f8] border border-white/10 rounded-[20px] px-3.5 py-2 text-xs font-medium focus:outline-none focus:border-[#e88baa] cursor-pointer"
          >
            {supportedLanguages.map((l) => (
              <option key={l.code} value={l.code} className="bg-[#170e17] text-[#fff5f8]">
                {l.flag} {l.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onOpenAdmin}
            className="bg-[#29121f] hover:border-[#e88baa] text-[#fff5f8] border border-white/10 rounded-[20px] px-4 py-2 text-xs font-semibold transition cursor-pointer"
          >
            {c.signIn}
          </button>
        </div>
      </nav>

      {/* Hero Section */}
      <section
        className="py-12 sm:py-20 bg-cover bg-no-repeat bg-[position:65%_center] sm:bg-right"
        style={{
          backgroundImage: `linear-gradient(90deg, #10090e 10%, rgba(16, 9, 14, 0.5) 70%), url('/hero.jpg')`,
        }}
      >
        <div className="w-[min(1180px,92%)] mx-auto">
          <div className="text-[#e88baa] text-xs tracking-[3px] font-semibold uppercase">
            {c.eyebrow}
          </div>

          <h1
            className="font-medium my-6 leading-[1.02] tracking-tight"
            style={{
              fontFamily: '"KalenorOX", sans-serif',
              fontSize: 'clamp(44px, 6.2vw, 84px)',
            }}
          >
            <span>{c.line1}</span>
            <br />
            <span>{c.line2}</span>
            <br />
            <span className="text-[#e88baa]">{c.line3}</span>
          </h1>

          <h3 className="text-base sm:text-lg font-semibold text-[#fff5f8] mb-2">
            {c.subtitle}
          </h3>
          <p className="max-w-[540px] leading-[1.8] text-[#c9b0bd] text-sm sm:text-base">
            {c.description}
          </p>

          <button
            type="button"
            onClick={onGetStarted}
            className="w-full sm:w-auto text-center inline-block px-7 py-4 bg-[#e88baa] hover:bg-[#f09bb7] text-[#211019] rounded-[40px] font-bold text-sm mt-5 transition active:scale-95 cursor-pointer"
          >
            {c.cta}
          </button>

          <p className="max-w-[540px] leading-[1.8] text-[#c9b0bd] text-xs sm:text-sm mt-3">
            £{displayPrice} {c.priceSuffix}
          </p>
        </div>
      </section>

      {/* Value Statement */}
      <section className="w-[min(1180px,92%)] mx-auto py-10">
        <div
          className="p-7 sm:p-10 rounded-[20px] border border-white/10 text-center"
          style={{ background: 'linear-gradient(145deg, #29121f, #170e17)' }}
        >
          <p className="text-[#fff5f8] text-lg sm:text-2xl font-medium leading-[1.5] max-w-3xl mx-auto">
            {c.valueLine}
          </p>
          <p className="text-[#e88baa] text-base sm:text-xl font-medium mt-3">
            {c.valueTag}
          </p>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-white/10 py-7 text-[#c9b0bd] text-sm">
        <div className="w-[min(1180px,92%)] mx-auto flex items-center justify-between">
          <span>
            <span className="text-[#e88baa]">✦</span> HablaChat
          </span>
          <button
            type="button"
            onClick={onOpenAdmin}
            className="text-xs text-[#c9b0bd] hover:text-[#fff5f8] transition cursor-pointer"
          >
            {c.signIn}
          </button>
        </div>
      </footer>
    </div>
  );
}
