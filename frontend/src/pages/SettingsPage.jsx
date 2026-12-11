import React, { useState, useEffect } from 'react';
import { Settings, Sliders, Sparkles, Key, CheckCircle, AlertCircle, Save, MessageSquare, Tag, Smartphone } from 'lucide-react';
import { getSettings, updateSettings, getReplyPatterns, createReplyPattern, deleteReplyPattern, getOnboardingStatus, getAllClients, updateClientStatus, updateClientPhone, updateClientPasscode, getWeeklyCharge, updateWeeklyCharge, uploadPhoto, uploadVideo } from '../services/api';

import { useLanguage } from '../context/LanguageContext';
import ReplyWizard from '../components/ReplyWizard';

export default function SettingsPage() {
  const { t } = useLanguage();
  const [settingsData, setSettingsData] = useState(null);
  const [assignedPhone, setAssignedPhone] = useState(localStorage.getItem('purchased_phone_number') || '+447562859247');
  const [entranceVideo, setEntranceVideo] = useState(localStorage.getItem('entrance_video_url') || '');
  const [autoReply, setAutoReply] = useState(true);
  const [threshold, setThreshold] = useState(0.85);
  const [systemPrompt, setSystemPrompt] = useState('');
  const [language, setLanguage] = useState('Auto-detect (Match Client)');
  const [tone, setTone] = useState('Warm & Luxurious Spa');
  const [signature, setSignature] = useState('thanks babe x');
  const [replyPatterns, setReplyPatterns] = useState([]);
  const [newCategory, setNewCategory] = useState('arrival');
  const [newKeywords, setNewKeywords] = useState('');
  const [newReply, setNewReply] = useState('');
  const [loading, setLoading] = useState(false);
  const [savedMsg, setSavedMsg] = useState(false);
  
  // Master admin mode enabled if URL has ?admin=master OR logged in via master passcode
  const isMasterUrl = new URLSearchParams(window.location.search).get('admin') === 'master';
  const [isMasterAdmin, setIsMasterAdmin] = useState(isMasterUrl || localStorage.getItem('is_master_admin') === 'true');
  const [masterPasscode, setMasterPasscode] = useState(localStorage.getItem('master_admin_passcode') || '197666666');
  const [newMasterPasscode, setNewMasterPasscode] = useState('');
  const [passcodeSaved, setPasscodeSaved] = useState(false);
  const [clientList, setClientList] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [indWeeklyPrice, setIndWeeklyPrice] = useState('0.30');
  const [indMonthlyPrice, setIndMonthlyPrice] = useState('1.20');
  const [agencyWeeklyPrice, setAgencyWeeklyPrice] = useState('49.00');
  const [agencyMonthlyPrice, setAgencyMonthlyPrice] = useState('169.00');
  const [priceSavedMsg, setPriceSavedMsg] = useState(false);
  const [mediaRefresh, setMediaRefresh] = useState(0);

  useEffect(() => {
    fetchSettings();
    fetchPatterns();
    fetchClients();
    getWeeklyCharge()
      .then((d) => {
        setIndWeeklyPrice(String(d.independent_weekly ?? d.weekly_charge ?? '0.30'));
        setIndMonthlyPrice(String(d.independent_monthly ?? '1.20'));
        setAgencyWeeklyPrice(String(d.agency_weekly ?? '49.00'));
        setAgencyMonthlyPrice(String(d.agency_monthly ?? '169.00'));
      })
      .catch(() => {});
  }, []);

  const fetchClients = async () => {
    try {
      const data = await getAllClients();
      if (data && data.length > 0) {
        setClientList(data);
      }
    } catch (err) {
      console.error('Error fetching clients list:', err);
    }
  };

  const handleToggleStatus = async (clientId, currentStatus) => {
    const nextStatus = currentStatus === 'suspended' ? 'active' : 'suspended';
    try {
      await updateClientStatus(clientId, nextStatus);
      fetchClients();
    } catch (err) {
      alert('Error updating status: ' + err.message);
    }
  };

  const handleReassignPhone = async (clientId, currentPhone) => {
    const newPhone = prompt('Enter new assigned Telnyx Mobile Line for this model:', currentPhone || '+44 7791 126970');
    if (!newPhone) return;
    try {
      await updateClientPhone(clientId, newPhone.trim());
      fetchClients();
      alert(`Reassigned line for account #${clientId} to: ${newPhone.trim()}`);
    } catch (err) {
      alert('Error reassigning phone: ' + err.message);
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

  return (
    <div className="space-y-4 pb-20">
      <div className="glass-panel p-4 rounded-2xl border border-slate-800 space-y-3">
        <div className="flex items-center justify-between">
          <div className="min-w-0 flex-1 pr-2">
            <h2 className="font-bold text-base text-white flex items-center gap-2">
              <Settings className="w-5 h-5 text-emerald-400 flex-shrink-0" />
              <span className="truncate">{isMasterAdmin ? '👑 Master Agency Admin Portal' : 'Bot Control & Setup'}</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 break-words">
              {isMasterAdmin ? 'Full control over client roster, system prompts, and Telnyx lines' : 'Manage your active mobile line and message signature'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsMasterAdmin(!isMasterAdmin)}
            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition active:scale-95 flex items-center gap-1.5 flex-shrink-0 ${
              isMasterAdmin 
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 shadow-lg shadow-amber-950/40' 
                : 'bg-slate-800 text-slate-300 border-slate-700'
            }`}
          >
            <span>{isMasterAdmin ? '👑 Master Admin Mode' : '📱 Member View'}</span>
          </button>
        </div>

        {/* Master Admin Info Banner */}
        {isMasterAdmin && (
          <div className="p-3 bg-amber-950/30 border border-amber-700/50 rounded-xl flex items-center justify-between text-xs text-amber-200">
            <span className="font-semibold">🔑 Master Passcode: <span className="font-mono text-white font-extrabold tracking-wider bg-amber-900/60 px-2 py-0.5 rounded">••••••••</span></span>
            <span className="text-[11px] text-amber-400 font-medium">Full Master Admin Privileges Granted</span>
          </div>
        )}
      </div>

      {/* Guided Reply Setup Wizard */}
      <ReplyWizard
        onSaved={(res) => {
          if (res?.system_prompt) setSystemPrompt(res.system_prompt);
          if (res?.wizard?.signoff) setSignature(res.wizard.signoff);
        }}
      />

      {/* Active AI Mobile Line Display Card */}
      <div className="glass-card p-4 rounded-2xl border border-red-800/60 bg-red-950/30 shadow-xl space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-red-600 to-rose-600 flex items-center justify-center text-white shadow-lg shadow-red-900/50 flex-shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 mb-0.5">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-red-400">Assigned AI Mobile Line</span>
                <span className="bg-emerald-500/20 text-emerald-300 text-[10px] font-bold px-2 py-0.5 rounded-full border border-emerald-500/40">ACTIVE</span>
              </div>
              <p className="text-base font-mono font-bold text-white tracking-wide">
                {assignedPhone || 'Line Pending Provisioning'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              const num = assignedPhone || 'Line Pending Provisioning';
              navigator.clipboard.writeText(num);
              alert(`Copied AI Mobile Line: ${num}`);
            }}
            className="bg-red-600 hover:bg-red-500 text-white font-bold text-xs px-3 py-2 rounded-xl transition shadow-md active:scale-95 flex-shrink-0"
          >
            Copy Number
          </button>
        </div>

        {/* 1-Click Directory Links: WhatsApp & SMS */}
        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800/80">
          <button
            type="button"
            onClick={() => {
              const clean = (assignedPhone || '+447562859247').replace(/\D/g, '');
              const waUrl = `https://wa.me/${clean}`;
              navigator.clipboard.writeText(waUrl);
              alert(`Copied WhatsApp Direct Link:\n${waUrl}\n\nPaste this onto your listing!`);
            }}
            className="bg-emerald-950/40 hover:bg-emerald-900/60 border border-emerald-800/50 text-emerald-300 text-xs font-semibold py-2 px-2.5 rounded-xl transition active:scale-95 flex items-center justify-center gap-1.5"
          >
            <span>💬 Copy WhatsApp Link</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const clean = (assignedPhone || '+447562859247').replace(/\D/g, '');
              const smsUrl = `sms:+${clean}`;
              navigator.clipboard.writeText(smsUrl);
              alert(`Copied Direct SMS Link:\n${smsUrl}\n\nPaste this onto your website!`);
            }}
            className="bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-slate-200 text-xs font-semibold py-2 px-2.5 rounded-xl transition active:scale-95 flex items-center justify-center gap-1.5"
          >
            <span>📱 Copy SMS Link</span>
          </button>
        </div>
      </div>

      {/* Entrance Video & Model Photo Gallery Management Card */}
      <div className="glass-card p-4 rounded-2xl border border-slate-800 space-y-4 bg-slate-900/30">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-emerald-400" />
          <div>
            <h3 className="font-bold text-sm text-white">Media Gallery</h3>
            <p className="text-[11px] text-slate-400">1 entrance video + 5 model photos · Auto-sent by AI</p>
          </div>
        </div>

        {/* Building Entrance Video (1 slot) */}
        <div className="space-y-2 border-t border-slate-800/80 pt-3">
          <label className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
            🎥 Building Entrance Video
            <span className="text-[10px] font-normal text-slate-500">(Auto-sent when customer arrives)</span>
          </label>
          {entranceVideo ? (
            <div className="relative rounded-xl overflow-hidden border border-emerald-500/30 bg-slate-950">
              <video
                src={entranceVideo}
                controls
                className="w-full max-h-48 object-cover rounded-xl"
              />
              <div className="absolute top-2 right-2 flex gap-1.5">
                <label className="bg-slate-900/90 hover:bg-slate-800 text-white text-[10px] font-bold px-2 py-1 rounded-lg cursor-pointer backdrop-blur-sm border border-slate-700">
                  <input
                    type="file"
                    accept="video/mp4,video/quicktime,video/webm"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        setEntranceVideo(reader.result);
                        localStorage.setItem('entrance_video_url', reader.result);
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                  Replace
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setEntranceVideo('');
                    localStorage.removeItem('entrance_video_url');
                  }}
                  className="bg-rose-900/90 hover:bg-rose-800 text-white text-[10px] font-bold px-2 py-1 rounded-lg backdrop-blur-sm border border-rose-700"
                >
                  Remove
                </button>
              </div>
            </div>
          ) : (
            <label className="flex flex-col items-center justify-center h-28 border-2 border-dashed border-slate-700 hover:border-emerald-500/50 rounded-xl cursor-pointer transition-all bg-slate-950/50 hover:bg-emerald-950/20 group">
              <input
                type="file"
                accept="video/mp4,video/quicktime,video/webm"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    setEntranceVideo(reader.result);
                    localStorage.setItem('entrance_video_url', reader.result);
                  };
                  reader.readAsDataURL(file);
                }}
              />
              <span className="text-2xl mb-1 group-hover:scale-110 transition-transform">🎬</span>
              <span className="text-[11px] text-slate-400 group-hover:text-emerald-400 font-medium transition-colors">Tap to upload entrance video</span>
              <span className="text-[10px] text-slate-600">MP4, MOV, WebM · Max 50MB</span>
            </label>
          )}
        </div>

        {/* Model Photo Gallery (5 slots) */}
        <div className="space-y-2 border-t border-slate-800/80 pt-3">
          <label className="text-xs font-bold text-slate-200 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              📸 Model Photos
              <span className="text-[10px] font-normal text-slate-500">(Auto-sent when customer asks for pics)</span>
            </span>
            <span className="text-[10px] font-mono text-slate-500">
              {JSON.parse(localStorage.getItem('model_photos') || '[]').length}/5
            </span>
          </label>
          <div className="grid grid-cols-5 gap-2">
            {[0, 1, 2, 3, 4].map((slotIndex) => {
              const photos = JSON.parse(localStorage.getItem('model_photos') || '[]');
              const photo = photos[slotIndex] || null;

              return (
                <div key={slotIndex} className="aspect-[3/4] relative rounded-xl overflow-hidden">
                  {photo ? (
                    <>
                      <img
                        src={photo}
                        alt={`Model photo ${slotIndex + 1}`}
                        className="w-full h-full object-cover rounded-xl border border-emerald-500/30"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const current = JSON.parse(localStorage.getItem('model_photos') || '[]');
                          current.splice(slotIndex, 1);
                          localStorage.setItem('model_photos', JSON.stringify(current));
                          // Force re-render
                              setMediaRefresh(n => n + 1);
                          window.dispatchEvent(new Event('storage'));
                        }}
                        className="absolute top-1 right-1 bg-rose-600/90 hover:bg-rose-500 text-white w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold backdrop-blur-sm shadow-md"
                      >
                        ✕
                      </button>
                      <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/70 to-transparent p-1">
                        <span className="text-[9px] text-white font-bold">#{slotIndex + 1}</span>
                      </div>
                    </>
                  ) : (
                    <label className="flex flex-col items-center justify-center w-full h-full border-2 border-dashed border-slate-700 hover:border-emerald-500/40 rounded-xl cursor-pointer transition-all bg-slate-950/50 hover:bg-emerald-950/20 group">
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = () => {
                            const current = JSON.parse(localStorage.getItem('model_photos') || '[]');
                            if (current.length < 5) {
                              current.push(reader.result);
                              localStorage.setItem('model_photos', JSON.stringify(current));
                              // Force re-render
                                  setMediaRefresh(n => n + 1);
                            }
                          };
                          reader.readAsDataURL(file);
                        }}
                      />
                      <span className="text-lg group-hover:scale-110 transition-transform">+</span>
                      <span className="text-[9px] text-slate-500 group-hover:text-emerald-400 font-medium">{slotIndex + 1}</span>
                    </label>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 👑 MASTER ADMIN EXCLUSIVE CONTROLS */}
      {isMasterAdmin && (
        <div className="space-y-4">
          {/* Master Admin Passcode Security Settings */}
          <div className="glass-card p-4 rounded-2xl border border-rose-800/60 bg-rose-950/20 space-y-3">
            <h3 className="font-bold text-sm text-rose-300 flex items-center gap-1.5">
              <Key className="w-4 h-4 text-rose-400" />
              <span>🔐 Master Admin Passcode Security</span>
            </h3>
            <p className="text-[11px] text-slate-300">Set your private custom passcode to log into Master Admin mode</p>
            <div className="flex gap-2">
              <input
                type="text"
                value={newMasterPasscode}
                onChange={(e) => setNewMasterPasscode(e.target.value)}
                placeholder="Enter new Master Passcode (e.g. MyAgency2026!)"
                className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:ring-1 focus:ring-rose-500"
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
                className="bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs px-4 py-2 rounded-xl transition shadow-md active:scale-95 flex-shrink-0"
              >
                Save Passcode
              </button>
            </div>
            {passcodeSaved && (
              <p className="text-xs text-emerald-400 font-bold animate-fade-in">
                ✅ Master Admin Passcode updated to: <span className="font-mono text-white bg-slate-900 px-2 py-0.5 rounded">{masterPasscode}</span>
              </p>
            )}
          </div>

          {/* Master Subscription Price Control */}
          <div className="rounded-2xl border border-[#49303d] bg-[#1c131c]/90 p-4 space-y-3">
            <h3 className="hc-serif font-semibold text-base text-[#fff5f7] flex items-center gap-2">
              <Tag className="w-4 h-4 text-[#ed87a5]" />
              <span>Master Subscription Price Manager</span>
            </h3>
            <p className="text-[11px] text-[#bfb0b9]">
              Set Independent Model (Weekly &amp; Monthly) and Agency (2–5 girls) membership prices
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Independent Model Weekly */}
              <div className="bg-[#100a0e]/60 border border-[#49303d] rounded-xl p-3 space-y-1.5">
                <label className="block text-[11px] font-semibold text-[#f5a9bf]">
                  Independent Model — Weekly
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2 text-xs text-[#bfb0b9] font-bold">£</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0.30"
                    value={indWeeklyPrice}
                    onChange={(e) => setIndWeeklyPrice(e.target.value)}
                    placeholder="14.99"
                    className="w-full bg-[#1c131c] border border-[#49303d] rounded-xl pl-7 pr-3 py-1.5 text-xs text-[#fff5f7] font-bold focus:outline-none focus:border-[#ed87a5]"
                  />
                </div>
              </div>

              {/* Independent Model Monthly */}
              <div className="bg-[#100a0e]/60 border border-[#49303d] rounded-xl p-3 space-y-1.5">
                <label className="block text-[11px] font-semibold text-[#f5a9bf]">
                  Independent Model — Monthly
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2 text-xs text-[#bfb0b9] font-bold">£</span>
                  <input
                    type="number"
                    step="0.01"
                    min="1.00"
                    value={indMonthlyPrice}
                    onChange={(e) => setIndMonthlyPrice(e.target.value)}
                    placeholder="49.00"
                    className="w-full bg-[#1c131c] border border-[#49303d] rounded-xl pl-7 pr-3 py-1.5 text-xs text-[#fff5f7] font-bold focus:outline-none focus:border-[#ed87a5]"
                  />
                </div>
              </div>

              {/* Agency 2-5 Girls Weekly */}
              <div className="bg-[#100a0e]/60 border border-[#49303d] rounded-xl p-3 space-y-1.5">
                <label className="block text-[11px] font-semibold text-[#f5a9bf]">
                  Agency (2–5 Girls) — Weekly
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2 text-xs text-[#bfb0b9] font-bold">£</span>
                  <input
                    type="number"
                    step="0.01"
                    min="1.00"
                    value={agencyWeeklyPrice}
                    onChange={(e) => setAgencyWeeklyPrice(e.target.value)}
                    placeholder="49.00"
                    className="w-full bg-[#1c131c] border border-[#49303d] rounded-xl pl-7 pr-3 py-1.5 text-xs text-[#fff5f7] font-bold focus:outline-none focus:border-[#ed87a5]"
                  />
                </div>
              </div>

              {/* Agency 2-5 Girls Monthly */}
              <div className="bg-[#100a0e]/60 border border-[#49303d] rounded-xl p-3 space-y-1.5">
                <label className="block text-[11px] font-semibold text-[#f5a9bf]">
                  Agency (2–5 Girls) — Monthly
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2 text-xs text-[#bfb0b9] font-bold">£</span>
                  <input
                    type="number"
                    step="0.01"
                    min="1.00"
                    value={agencyMonthlyPrice}
                    onChange={(e) => setAgencyMonthlyPrice(e.target.value)}
                    placeholder="169.00"
                    className="w-full bg-[#1c131c] border border-[#49303d] rounded-xl pl-7 pr-3 py-1.5 text-xs text-[#fff5f7] font-bold focus:outline-none focus:border-[#ed87a5]"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await updateWeeklyCharge({
                      weekly_charge: parseFloat(indWeeklyPrice || '0.30'),
                      independent_weekly: parseFloat(indWeeklyPrice || '0.30'),
                      independent_monthly: parseFloat(indMonthlyPrice || '1.20'),
                      agency_weekly: parseFloat(agencyWeeklyPrice || '49.00'),
                      agency_monthly: parseFloat(agencyMonthlyPrice || '169.00'),
                    });
                    setPriceSavedMsg(true);
                    setTimeout(() => setPriceSavedMsg(false), 4000);
                  } catch (err) {
                    alert('Error updating prices: ' + err.message);
                  }
                }}
                className="hc-primary text-xs font-bold px-4 py-2 rounded-xl transition active:scale-95"
              >
                Save All Prices
              </button>

              {priceSavedMsg && (
                <p className="text-xs text-emerald-300 font-semibold">
                  ✅ Prices saved (Ind: £{indWeeklyPrice}/wk · £{indMonthlyPrice}/mo | Agency 2–5: £{agencyWeeklyPrice}/wk · £{agencyMonthlyPrice}/mo)
                </p>
              )}
            </div>
          </div>

          {/* Registered Agency Members Roster */}
          <div className="rounded-2xl border border-[#49303d] bg-[#1c131c]/90 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="hc-serif font-semibold text-base text-[#fff5f7] flex items-center gap-2">
                <Key className="w-4 h-4 text-[#ed87a5]" />
                <span>Client Roster &amp; Membership History</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  const items = clientList.length > 0 ? clientList : [];
                  const csvHeader = 'ID,Model Name,Email,Assigned Line,Status,Member Since,Weeks,Months,Activated At\n';
                  const csvRows = items
                    .map((c) => {
                      const since = c.created_at ? new Date(c.created_at).toISOString().slice(0, 10) : '';
                      const act = c.onboarded_at ? new Date(c.onboarded_at).toISOString().slice(0, 10) : 'Pending';
                      return `${c.id},"${c.model_name || ''}","${c.email || ''}","${c.phone_number || ''}",${c.status || 'active'},${since},${c.weeks_member ?? 0},${c.months_member ?? 0},${act}`;
                    })
                    .join('\n');
                  const blob = new Blob([csvHeader + csvRows], { type: 'text/csv' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `HablaChat_Client_History_${new Date().toISOString().slice(0, 10)}.csv`;
                  a.click();
                }}
                className="bg-[#351e2b] hover:border-[#ed87a5] text-[#f5a9bf] border border-[#a75b75] text-[11px] font-bold px-2.5 py-1 rounded-lg transition active:scale-95 flex items-center gap-1"
              >
                📥 Export CSV
              </button>
            </div>

            {/* Real-time Search Bar */}
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="🔍 Search clients by name, email, or WhatsApp/SIM line..."
              className="w-full bg-[#100a0e]/70 border border-[#49303d] rounded-xl px-3 py-2 text-xs text-[#fff5f7] placeholder-[#bfb0b9]/60 focus:outline-none focus:border-[#ed87a5]"
            />

            {/* Member Action Cards List */}
            <div className="space-y-2 max-h-96 overflow-y-auto no-scrollbar">
              {clientList
                .filter(c =>
                  !searchTerm ||
                  (c.model_name && c.model_name.toLowerCase().includes(searchTerm.toLowerCase())) ||
                  (c.email && c.email.toLowerCase().includes(searchTerm.toLowerCase())) ||
                  (c.phone_number && c.phone_number.includes(searchTerm))
                )
                .length === 0 ? (
                  <div className="p-4 bg-[#100a0e]/60 rounded-xl border border-[#49303d] text-center space-y-1">
                    <p className="text-xs font-semibold text-[#fff5f7]">No registered member accounts yet</p>
                    <p className="text-[11px] text-[#bfb0b9]">New model signups and active subscriptions will appear here in real time.</p>
                  </div>
                ) : (
                  clientList
                    .filter(c =>
                      !searchTerm ||
                      (c.model_name && c.model_name.toLowerCase().includes(searchTerm.toLowerCase())) ||
                      (c.email && c.email.toLowerCase().includes(searchTerm.toLowerCase())) ||
                      (c.phone_number && c.phone_number.includes(searchTerm))
                    )
                    .map((c) => {
                      const isSuspended = c.status === 'suspended';
                      const fmtDate = (iso) => {
                        if (!iso) return '—';
                        const d = new Date(iso);
                        return isNaN(d.getTime()) ? String(iso) : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
                      };
                      const memberSince = fmtDate(c.created_at || c.onboarded_at);
                      const activatedDate = c.onboarded_at ? fmtDate(c.onboarded_at) : 'Pending';
                      const weeks = c.weeks_member ?? 0;
                      const months = c.months_member ?? 0;
                      const tenureLabel = months >= 1
                        ? `${months} mo${months === 1 ? '' : 's'} (${weeks} wks)`
                        : `${weeks} wk${weeks === 1 ? '' : 's'}`;

                      return (
                        <div key={c.id} className="p-3 bg-[#100a0e]/70 rounded-xl border border-[#49303d] space-y-2 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="font-bold text-[#fff5f7]">{c.model_name || 'Anna Model'}</p>
                              <p className="text-[11px] text-[#bfb0b9] font-mono">{c.email} • {c.phone_number}</p>
                            </div>
                            <span className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border ${
                              isSuspended
                                ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                                : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                            }`}>
                              {isSuspended ? 'SUSPENDED' : 'ACTIVE'}
                            </span>
                          </div>

                          {/* Membership History Badges */}
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#bfb0b9] bg-[#1c131c] border border-[#49303d]/60 rounded-lg px-2.5 py-1.5">
                            <span>📅 Joined: <strong className="text-[#fff5f7]">{memberSince}</strong></span>
                            <span className="text-[#49303d]">|</span>
                            <span>⏱️ Tenure: <strong className="text-[#ed87a5]">{tenureLabel}</strong></span>
                            <span className="text-[#49303d]">|</span>
                            <span>✅ Activated: <strong className="text-[#fff5f7]">{activatedDate}</strong></span>
                          </div>

                          {/* 1-Click Action Controls */}
                          <div className="flex flex-wrap items-center justify-end gap-2 pt-1 border-t border-[#49303d]/50">
                            <button
                              type="button"
                              onClick={() => handleUpdatePasscode(c.id, c.passcode)}
                              className="bg-[#241722] hover:border-[#ed87a5] text-[#f5a9bf] border border-[#49303d] text-[10px] font-bold px-2.5 py-1 rounded-lg transition active:scale-95 flex items-center gap-1"
                              title="Set or Update Account PIN / Password"
                            >
                              🔑 PIN: {c.passcode || '••••'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReassignPhone(c.id, c.phone_number)}
                              className="bg-[#241722] hover:border-[#ed87a5] text-[#fff5f7] border border-[#49303d] text-[10px] font-bold px-2.5 py-1 rounded-lg transition active:scale-95"
                            >
                              📱 Reassign Line
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(c.id, c.status)}
                              className={`border text-[10px] font-extrabold px-2.5 py-1 rounded-lg transition active:scale-95 ${
                                isSuspended
                                  ? 'bg-emerald-950/60 hover:bg-emerald-900 text-emerald-300 border-emerald-700/60'
                                  : 'bg-rose-950/60 hover:bg-rose-900 text-rose-300 border-rose-800/60'
                              }`}
                            >
                              {isSuspended ? '🟢 Reactivate Account' : '🔴 Suspend Account'}
                            </button>
                          </div>
                        </div>
                      );
                    })
                )}
            </div>
          </div>

          {/* Master Claude Prompt & Engine Customization */}
          <div className="glass-card p-4 rounded-2xl border border-slate-800 space-y-2">
            <h3 className="font-bold text-sm text-white flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-emerald-400" />
              <span>Claude Master System Prompt</span>
            </h3>
            <p className="text-[11px] text-slate-400">Services, pricing, cancellation policies, and studio rules</p>
            <textarea
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              rows={6}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-slate-200 font-mono focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
          </div>

          {/* Simulation Reply Library */}
          <div className="glass-card p-4 rounded-2xl border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-white flex items-center gap-1.5">
                <MessageSquare className="w-4 h-4 text-teal-400" />
                <span>Simulation Reply Library</span>
              </h3>
              <a
                href="/thinking-sheet.html"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] text-teal-300 hover:text-white font-semibold bg-teal-950/80 hover:bg-teal-900 px-2.5 py-1 rounded-lg border border-teal-700/60 transition flex items-center gap-1"
              >
                🧠 Print Thinking Sheet
              </a>
            </div>
            <p className="text-[11px] text-slate-400">Define specific client inquiry triggers and your exact preferred responses.</p>
            <div className="space-y-2 max-h-60 overflow-y-auto no-scrollbar">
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
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-4">
        {/* Custom Message Signature */}
        <div className="glass-card p-4 rounded-2xl border border-slate-800 space-y-2">
          <h3 className="font-bold text-sm text-white flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            <span>Custom Message Sign-off</span>
          </h3>
          <p className="text-[11px] text-slate-400">This signature is added to the end of your automated client replies</p>
          <input
            type="text"
            value={signature}
            onChange={(e) => setSignature(e.target.value)}
            placeholder="e.g. thanks babe x"
            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-emerald-500 font-medium"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-red-600 hover:bg-red-500 text-white font-bold text-sm py-3.5 rounded-xl shadow-lg flex items-center justify-center gap-2 transition active:scale-95"
        >
          <Save className="w-4 h-4" />
          <span>{loading ? 'Saving Setup...' : 'Save Setup Settings'}</span>
        </button>

        {savedMsg && (
          <p className="text-center text-xs text-emerald-400 font-semibold animate-fade-in">
            ✅ Language, Tone & Settings updated successfully!
          </p>
        )}
      </form>
    </div>
  );
}
