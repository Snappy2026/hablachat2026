import React, { useState, useEffect } from 'react';
import { AlertCircle, Save, ChevronRight, ArrowLeft } from 'lucide-react';
import { getSettings, updateSettings, getReplyPatterns, createReplyPattern, deleteReplyPattern, getOnboardingStatus, getAllClients, updateClientStatus, updateClientPhone, updateClientPasscode, updateClientPlan, updateClientGirlLine, deleteClientProfile, getWeeklyCharge, updateWeeklyCharge, getTrialLink, rotateTrialLink, getAffiliates, createAffiliate, deleteAffiliate, getVivastreetStatus, connectVivastreet, getReceivedPayments, refundPayment, getClientProfiles } from '../services/api';

import { useLanguage } from '../context/LanguageContext';
import ReplyWizard, { cacheSetupProfiles, readSetupCache } from '../components/ReplyWizard';

const PLAN_OPTIONS = [
  { id: 'independent_weekly', label: 'Independent weekly' },
  { id: 'independent_monthly', label: 'Independent monthly' },
  { id: 'agency_monthly', label: 'Agency' },
];

function SetupChips({ missing = [], ready = false }) {
  if (ready) {
    return <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border bg-emerald-500/20 text-emerald-300 border-emerald-500/40 whitespace-nowrap">Ready</span>;
  }
  const label = missing.length === 1 ? `Needs ${missing[0]}` : `Needs ${missing.length || 'setup'}`;
  return (
    <span
      title={missing.map((item) => `Needs ${item}`).join(', ')}
      className="text-[10px] font-bold px-2 py-0.5 rounded-full border bg-rose-500/15 text-rose-200 border-rose-500/40 whitespace-nowrap"
    >
      {label}
    </span>
  );
}

