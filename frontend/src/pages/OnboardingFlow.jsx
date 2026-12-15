import React, { useState, useEffect } from 'react';
import {
  User, Mail, Check, ArrowRight, ArrowLeft, Loader2,
  Sparkles, CheckCircle, AlertCircle, Smartphone, CreditCard, ShieldCheck
} from 'lucide-react';
import {
  registerBusiness, getWeeklyCharge, createStripeCheckoutSession, claimTrial
} from '../services/api';

const PAYMENTS_ENABLED = true;
import ReplyWizard from '../components/ReplyWizard';

const STEPS = [
  { id: 1, label: 'Account & Plan' },
  { id: 2, label: 'Pay & Activate' },
  { id: 3, label: '6-Step Setup' },
];

export default function OnboardingFlow({ onComplete, onBack }) {
  const urlParams = new URLSearchParams(window.location.search);
  const initialStep = urlParams.get('step') === '3' || urlParams.get('status') === 'success' ? 3 : 1;

  const [currentStep, setCurrentStep] = useState(initialStep);
  const [error, setError] = useState(null);

  // Step 1 — Account & Plan
  const [modelName, setModelName] = useState(() => localStorage.getItem('onboarding_model_name') || '');
  const [email, setEmail] = useState(() => localStorage.getItem('onboarding_email') || '');
  const [passcode, setPasscode] = useState(() => localStorage.getItem('user_custom_pin') || '1234');
  const [selectedPlan, setSelectedPlan] = useState(() => localStorage.getItem('onboarding_plan') || 'independent_weekly');
  const [clientId, setClientId] = useState(null);
  const [trialToken] = useState(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('trial');
    if (fromUrl) sessionStorage.setItem('trial_token', fromUrl);
    return sessionStorage.getItem('trial_token') || '';
  });
  const onTrial = Boolean(trialToken);

  // Pricing loaded from backend
  const [pricing, setPricing] = useState({
    independent_weekly: 45.00,
    independent_monthly: 130.00,
    agency_monthly: 100.00,
  });

  // Step 2 — Payment
  const [activating, setActivating] = useState(false);

  useEffect(() => {
    getWeeklyCharge()
      .then((d) => {
        if (d) {
          setPricing({
            independent_weekly: Number(d.independent_weekly ?? d.weekly_charge ?? 45.00),
            independent_monthly: Number(d.independent_monthly ?? 130.00),
            agency_monthly: Number(d.agency_monthly ?? 100.00),
          });
        }
      })
      .catch(() => {});
  }, []);

  const planOptions = [
    {
      id: 'independent_weekly',
      group: 'Independent Model',
      label: 'Weekly Pass',
      price: pricing.independent_weekly,
      period: '/ week',
      desc: '1 WhatsApp + SMS line · 24/7 AI replies',
    },
    {
      id: 'independent_monthly',
      group: 'Independent Model',
      label: 'Monthly Pass',
      price: pricing.independent_monthly,
      period: '/ month',
      desc: '1 WhatsApp + SMS line · Best value',
    },
    {
      id: 'agency_monthly',
      group: 'Agency',
      label: 'Monthly Agency',
      price: pricing.agency_monthly,
      period: '/ month each model',
      desc: '£100 / month each model · Full agency control',
    },
  ];

  const activePlan = planOptions.find((p) => p.id === selectedPlan) || planOptions[0];

  // Step 1 Handler
  const handleStep1Submit = (e) => {
    e.preventDefault();
    if (!modelName.trim() || !email.trim()) {
      setError('Please enter your Stage Name and Email.');
      return;
    }
    setError(null);
    localStorage.setItem('onboarding_model_name', modelName.trim());
    localStorage.setItem('onboarding_email', email.trim());
    localStorage.setItem('user_custom_pin', passcode || '1234');
    localStorage.setItem('onboarding_plan', selectedPlan);

    registerBusiness({
      model_name: modelName.trim(),
      email: email.trim(),
      address: 'Configured in Setup',
      postcode: 'UK',
      passcode: passcode || '1234',
      plan_type: selectedPlan,
      affiliate_code: localStorage.getItem('hablachat_ref') || '',
    })
      .then((client) => {
        if (client?.id) setClientId(client.id);
      })
      .catch((err) => console.warn('Background registration:', err));

    setCurrentStep(2);
  };

  // Step 2 Handler — Pay first, then open 6-step setup
  const handlePayNow = async () => {
    setActivating(true);
    setError(null);
    const emailToUse = email.trim() || localStorage.getItem('onboarding_email') || 'client@hablachat.app';

    try {
      if (onTrial) {
        const res = await claimTrial({
          token: trialToken,
          model_name: (modelName || localStorage.getItem('onboarding_model_name') || '').trim(),
          email: emailToUse,
          passcode: passcode || localStorage.getItem('user_custom_pin') || '1234',
          plan_type: selectedPlan,
          affiliate_code: localStorage.getItem('hablachat_ref') || '',
        });
        if (res?.access_token) {
          localStorage.setItem('auth_token', res.access_token);
          localStorage.setItem('admin_authenticated', 'true');
          localStorage.setItem('is_master_admin', 'false');
          if (res.email) localStorage.setItem('onboarding_email', res.email);
          if (res.model_name) localStorage.setItem('onboarding_model_name', res.model_name);
        }
        sessionStorage.removeItem('trial_token');
        if (onComplete) onComplete('settings');
        else setCurrentStep(3);
        return;
      }

      const stripeRes = await createStripeCheckoutSession({
        client_id: clientId || 1,
        email: emailToUse,
        payment_method: 'card',
        card_last4: '4242',
        plan_type: activePlan.id,
        amount: activePlan.price,
        currency: 'GBP',
      });

      if (stripeRes?.checkout_url) {
        window.location.href = stripeRes.checkout_url;
        return;
      }

      const stripeError = stripeRes?.error;
      const message = typeof stripeError === 'string'
        ? stripeError
        : stripeError?.message || 'Payment could not be started. Please try again.';
      setError(message);
      return;
    } catch (err) {
      const detail =
        err.response?.data?.detail ||
        err.response?.data?.error?.message ||
        err.message ||
        'Payment could not be started. Please try again.';
      setError(typeof detail === 'string' ? detail : JSON.stringify(detail));
    } finally {
      setActivating(false);
    }
  };

  const [setupReady, setSetupReady] = useState(false);
  const [setupHint, setSetupHint] = useState('Save rates and your line before going live.');

  const finishOnboarding = (force = false) => {
    if (!force && !setupReady) {
      setSetupHint('Add at least one rate and your SIM / WhatsApp line, then Save My Replies.');
      return;
    }
    localStorage.removeItem('hc_need_setup');
    if (onComplete) onComplete();
  };

  return (
    <div className="min-h-screen bg-[#100a0e] text-[#fff5f7] p-4 sm:p-6 font-sans flex flex-col justify-between max-w-xl mx-auto relative">
      <div>
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2.5">
            {onBack && (
              <button
                type="button"
                onClick={() => {
                  sessionStorage.removeItem('trial_token');
                  if (onBack) onBack();
                }}
                className="w-8 h-8 rounded-xl bg-[#1c131c] border border-[#49303d] hover:border-[#ed87a5] flex items-center justify-center text-[#bfb0b9] hover:text-[#fff5f7] transition"
                aria-label="Back"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <img src="/site/full/logo-rose-gold.png" alt="HablaChat" className="h-9 w-auto max-w-[168px] object-contain" />
          </div>
          <span className="text-xs text-[#bfb0b9] font-medium">Step {currentStep} of 3</span>
        </div>

        {/* Progress Bar */}
        <div className="flex items-center justify-center gap-2 mb-7 px-2">
          {STEPS.map((step, i) => (
            <React.Fragment key={step.id}>
              <div className="flex flex-col items-center gap-1">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold border transition-all ${
                    currentStep > step.id
                      ? 'bg-[#ed87a5] border-[#ed87a5] text-[#100a0e]'
                      : currentStep === step.id
                      ? 'bg-[#351e2b] border-[#ed87a5] text-[#fff5f7]'
                      : 'bg-[#1c131c] border-[#49303d] text-[#bfb0b9]/60'
                  }`}
                >
                  {currentStep > step.id ? <Check className="w-4 h-4" /> : step.id}
                </div>
                <span className={`text-[10px] font-medium ${currentStep >= step.id ? 'text-[#ed87a5]' : 'text-[#bfb0b9]/50'}`}>
                  {step.label}
                </span>
              </div>
              {i < STEPS.length - 1 && (
                <div className={`flex-1 h-0.5 rounded-full mb-5 ${currentStep > step.id ? 'bg-[#ed87a5]' : 'bg-[#49303d]'}`} />
              )}
            </React.Fragment>
          ))}
        </div>

        {/* Error Banner */}
        {error && (
          <div className="mb-5 p-3.5 bg-rose-950/50 border border-rose-700/60 rounded-xl flex items-center gap-2.5 text-rose-200 text-xs">
            <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-400" />
            <span className="flex-1 font-medium">{error}</span>
            <button type="button" onClick={() => setError(null)} className="text-rose-300 hover:text-white font-bold text-sm">
              ×
            </button>
          </div>
        )}

        {/* STEP 1: Account & Plan */}
        {currentStep === 1 && (
          <form onSubmit={handleStep1Submit} className="space-y-4">
            <div className="text-center mb-4">
              <h2 className="hc-serif text-2xl font-semibold text-[#fff5f7] mb-1">Create Your Account</h2>
              <p className="text-xs text-[#bfb0b9]">Pick your plan first, then configure your AI replies right after</p>
            </div>

            <div className="bg-[#1c131c]/90 border border-[#49303d] rounded-2xl p-4 space-y-3">
              <div>
                <label className="text-[11px] font-medium text-[#bfb0b9] mb-1 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-[#ed87a5]" /> Stage Name *
                </label>
                <input
                  type="text"
                  value={modelName}
                  onChange={(e) => setModelName(e.target.value)}
                  placeholder="e.g. Anna"
                  required
                  className="w-full bg-[#100a0e]/70 border border-[#49303d] rounded-xl px-3.5 py-2.5 text-xs text-[#fff5f7] placeholder:text-[#bfb0b9]/40 focus:outline-none focus:border-[#ed87a5]"
                />
              </div>

              <div>
                <label className="text-[11px] font-medium text-[#bfb0b9] mb-1 flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-[#ed87a5]" /> Email Address *
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. anna@example.com"
                  required
                  className="w-full bg-[#100a0e]/70 border border-[#49303d] rounded-xl px-3.5 py-2.5 text-xs text-[#fff5f7] placeholder:text-[#bfb0b9]/40 focus:outline-none focus:border-[#ed87a5]"
                />
              </div>

              <div>
                <label className="text-[11px] font-medium text-[#bfb0b9] mb-1 flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5 text-[#ed87a5]" /> Create Password or 4-Digit PIN *
                </label>
                <input
                  type="password"
                  minLength={4}
                  maxLength={32}
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Min 4 characters or PIN"
                  required
                  className="w-full bg-[#100a0e]/70 border border-[#49303d] rounded-xl px-3.5 py-2.5 text-xs text-[#fff5f7] font-semibold focus:outline-none focus:border-[#ed87a5]"
                />
                <p className="text-[10px] text-[#bfb0b9]/70 mt-1">Used with your email to sign in on any device.</p>
              </div>
            </div>

            {/* Plan Picker */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#f5a9bf]">Choose Your Membership Plan</p>
              <div className="grid grid-cols-2 gap-2">
                {planOptions.map((plan) => {
                  const active = selectedPlan === plan.id;
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => setSelectedPlan(plan.id)}
                      className={`relative text-left px-2.5 py-2 rounded-xl border transition ${
                        active
                          ? 'bg-[#351e2b] border-[#ed87a5]'
                          : 'bg-[#1c131c]/80 border-[#49303d] hover:border-[#a75b75]'
                      }`}
                    >
                      {active && <CheckCircle className="absolute top-1.5 right-1.5 w-3.5 h-3.5 text-[#ed87a5]" />}
                      <span className="block pr-4 text-[9px] uppercase tracking-wide font-semibold leading-tight text-[#ed87a5]">{plan.group}</span>
                      <div className="mt-1 flex items-baseline gap-1">
                        <span className="text-sm font-bold text-[#fff5f7]">£{plan.price.toFixed(2)}</span>
                        <span className="text-[10px] text-[#bfb0b9]">{plan.period}</span>
                      </div>
                      <p className="text-[11px] font-semibold text-[#fff5f7] leading-tight">{plan.label}</p>
                      <p className="text-[10px] text-[#bfb0b9] mt-0.5 leading-snug">{plan.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              className="hc-primary w-full font-bold text-sm py-3.5 rounded-xl shadow-lg transition-all active:scale-95 flex items-center justify-center gap-1.5 mt-4"
            >
              <span>{onTrial ? 'Continue' : 'Continue to Payment'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}

        {/* STEP 2: Pay & Activate */}
        {currentStep === 2 && (
          <div className="space-y-4">
            <div className="text-center mb-4">
              <h2 className="hc-serif text-2xl font-semibold text-[#fff5f7] mb-1">{onTrial ? '24-hour trial' : 'Activate Membership'}</h2>
              <p className="text-xs text-[#bfb0b9]">{onTrial ? 'This link includes 24 hours on 07562859247. No payment is taken.' : 'Complete payment to unlock your 6-step AI setup'}</p>
            </div>

            <div className="bg-[#1c131c]/90 border border-[#49303d] rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#49303d]">
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-[#ed87a5] font-semibold block">
                    {activePlan.group}
                  </span>
                  <span className="text-sm font-bold text-[#fff5f7]">{activePlan.label}</span>
                </div>
                <div className="text-right">
                  <span className="text-xl font-bold text-[#fff5f7]">£{activePlan.price.toFixed(2)}</span>
                  <span className="text-xs text-[#bfb0b9] block">{activePlan.period}</span>
                </div>
              </div>

              <div className="space-y-1.5 text-xs text-[#bfb0b9]">
                <p className="flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-[#ed87a5]" /> 24/7 WhatsApp &amp; SMS AI replies</p>
                <p className="flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-[#ed87a5]" /> Instant booking SMS alerts to your phone</p>
                <p className="flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-[#ed87a5]" /> Entrance video &amp; profile photo auto-sending</p>
              </div>

              <button
                type="button"
                onClick={handlePayNow}
                disabled={activating}
                className="hc-primary w-full font-bold text-sm py-3.5 rounded-xl shadow-xl transition-all active:scale-95 flex items-center justify-center gap-2"
              >
                {activating ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>{onTrial ? 'Opening your trial...' : 'Processing Payment...'}</span>
                  </>
                ) : (
                  <>
                    <CreditCard className="w-5 h-5" />
                    <span>{onTrial ? 'Start 24-hour trial' : `Pay £${activePlan.price.toFixed(2)} & Continue to Setup`}</span>
                  </>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={() => { setCurrentStep(1); setError(null); }}
              className="w-full bg-[#1c131c] hover:border-[#ed87a5] text-[#bfb0b9] font-medium text-xs py-2.5 rounded-xl border border-[#49303d] transition flex items-center justify-center gap-1"
            >
              <ArrowLeft className="w-4 h-4" /> Back to Account &amp; Plan
            </button>
          </div>
        )}

        {/* STEP 3: 6-Step Guided Reply Setup (Post-Payment) */}
        {currentStep === 3 && (
          <div className="space-y-4">
            <div className="text-center mb-2">
              <h2 className="hc-serif text-2xl font-semibold text-[#fff5f7] mb-1">You&apos;re paid — finish setup</h2>
              <p className="text-xs text-[#bfb0b9]">Save rates and your line so clients get real replies</p>
            </div>

            <div className="rounded-xl border border-[#49303d] bg-[#161016] px-3 py-2.5 space-y-1.5 text-[11px]">
              <p className={`font-semibold ${setupReady ? 'text-emerald-300' : 'text-[#f5a9bf]'}`}>
                {setupReady ? 'Ready to go live' : setupHint}
              </p>
              <ul className="text-[#bfb0b9] space-y-0.5 list-disc pl-4">
                <li>Rates (30 min or 1 hour)</li>
                <li>Assigned SIM or WhatsApp instance</li>
                <li>Save My Replies on the last step</li>
              </ul>
            </div>

            <ReplyWizard
              compact
              clientId={clientId}
              modelName={modelName}
              initialLine={typeof window !== 'undefined' ? (localStorage.getItem('purchased_phone_number') || '') : ''}
              multiGirl={selectedPlan === 'agency_monthly'}
              onSaved={(res) => {
                const wiz = res?.wizard || {};
                const hasRate = Boolean(
                  (wiz.rate_30 || '').toString().trim()
                  || (wiz.rate_60 || '').toString().trim()
                  || (wiz.rate_15 || '').toString().trim()
                );
                const hasLine = Boolean(
                  (res?.line_number || localStorage.getItem('purchased_phone_number') || '').toString().trim()
                  || (res?.whatsapp_instance || '').toString().trim()
                );
                if (hasRate && hasLine) {
                  setSetupReady(true);
                  setSetupHint('Saved. You can open the dashboard.');
                  finishOnboarding(true);
                } else {
                  setSetupReady(false);
                  setSetupHint(
                    !hasRate
                      ? 'Add a rate, then save again before going live.'
                      : 'Add your SIM line or WhatsApp instance, then save again.'
                  );
                }
              }}
            />

            <button
              type="button"
              onClick={() => finishOnboarding(false)}
              disabled={!setupReady}
              className="w-full bg-[#1c131c] hover:border-[#ed87a5] text-[#f5a9bf] font-semibold text-xs py-3 rounded-xl border border-[#49303d] transition flex items-center justify-center gap-1.5 disabled:opacity-40"
            >
              <span>Go to My Dashboard</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

      </div>
    </div>
  );
}