export default function SettingsPage({ onOpenChats = () => {} }) {
  const { t } = useLanguage();
  const [settingsData, setSettingsData] = useState(null);
  const [assignedPhone, setAssignedPhone] = useState(localStorage.getItem('purchased_phone_number') || '+447562859247');
  const [autoReply, setAutoReply] = useState(true);
  const [threshold, setThreshold] = useState(0.85);
  const [systemPrompt, setSystemPrompt] = useState('');
  const [language, setLanguage] = useState('Auto-detect (Match Client)');
  const [tone, setTone] = useState('Warm & Luxurious Spa');
  const [signature, setSignature] = useState('');
  const [replyPatterns, setReplyPatterns] = useState([]);
  const [newCategory, setNewCategory] = useState('arrival');
  const [newKeywords, setNewKeywords] = useState('');
  const [newReply, setNewReply] = useState('');
  const [loading, setLoading] = useState(false);
  const [savedMsg, setSavedMsg] = useState(false);
  
  // Master admin mode enabled only if URL has ?admin=master OR logged in via master passcode
  const isMasterUrl = new URLSearchParams(window.location.search).get('admin') === 'master';
  const canAccessMasterAdmin = isMasterUrl || localStorage.getItem('is_master_admin') === 'true';
  const [isMasterAdmin, setIsMasterAdmin] = useState(canAccessMasterAdmin);
  const [masterPasscode, setMasterPasscode] = useState(localStorage.getItem('master_admin_passcode') || '197666666');
  const [newMasterPasscode, setNewMasterPasscode] = useState('');
  const [passcodeSaved, setPasscodeSaved] = useState(false);
  const [clientList, setClientList] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [editingClient, setEditingClient] = useState(null);
  const [editingProfileId, setEditingProfileId] = useState('');
  const [indWeeklyPrice, setIndWeeklyPrice] = useState('45.00');
  const [indMonthlyPrice, setIndMonthlyPrice] = useState('130.00');
  const [agencyMonthlyPrice, setAgencyMonthlyPrice] = useState('100.00');
  const [priceSavedMsg, setPriceSavedMsg] = useState(false);
  const [trialUrl, setTrialUrl] = useState('');
  const [trialCopied, setTrialCopied] = useState(false);
  const [affiliates, setAffiliates] = useState([]);
  const [affiliateName, setAffiliateName] = useState('');
  const [copiedRef, setCopiedRef] = useState('');
  const [viva, setViva] = useState({ connected: false, detail: 'Not signed in', warning: '' });
  const [panel, setPanel] = useState(() => {
    if (typeof window !== 'undefined'
      && localStorage.getItem('hc_need_setup') === '1'
      && localStorage.getItem('is_master_admin') !== 'true') {
      return 'bot-setup';
    }
    return 'menu';
  });
  const [payments, setPayments] = useState([]);
  const [paymentsSummary, setPaymentsSummary] = useState(null);
  const [paymentsLoading, setPaymentsLoading] = useState(false);
  const [refundingId, setRefundingId] = useState(null);

  useEffect(() => {
    fetchSettings();
    fetchPatterns();
    fetchClients();
    getWeeklyCharge()
      .then((d) => {
        setIndWeeklyPrice(String(d.independent_weekly ?? d.weekly_charge ?? '45.00'));
        setIndMonthlyPrice(String(d.independent_monthly ?? '130.00'));
        setAgencyMonthlyPrice(String(d.agency_monthly ?? '100.00'));
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!isMasterAdmin) return;
    getTrialLink().then((data) => setTrialUrl(data?.url || '')).catch(() => setTrialUrl(''));
    getAffiliates().then((rows) => setAffiliates(Array.isArray(rows) ? rows : [])).catch(() => setAffiliates([]));
  }, [isMasterAdmin]);

  const loadPayments = async () => {
    setPaymentsLoading(true);
    try {
      const data = await getReceivedPayments();
      setPayments(Array.isArray(data?.payments) ? data.payments : []);
      setPaymentsSummary(data?.summary || null);
    } catch {
      setPayments([]);
      setPaymentsSummary(null);
    } finally {
      setPaymentsLoading(false);
    }
  };

  useEffect(() => {
    if (!isMasterAdmin || panel !== 'payments') return;
    loadPayments();
  }, [isMasterAdmin, panel]);

  useEffect(() => {
    if (!isMasterAdmin) return undefined;
    let stop = false;
    const pull = () => {
      getVivastreetStatus()
        .then((data) => {
          if (!stop) {
            setViva({
              connected: Boolean(data?.connected),
              detail: data?.detail || 'Not signed in',
              warning: data?.warning || '',
            });
          }
        })
        .catch(() => {
          if (!stop) {
            setViva((prev) => ({
              ...prev,
              connected: false,
              warning: 'Could not reach Client Verifications status',
            }));
          }
        });
    };
    pull();
    const timer = setInterval(pull, 4000);
    return () => {
      stop = true;
      clearInterval(timer);
    };
  }, [isMasterAdmin]);

  const warmSetupCaches = (clients) => {
    const queue = (Array.isArray(clients) ? clients : []).filter((c) => c?.id && !readSetupCache(c.id));
    if (!queue.length) return;
    const workers = Array.from({ length: Math.min(3, queue.length) }, async () => {
      while (queue.length) {
        const client = queue.shift();
        if (!client?.id) continue;
        try {
          const data = await getClientProfiles(client.id, { timeout: 20000 });
          cacheSetupProfiles(client.id, data);
        } catch {
          /* keep going — open setup still fetches */
        }
      }
    });
    Promise.all(workers).catch(() => {});
  };

  const fetchClients = async () => {
    try {
      const data = await getAllClients();
      if (Array.isArray(data)) {
        setClientList(data);
        setEditingClient((current) => {
          if (!current) return current;
          return data.find((item) => item.id === current.id) || current;
        });
        // Warm rates/setup into session cache so opening each girl is instant
        warmSetupCaches(data);
      }
    } catch (err) {
      console.error('Error fetching clients list:', err);
    }
  };

  const openSetup = (client, profileId = '') => {
    setEditingClient(client);
    setEditingProfileId(profileId || '');
    setPanel('girl-setup');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    // If roster warm missed this client, pull now so next remount is instant
    if (client?.id && !readSetupCache(client.id)) {
      getClientProfiles(client.id, { timeout: 20000 })
        .then((data) => cacheSetupProfiles(client.id, data))
        .catch(() => {});
    }
  };

  const goMenu = () => {
    setPanel('menu');
    setEditingClient(null);
    setEditingProfileId('');
  };

  const vivaOk = Boolean(viva.connected && !viva.warning);

  const MenuRow = ({ id, title, meta, emphasize = false }) => (
    <button
      type="button"
      onClick={() => setPanel(id)}
      className={`w-full flex items-center gap-2 border-b border-[#49303d]/70 px-1 py-2.5 text-left last:border-b-0 hover:bg-[#241722]/50 transition ${
        emphasize ? 'py-3' : ''
      }`}
    >
      <span className="min-w-0 flex-1">
        <span className={`block truncate ${emphasize ? 'text-[15px] font-semibold text-[#fff5f7]' : 'text-[13px] font-medium text-[#fff5f7]'}`}>
          {title}
        </span>
      </span>
      {meta}
      <ChevronRight className="w-3.5 h-3.5 text-[#6f5f68] shrink-0" />
    </button>
  );

  const Section = ({ label, children }) => (
    <section className="space-y-1">
      {label ? (
        <p className="px-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8f7d87]">{label}</p>
      ) : null}
      <div className="rounded-xl border border-[#49303d] bg-[#161016] px-2.5">
        {children}
      </div>
    </section>
  );

  const PanelShell = ({ title, children }) => (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            if (panel === 'girl-setup') {
              setEditingClient(null);
              setEditingProfileId('');
              setPanel('roster');
              return;
            }
            setPanel('menu');
          }}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#49303d] bg-[#241722] px-2.5 py-1.5 text-[11px] font-bold text-[#fff5f7]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back
        </button>
        <h2 className="hc-serif text-base font-semibold text-[#fff5f7]">{title}</h2>
      </div>
      {children}
    </div>
  );

  const handlePlanChange = async (clientId, planType) => {
    try {
      await updateClientPlan(clientId, planType);
      fetchClients();
    } catch (err) {
      alert(err.response?.data?.detail || err.message || 'Error updating plan');
    }
  };

  const handleGirlLine = async (clientId, girl) => {
    const next = prompt('Mobile line for this girl. Incoming texts on this number use her setup.', girl.line_number || '');
    if (next === null) return;
    try {
      await updateClientGirlLine(clientId, girl.id, next.trim());
      fetchClients();
    } catch (err) {
      alert(err.response?.data?.detail || err.message || 'Error saving line');
    }
  };

  const handleRemoveGirl = async (clientId, girl) => {
    if (!window.confirm(`Remove ${girl.model_name || 'this girl'} from the account?`)) return;
    try {
      await deleteClientProfile(clientId, girl.id);
      if (editingProfileId === girl.id) {
        setEditingClient(null);
        setEditingProfileId('');
      }
      fetchClients();
    } catch (err) {
      alert(err.response?.data?.detail || err.message || 'Error removing girl');
    }
  };

  const handleReassignPhone = async (clientId, currentPhone) => {
    const newPhone = prompt('Enter new assigned mobile line for this model:', currentPhone || '+447562859247');
    if (!newPhone) return;
    try {
      await updateClientPhone(clientId, newPhone.trim());
      fetchClients();
      alert(`Reassigned line for account #${clientId} to: ${newPhone.trim()}`);
    } catch (err) {
      alert(err.response?.data?.detail || err.message || 'Error reassigning phone');
    }
  };

  const handleUpdatePasscode = async (clientId, currentPasscode) => {
    const newPin = prompt('Set private PIN / Password for this model account:', currentPasscode || '197666666');
    if (!newPin) return;
    try {
      await updateClientPasscode(clientId, newPin.trim());
      fetchClients();
      alert(`Updated passcode for account #${clientId} to: ${newPin.trim()}`);
    } catch (err) {
      alert('Error updating passcode: ' + err.message);
    }
  };

  const fetchPatterns = async () => {
    try {
      const data = await getReplyPatterns();
      setReplyPatterns(data);
    } catch (err) {
      console.error('Error fetching reply patterns:', err);
    }
  };

  const handleAddPattern = async () => {
    if (!newKeywords.trim() || !newReply.trim()) return;
    try {
      await createReplyPattern({
        category: newCategory || 'general',
        keywords: newKeywords,
        preferred_reply: newReply,
        auto_send: true
      });
      setNewKeywords('');
      setNewReply('');
      fetchPatterns();
    } catch (err) {
      console.error('Error creating pattern:', err);
    }
  };

  const handleDeletePattern = async (id) => {
    try {
      await deleteReplyPattern(id);
      fetchPatterns();
    } catch (err) {
      console.error('Error deleting pattern:', err);
    }
  };

  const fetchSettings = async () => {
    try {
      const [data, statusData] = await Promise.all([
        getSettings(),
        getOnboardingStatus().catch(() => null)
      ]);
      setSettingsData(data);
      setAutoReply(data.auto_reply_enabled);
      setThreshold(data.confidence_threshold);
      setSystemPrompt(data.system_prompt);
      if (data.language) setLanguage(data.language);
      if (data.tone) setTone(data.tone);
      if (data.custom_signature !== undefined) setSignature(data.custom_signature || '');
      if (statusData && statusData.client && statusData.client.phone_number) {
        setAssignedPhone(statusData.client.phone_number);
        localStorage.setItem('purchased_phone_number', statusData.client.phone_number);
      }
    } catch (err) {
      console.error('Error fetching settings:', err);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const updated = await updateSettings({
        auto_reply_enabled: autoReply,
        confidence_threshold: threshold,
        system_prompt: systemPrompt,
        language: language,
        tone: tone,
        custom_signature: signature
      });
      setSettingsData(updated);
      setSavedMsg(true);
      setTimeout(() => setSavedMsg(false), 3000);
    } catch (err) {
      console.error('Error updating settings:', err);
    } finally {
      setLoading(false);
    }
  };

  const languageOptions = [
    'Auto-detect (Match Client)',
    'English',
    'Spanish (Español)',
    'French (Français)',
    'German (Deutsch)',
    'Portuguese (Português)',
    'Romanian (Română)',
    'Traditional Chinese (繁體中文)'
  ];

  const toneOptions = [
    'Warm & Luxurious Spa',
    'Professional & Concise',
    'Casual & Friendly',
    'Strict & Formal'
  ];

  const query = searchTerm.trim().toLowerCase();
  const visibleClients = clientList.filter((c) => {
    if (!query) return true;
    const girlHit = (c.girls || []).some((g) =>
      (g.model_name || '').toLowerCase().includes(query)
      || (g.line_number || '').toLowerCase().includes(query)
    );
    return girlHit
      || (c.model_name || '').toLowerCase().includes(query)
      || (c.email || '').toLowerCase().includes(query)
      || (c.phone_number || '').toLowerCase().includes(query);
  });

  const vivaMeta = (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
        vivaOk
          ? 'bg-emerald-500/15 text-emerald-300'
          : 'bg-rose-500/15 text-rose-200'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${vivaOk ? 'bg-emerald-400' : 'bg-rose-400'}`} />
      {vivaOk ? 'Connected' : 'Offline'}
    </span>
  );

  const masterMenu = (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2 px-0.5">
        <div>
          <h2 className="hc-serif text-xl font-semibold text-[#fff5f7]">Settings</h2>
        </div>
        {canAccessMasterAdmin && (
          <button
            type="button"
            onClick={() => {
              setIsMasterAdmin(false);
              setPanel('menu');
            }}
            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold border flex-shrink-0 bg-amber-500/15 text-amber-300 border-amber-500/35"
          >
            Member View
          </button>
        )}
      </div>

      <Section>
        <MenuRow id="roster" title="Client roster" emphasize />
        <MenuRow id="verifications" title="Client Verifications" meta={vivaMeta} />
      </Section>

      <Section label="Payments">
        <MenuRow id="payments" title="Received & refunds" />
      </Section>

      <Section label="Master setup">
        <MenuRow id="prices" title="Subscription prices" />
        <MenuRow id="trial" title="24-hour trial link" />
        <MenuRow id="affiliates" title="Affiliate links" />
        <MenuRow id="passcode" title="Master passcode" />
        <MenuRow id="prompt" title="Master system prompt" />
        <MenuRow id="replies" title="Simulation reply library" />
        <MenuRow id="signoff" title="Message sign-off" />
      </Section>
    </div>
  );

  const memberMenu = (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2 px-0.5">
        <div>
          <h2 className="hc-serif text-xl font-semibold text-[#fff5f7]">Settings</h2>
        </div>
        {canAccessMasterAdmin && (
          <button
            type="button"
            onClick={() => {
              setIsMasterAdmin(true);
              setPanel('menu');
            }}
            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold border flex-shrink-0 bg-slate-800/80 text-slate-300 border-slate-700"
          >
            Master Admin
          </button>
        )}
      </div>
      <Section>
        <MenuRow id="bot-setup" title="Bot setup" emphasize />
        <MenuRow id="signoff" title="Message sign-off" />
      </Section>
    </div>
  );

  return (
    <div className="space-y-4 pb-20">
      {panel === 'menu' && (isMasterAdmin ? masterMenu : memberMenu)}

      {panel === 'girl-setup' && isMasterAdmin && editingClient && (
        <PanelShell title={editingClient.model_name || 'Girl setup'}>
          <ReplyWizard
            key={`client-${editingClient.id}`}
            clientId={editingClient.id}
            initialProfileId={editingProfileId}
            modelName={editingClient.model_name || ''}
            initialLine={
              ((editingClient.girls || []).find((g) => g.id === editingProfileId)
                || (editingClient.girls || [])[0]
                || {}).line_number
              || editingClient.phone_number
              || ''
            }
            initialWhatsapp={
              ((editingClient.girls || []).find((g) => g.id === editingProfileId)
                || (editingClient.girls || [])[0]
                || {}).whatsapp_instance
              || ''
            }
            multiGirl={editingClient.plan_type === 'agency_monthly' || Boolean(editingClient.multi_girl)}
            onSaved={() => fetchClients()}
          />
        </PanelShell>
      )}

      {panel === 'bot-setup' && !isMasterAdmin && (
        <PanelShell title="Bot setup">
          {typeof window !== 'undefined' && localStorage.getItem('hc_need_setup') === '1' ? (
            <div className="rounded-xl border border-[#49303d] bg-[#161016] px-3 py-2 mb-2 text-[11px] text-[#bfb0b9]">
              You&apos;re paid — finish rates and your line so replies go out correctly.
            </div>
          ) : null}
          <ReplyWizard
            modelName={typeof window !== 'undefined' ? (localStorage.getItem('onboarding_model_name') || '') : ''}
            initialLine={
              assignedPhone
              || (typeof window !== 'undefined' ? (localStorage.getItem('purchased_phone_number') || '') : '')
            }
            multiGirl={typeof window !== 'undefined' && localStorage.getItem('onboarding_plan') === 'agency_monthly'}
            onSaved={(res) => {
              if (res?.system_prompt) setSystemPrompt(res.system_prompt);
              if (res?.wizard?.signoff) setSignature(res.wizard.signoff);
              localStorage.removeItem('hc_need_setup');
            }}
          />
        </PanelShell>
      )}

      {isMasterAdmin && panel === 'passcode' && (
        <PanelShell title="Master passcode">
          <div className="rounded-2xl border border-rose-800/60 bg-rose-950/20 p-3 space-y-2">
            <div className="flex gap-2">
              <input
                type="text"
                value={newMasterPasscode}
                onChange={(e) => setNewMasterPasscode(e.target.value)}
                placeholder="New passcode"
                className="min-w-0 flex-1 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono focus:outline-none focus:ring-1 focus:ring-rose-500"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newMasterPasscode.trim()) return;
                  localStorage.setItem('master_admin_passcode', newMasterPasscode.trim());
                  setMasterPasscode(newMasterPasscode.trim());
                  setNewMasterPasscode('');
                  setPasscodeSaved(true);
                  setTimeout(() => setPasscodeSaved(false), 4000);
                }}
                className="bg-rose-600 hover:bg-rose-500 text-white font-bold text-[11px] px-2.5 py-1.5 rounded-lg flex-shrink-0"
              >
                Save
              </button>
            </div>
            {passcodeSaved && (
              <p className="text-[11px] text-emerald-400 font-bold">Passcode saved</p>
            )}
          </div>
        </PanelShell>
      )}

      {isMasterAdmin && panel === 'verifications' && (
        <PanelShell title="Client Verifications">
          <div className={`rounded-2xl border bg-[#1c131c]/90 p-3 space-y-2 ${viva.warning || !viva.connected ? 'border-rose-500/50' : 'border-[#49303d]'}`}>
            <div className="flex items-center gap-2">
              <img src="/client-verifications.png" alt="" className="h-9 w-auto" />
              <h3 className="hc-serif font-semibold text-sm text-[#fff5f7]">ClientEye</h3>
            </div>
            <div className="flex items-center justify-between gap-2">
              <p className={`text-[11px] font-semibold ${viva.connected && !viva.warning ? 'text-emerald-300' : 'text-[#f5a9bf]'}`}>
                {viva.detail || 'Not signed in'}
              </p>
              <button
                type="button"
                onClick={async () => {
                  const onThisMac = ['localhost', '127.0.0.1'].includes(window.location.hostname);
                  if (!onThisMac) {
                    window.open('https://www.vivastreet.co.uk/user/login', '_blank', 'noopener,noreferrer');
                    setViva((prev) => ({ ...prev, connected: false, detail: 'Vivastreet login opened', warning: prev.warning || '' }));
                    return;
                  }
                  try {
                    const data = await connectVivastreet();
                    setViva({
                      connected: Boolean(data?.connected),
                      detail: data?.detail || 'Waiting for you to sign in',
                      warning: data?.warning || '',
                    });
                  } catch {
                    setViva({ connected: false, detail: 'Could not open Vivastreet', warning: 'Could not open Vivastreet' });
                  }
                }}
                className="hc-primary text-[11px] font-bold px-3 py-1.5 rounded-lg flex-shrink-0"
              >
                {viva.connected ? 'Signed in' : 'Sign in once'}
              </button>
            </div>
            {(viva.warning || !viva.connected) && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-2.5 py-2">
                <AlertCircle className="w-3.5 h-3.5 text-rose-300 mt-0.5 shrink-0" />
                <p className="text-[11px] font-semibold text-rose-200 leading-snug">
                  {viva.warning || 'ClientEye not connected — inbound number checks are off'}
                </p>
              </div>
            )}
          </div>
        </PanelShell>
      )}

      {/* 👑 MASTER ADMIN EXCLUSIVE CONTROLS */}
      {isMasterAdmin && panel === 'prices' && (
        <PanelShell title="Subscription prices">
          <div className="w-fit max-w-full rounded-2xl border border-[#49303d] bg-[#1c131c]/90 p-2.5">
            <div className="flex flex-wrap items-end gap-2">
                <h3 className="hc-serif mb-1 font-semibold text-sm text-[#fff5f7]">
                  Subscription Prices
                </h3>
              <label className="block">
                <span className="block text-[10px] text-[#bfb0b9] mb-0.5">Weekly</span>
                <span className="relative block w-24">
                  <span className="absolute left-2 top-1.5 text-[11px] text-[#bfb0b9] font-bold">£</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0.30"
                    value={indWeeklyPrice}
                    onChange={(e) => setIndWeeklyPrice(e.target.value)}
                    className="w-full bg-[#100a0e] border border-[#49303d] rounded-lg pl-5 pr-1.5 py-1 text-xs text-[#fff5f7] font-bold focus:outline-none focus:border-[#ed87a5]"
                  />
                </span>
              </label>
              <label className="block">
                <span className="block text-[10px] text-[#bfb0b9] mb-0.5">Monthly</span>
                <span className="relative block w-24">
                  <span className="absolute left-2 top-1.5 text-[11px] text-[#bfb0b9] font-bold">£</span>
                  <input
                    type="number"
                    step="0.01"
                    min="1.00"
                    value={indMonthlyPrice}
                    onChange={(e) => setIndMonthlyPrice(e.target.value)}
                    className="w-full bg-[#100a0e] border border-[#49303d] rounded-lg pl-5 pr-1.5 py-1 text-xs text-[#fff5f7] font-bold focus:outline-none focus:border-[#ed87a5]"
                  />
                </span>
              </label>
              <label className="block">
                <span className="block text-[10px] text-[#bfb0b9] mb-0.5">Agency monthly (per model)</span>
                <span className="relative block w-24">
                  <span className="absolute left-2 top-1.5 text-[11px] text-[#bfb0b9] font-bold">£</span>
                  <input
                    type="number"
                    step="0.01"
                    min="1.00"
                    value={agencyMonthlyPrice}
                    onChange={(e) => setAgencyMonthlyPrice(e.target.value)}
                    className="w-full bg-[#100a0e] border border-[#49303d] rounded-lg pl-5 pr-1.5 py-1 text-xs text-[#fff5f7] font-bold focus:outline-none focus:border-[#ed87a5]"
                  />
                </span>
              </label>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await updateWeeklyCharge({
                      weekly_charge: parseFloat(indWeeklyPrice || '45.00'),
                      independent_weekly: parseFloat(indWeeklyPrice || '45.00'),
                      independent_monthly: parseFloat(indMonthlyPrice || '130.00'),
                      agency_monthly: parseFloat(agencyMonthlyPrice || '100.00'),
                    });
                    setPriceSavedMsg(true);
                    setTimeout(() => setPriceSavedMsg(false), 4000);
                  } catch (err) {
                    alert('Error updating prices: ' + err.message);
                  }
                }}
                className="hc-primary text-[11px] font-bold px-3 py-1.5 rounded-lg"
              >
                Save Prices
              </button>
            </div>

            {priceSavedMsg && (
              <p className="text-[11px] text-emerald-300 font-semibold">
                ✅ Saved — Independent: £{indWeeklyPrice}/wk · £{indMonthlyPrice}/mo | Agency: £{agencyMonthlyPrice}/mo each model
              </p>
            )}
          </div>
        </PanelShell>
      )}

      {isMasterAdmin && panel === 'trial' && (
        <PanelShell title="24-hour trial link">
          <div className="rounded-2xl border border-[#49303d] bg-[#1c131c]/90 p-3.5 space-y-2.5">
            <h3 className="hc-serif font-semibold text-sm text-[#fff5f7]">Trial URL</h3>
            <p className="text-[11px] text-[#bfb0b9]">Give this out for 24 hours on 07562859247. A new link turns the previous one off.</p>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                readOnly
                value={trialUrl}
                className="min-w-0 flex-1 bg-[#100a0e] border border-[#49303d] rounded-lg px-2.5 py-1.5 text-[11px] text-[#fff5f7]"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!trialUrl) return;
                  try {
                    await navigator.clipboard.writeText(trialUrl);
                    setTrialCopied(true);
                    setTimeout(() => setTrialCopied(false), 2000);
                  } catch {
                    setTrialCopied(false);
                  }
                }}
                className="hc-primary text-[11px] font-bold px-3 py-1.5 rounded-lg flex-shrink-0"
              >
                {trialCopied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const data = await rotateTrialLink();
                    setTrialUrl(data?.url || '');
                    setTrialCopied(false);
                  } catch (err) {
                    alert('Could not create a new trial link.');
                  }
                }}
                className="text-[11px] font-bold px-3 py-1.5 rounded-lg border border-[#49303d] text-[#fff5f7] flex-shrink-0"
              >
                New link
              </button>
            </div>
          </div>
        </PanelShell>
      )}

      {isMasterAdmin && panel === 'payments' && (
        <PanelShell title="Payments">
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-[#49303d] bg-[#161016] px-3 py-2.5">
                <p className="text-[10px] uppercase tracking-[0.12em] text-[#8f7d87]">Received</p>
                <p className="mt-1 text-lg font-semibold text-emerald-300">
                  £{(paymentsSummary?.received_gbp ?? 0).toFixed(2)}
                </p>
                <p className="text-[11px] text-[#bfb0b9]">{paymentsSummary?.paid_count ?? 0} paid</p>
              </div>
              <div className="rounded-xl border border-[#49303d] bg-[#161016] px-3 py-2.5">
                <p className="text-[10px] uppercase tracking-[0.12em] text-[#8f7d87]">Refunded</p>
                <p className="mt-1 text-lg font-semibold text-[#f5a9bf]">
                  £{(paymentsSummary?.refunded_gbp ?? 0).toFixed(2)}
                </p>
                <p className="text-[11px] text-[#bfb0b9]">{paymentsSummary?.refunded_count ?? 0} refunds</p>
              </div>
            </div>

            {paymentsLoading && (
              <p className="text-[12px] text-[#8f7d87] px-0.5">Loading payments…</p>
            )}
            {!paymentsLoading && payments.length === 0 && (
              <p className="text-[12px] text-[#8f7d87] px-0.5">No payments recorded yet.</p>
            )}

            <div className="rounded-xl border border-[#49303d] bg-[#161016] divide-y divide-[#49303d]/70">
              {payments.map((p) => {
                const isRefunded = p.status === 'refunded';
                const canRefund = Boolean(p.refundable) && !String(p.id).startsWith('legacy-');
                const when = p.paid_at
                  ? new Date(p.paid_at).toLocaleString(undefined, {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : '';
                return (
                  <div key={p.id} className="px-3 py-2.5 flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-[13px] font-medium text-[#fff5f7] truncate">
                          {p.model_name || p.email || `Client #${p.client_id || '—'}`}
                        </p>
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full border ${
                            isRefunded
                              ? 'bg-rose-500/10 text-rose-200 border-rose-500/30'
                              : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                          }`}
                        >
                          {isRefunded ? 'Refunded' : 'Received'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#bfb0b9] mt-0.5 truncate">
                        {p.plan_label || 'Subscription'}
                        {p.amount != null ? ` · £${Number(p.amount).toFixed(2)}` : ''}
                        {when ? ` · ${when}` : ''}
                        {p.legacy ? ' · legacy' : ''}
                      </p>
                      {p.email ? (
                        <p className="text-[11px] text-[#8f7d87] truncate">{p.email}</p>
                      ) : null}
                    </div>
                    {canRefund ? (
                      <button
                        type="button"
                        disabled={refundingId === p.id}
                        onClick={async () => {
                          const name = p.model_name || p.email || 'this payment';
                          if (!window.confirm(`Refund ${name}? This reverses the Stripe charge and cancels the account.`)) {
                            return;
                          }
                          setRefundingId(p.id);
                          try {
                            await refundPayment(p.id);
                            await loadPayments();
                            fetchClients();
                          } catch (err) {
                            alert(err.response?.data?.detail || err.message || 'Refund failed');
                          } finally {
                            setRefundingId(null);
                          }
                        }}
                        className="text-[11px] font-semibold px-2.5 py-1 rounded-lg border border-rose-500/40 text-rose-200 flex-shrink-0 disabled:opacity-50"
                      >
                        {refundingId === p.id ? '…' : 'Refund'}
                      </button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        </PanelShell>
      )}

      {isMasterAdmin && panel === 'affiliates' && (
        <PanelShell title="Affiliate links">
          <div className="rounded-2xl border border-[#49303d] bg-[#1c131c]/90 p-3.5 space-y-3">
            <div>
              <p className="text-[11px] text-[#bfb0b9]">Each person gets their own link. You see visits, signups, trials, and payments.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={affiliateName}
                onChange={(e) => setAffiliateName(e.target.value)}
                placeholder="Referrer name"
                className="min-w-0 flex-1 bg-[#100a0e] border border-[#49303d] rounded-lg px-2.5 py-1.5 text-xs text-[#fff5f7] focus:outline-none focus:border-[#ed87a5]"
              />
              <button
                type="button"
                onClick={async () => {
                  const name = affiliateName.trim();
                  if (!name) return;
                  try {
                    const data = await createAffiliate(name);
                    setAffiliates(Array.isArray(data?.affiliates) ? data.affiliates : []);
                    setAffiliateName('');
                  } catch {
                    alert('Could not create that affiliate link.');
                  }
                }}
                className="hc-primary text-[11px] font-bold px-3 py-1.5 rounded-lg flex-shrink-0"
              >
                Create link
              </button>
            </div>
            {affiliates.length === 0 && (
              <p className="text-[11px] text-[#8f7d87]">No affiliate links yet.</p>
            )}
            {affiliates.map((aff) => (
              <div key={aff.id} className="rounded-xl border border-[#49303d] bg-[#100a0e]/70 p-2.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#fff5f7]">{aff.name}</p>
                    <p className="truncate text-[11px] text-[#c4b3bc]">{aff.url}</p>
                  </div>
                  <div className="flex flex-shrink-0 gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(aff.url);
                          setCopiedRef(aff.code);
                          setTimeout(() => setCopiedRef(''), 2000);
                        } catch {
                          setCopiedRef('');
                        }
                      }}
                      className="text-[11px] font-bold px-2.5 py-1 rounded-lg border border-[#ed87a5] text-[#ed87a5]"
                    >
                      {copiedRef === aff.code ? 'Copied' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const data = await deleteAffiliate(aff.id);
                          setAffiliates(Array.isArray(data?.affiliates) ? data.affiliates : []);
                        } catch {
                          alert('Could not remove that link.');
                        }
                      }}
                      className="text-[11px] font-bold px-2.5 py-1 rounded-lg border border-[#49303d] text-[#bfb0b9]"
                    >
                      Remove
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-[#bfb0b9]">
                  {aff.clicks} visits · {aff.signups} signups · {aff.trials} trials · {aff.paid} paid
                </p>
                {(aff.people || []).length > 0 && (
                  <ul className="space-y-1">
                    {aff.people.map((person) => (
                      <li key={person.email} className="text-[11px] text-[#c4b3bc]">
                        {person.name} · {person.email} · {person.paid ? 'Paid' : person.trial ? 'Trial' : person.status || 'Signed up'}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </PanelShell>
      )}

      {isMasterAdmin && panel === 'roster' && (
        <PanelShell title="Client roster">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search name, email, or line"
                className="min-w-0 flex-1 bg-[#161016] border border-[#49303d] rounded-lg px-2.5 py-1.5 text-[12px] text-[#fff5f7] placeholder-[#8f7d87] focus:outline-none focus:border-[#ed87a5]"
              />
              <button
                type="button"
                onClick={() => {
                  const items = clientList.length > 0 ? clientList : [];
                  const csvHeader = 'ID,Model Name,Email,Assigned Line,Plan,Setup,Girls,Status,Member Since,Weeks,Months,Activated At\n';
                  const csvRows = items
                    .map((c) => {
                      const since = c.created_at ? new Date(c.created_at).toISOString().slice(0, 10) : '';
                      const act = c.onboarded_at ? new Date(c.onboarded_at).toISOString().slice(0, 10) : 'Pending';
                      const setup = c.ready ? 'Ready' : (c.missing || []).join('; ');
                      const girls = (c.girls || []).map((g) => g.model_name || 'Girl').join('; ');
                      return `${c.id},"${c.model_name || ''}","${c.email || ''}","${c.phone_number || ''}","${c.plan_label || ''}","${setup}","${girls}",${c.status || 'active'},${since},${c.weeks_member ?? 0},${c.months_member ?? 0},${act}`;
                    })
                    .join('\n');
                  const blob = new Blob([csvHeader + csvRows], { type: 'text/csv' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `HablaChat_Client_History_${new Date().toISOString().slice(0, 10)}.csv`;
                  a.click();
                }}
                className="shrink-0 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border border-[#49303d] text-[#bfb0b9]"
              >
                CSV
              </button>
            </div>

            {visibleClients.length === 0 ? (
              <div className="rounded-xl border border-[#49303d] bg-[#161016] px-3 py-4 text-center">
                <p className="text-[12px] font-medium text-[#fff5f7]">No members yet</p>
                <p className="text-[11px] text-[#8f7d87] mt-0.5">New signups appear here.</p>
              </div>
            ) : (
              <div className="rounded-xl border border-[#49303d] overflow-hidden">
                {visibleClients.map((c, idx) => {
                  const status = (c.status || 'active').toLowerCase();
                  const joined = (() => {
                    const iso = c.created_at || c.onboarded_at;
                    if (!iso) return '';
                    const d = new Date(iso);
                    return Number.isNaN(d.getTime())
                      ? ''
                      : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
                  })();
                  const multi = (c.girls || []).length > 1 || c.plan_type === 'agency_monthly';
                  const runAction = (action) => {
                    if (action === 'setup') openSetup(c, (c.girls || [])[0]?.id || '');
                    if (action === 'chats') onOpenChats(c);
                    if (action === 'pin') handleUpdatePasscode(c.id, c.passcode);
                    if (action === 'line') handleReassignPhone(c.id, c.phone_number);
                  };
                  const setStatus = async (next) => {
                    if (!next || next === status) return;
                    try {
                      await updateClientStatus(c.id, next);
                      fetchClients();
                    } catch (err) {
                      alert('Error updating status: ' + err.message);
                    }
                  };

                  return (
                    <div
                      key={c.id}
                      className={`px-2.5 py-2 space-y-1.5 border-b border-[#49303d]/60 last:border-b-0 ${
                        idx % 2 === 0 ? 'bg-[#1c131c]' : 'bg-[#100a0e]'
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <p className="truncate text-[13px] font-semibold text-[#fff5f7]">
                              {c.model_name || 'Member'}
                            </p>
                            <SetupChips missing={c.missing || []} ready={Boolean(c.ready)} />
                          </div>
                          <p className={`mt-0.5 text-[11px] font-mono break-all ${c.phone_number ? 'text-[#c4b3bc]' : 'text-rose-300'}`}>
                            {c.phone_number || 'No line'}
                            {joined ? ` · ${joined}` : ''}
                          </p>
                        </div>
                        <select
                          value={status === 'suspended' || status === 'pending' ? status : 'active'}
                          onChange={(e) => setStatus(e.target.value)}
                          className={`shrink-0 max-w-[5.5rem] bg-[#100a0e] border rounded-md px-1.5 py-1 text-[10px] font-semibold ${
                            status === 'suspended'
                              ? 'border-rose-800/70 text-rose-300'
                              : status === 'pending'
                                ? 'border-[#49303d] text-[#f5a9bf]'
                                : 'border-emerald-800/60 text-emerald-300'
                          }`}
                        >
                          {status === 'pending' && <option value="pending">Pending</option>}
                          <option value="active">Active</option>
                          <option value="suspended">Suspended</option>
                        </select>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <select
                          value={c.plan_type || ''}
                          onChange={(e) => handlePlanChange(c.id, e.target.value)}
                          className="min-w-0 flex-1 bg-[#100a0e] border border-[#49303d] rounded-md px-1.5 py-1 text-[10px] text-[#fff5f7]"
                        >
                          <option value="">Plan</option>
                          <option value="independent_weekly">Weekly</option>
                          <option value="independent_monthly">Monthly</option>
                          <option value="agency_monthly">Agency</option>
                        </select>
                        <select
                          value=""
                          onChange={(e) => {
                            const action = e.target.value;
                            if (action) runAction(action);
                          }}
                          className="min-w-0 flex-1 bg-[#100a0e] border border-[#49303d] rounded-md px-1.5 py-1 text-[10px] text-[#fff5f7]"
                        >
                          <option value="">More</option>
                          <option value="setup">Setup</option>
                          <option value="chats">Chats</option>
                          <option value="pin">PIN</option>
                          <option value="line">Line</option>
                        </select>
                      </div>

                      {multi && (
                        <div className="space-y-1 border-t border-[#49303d]/50 pt-1.5">
                          {(c.girls || []).map((girl) => (
                            <div key={girl.id} className="flex items-center gap-1.5 pl-1">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1 min-w-0">
                                  <p className="truncate text-[11px] text-[#fff5f7]">{girl.model_name || 'Girl'}</p>
                                  <SetupChips missing={girl.missing || []} ready={Boolean(girl.ready)} />
                                </div>
                                <p className="text-[10px] font-mono text-[#8f7d87] break-all">
                                  {girl.line_number || 'No line'}
                                </p>
                              </div>
                              <select
                                value=""
                                onChange={(e) => {
                                  const action = e.target.value;
                                  if (action === 'setup') openSetup(c, girl.id);
                                  if (action === 'line') handleGirlLine(c.id, girl);
                                  if (action === 'remove') handleRemoveGirl(c.id, girl);
                                }}
                                className="shrink-0 w-[4.75rem] bg-[#100a0e] border border-[#49303d] rounded-md px-1 py-1 text-[10px] text-[#fff5f7]"
                              >
                                <option value="">More</option>
                                <option value="setup">Setup</option>
                                <option value="line">Line</option>
                                {(c.girls || []).length > 1 && <option value="remove">Remove</option>}
                              </select>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </PanelShell>
      )}

      {isMasterAdmin && panel === 'prompt' && (
        <PanelShell title="Master system prompt">
          <div className="glass-card p-4 rounded-2xl border border-slate-800 space-y-2">
            <p className="text-[11px] text-slate-400">Services, pricing, cancellation policies, and studio rules</p>
            <textarea
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              rows={10}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-slate-200 font-mono focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
            <button
              type="button"
              onClick={handleSave}
              disabled={loading}
              className="w-full bg-red-600 hover:bg-red-500 text-white font-bold text-sm py-3 rounded-xl flex items-center justify-center gap-2"
            >
              <Save className="w-4 h-4" />
              {loading ? 'Saving…' : 'Save prompt'}
            </button>
            {savedMsg && <p className="text-center text-xs text-emerald-400 font-semibold">Saved</p>}
          </div>
        </PanelShell>
      )}

      {isMasterAdmin && panel === 'replies' && (
        <PanelShell title="Simulation reply library">
          <div className="glass-card p-4 rounded-2xl border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-[11px] text-slate-400">Triggers and preferred responses</p>
              <a
                href="/thinking-sheet.html"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] text-teal-300 hover:text-white font-semibold bg-teal-950/80 hover:bg-teal-900 px-2.5 py-1 rounded-lg border border-teal-700/60 transition"
              >
                Thinking sheet
              </a>
            </div>
            <div className="space-y-2 max-h-[28rem] overflow-y-auto no-scrollbar">
              {replyPatterns.map((p) => (
                <div key={p.id} className="p-3 bg-slate-950 rounded-xl border border-slate-800/90 flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold uppercase bg-slate-800 text-teal-300 px-2 py-0.5 rounded border border-slate-700">{p.category}</span>
                      <span className="text-[11px] font-mono text-slate-300">Triggers: {p.keywords}</span>
                    </div>
                    <p className="text-xs text-emerald-200 font-normal italic leading-relaxed">"{p.preferred_reply}"</p>
                  </div>
                  <button type="button" onClick={() => handleDeletePattern(p.id)} className="text-slate-500 hover:text-rose-400 p-1">✕</button>
                </div>
              ))}
            </div>
          </div>
        </PanelShell>
      )}

      {panel === 'signoff' && (
        <PanelShell title="Message sign-off">
          <form onSubmit={handleSave} className="rounded-xl border border-[#49303d] bg-[#161016] p-3 space-y-3">
            <div>
              <label className="block text-[11px] text-[#bfb0b9] mb-1">Reply language</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full bg-[#100a0e] border border-[#49303d] rounded-lg px-2.5 py-2 text-[12px] text-[#fff5f7]"
              >
                {languageOptions.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-[#bfb0b9] mb-1">Tone</label>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                className="w-full bg-[#100a0e] border border-[#49303d] rounded-lg px-2.5 py-2 text-[12px] text-[#fff5f7]"
              >
                {toneOptions.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-[#bfb0b9] mb-1">Sign-off</label>
              <input
                type="text"
                value={signature}
                onChange={(e) => setSignature(e.target.value)}
                placeholder="e.g. thanks babe x"
                className="w-full bg-[#100a0e] border border-[#49303d] rounded-lg px-2.5 py-2 text-[12px] text-[#fff5f7]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full hc-primary text-[12px] font-bold py-2.5 rounded-xl flex items-center justify-center gap-2"
            >
              <Save className="w-4 h-4" />
              <span>{loading ? 'Saving…' : 'Save'}</span>
            </button>
            {savedMsg && (
              <p className="text-center text-[11px] text-emerald-400 font-semibold">Saved</p>
            )}
          </form>
        </PanelShell>
      )}
    </div>
  );
}
