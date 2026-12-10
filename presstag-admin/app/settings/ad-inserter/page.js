/// This is the Ad Inserter settings page. It allows admins to create and manage ad blocks that can be injected into various parts of the website (header, footer, article content, sidebar, etc.). Each ad block has a name, code (HTML/JS), position, priority, and display conditions (device types, page types). Admins can create new ad blocks, edit existing ones, toggle their active status, and delete them. The page uses modals for creating/editing ad blocks and provides real-time feedback with toast notifications. It also handles loading states and empty states gracefully.
'use client';

import React, { useState, useEffect } from 'react';
import { Plus, Trash2, Edit2, Save, X, Code, Layout, Check } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { toast } from 'react-hot-toast';
import { getTenantId } from '../../../lib/api';
import AdPlacementPreview, { AD_POSITIONS } from '../../../components/AdPlacementPreview';

const createEmptyFormData = () => ({
  name: '',
  code: '',
  position: 'article_middle',
  isActive: true,
  priority: 10,
  displayConditions: {
    devices: ['desktop', 'tablet', 'mobile'],
    pageTypes: ['home', 'post', 'page', 'category', 'tag', 'author', 'search'],
    insertionParameter: 1,
    countries: [],
    countryMode: 'include',
    minimumAge: '',
    maximumAge: '',
    startDate: '',
    endDate: '',
  },
});

export default function AdInserterPage() {
  const { isDark } = useTheme();
  const BASE = '/api/backend';
  const [ads, setAds] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [adsTxt, setAdsTxt] = useState('');
  const [isAdsTxtLoading, setIsAdsTxtLoading] = useState(true);
  const [isAdsTxtSaving, setIsAdsTxtSaving] = useState(false);
  const [htmlInjections, setHtmlInjections] = useState({ head: '', headEnd: '', bodyStart: '', bodyEnd: '' });
  const [isHtmlInjectionsLoading, setIsHtmlInjectionsLoading] = useState(true);
  const [isHtmlInjectionsSaving, setIsHtmlInjectionsSaving] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAd, setEditingAd] = useState(null);

  // Form state
  const [formData, setFormData] = useState(createEmptyFormData);
  const [countryCodes, setCountryCodes] = useState('');
  // The ad code shown in the preview; set when "Preview ad" is pressed.
  const [previewCode, setPreviewCode] = useState('');
  const [mapPosition, setMapPosition] = useState('');

  const positions = [
    { value: 'header_top', label: 'Before Header' },
    { value: 'header_inside', label: 'Inside Header' },
    { value: 'header_bottom', label: 'After Header' },
    { value: 'footer_top', label: 'Before Footer' },
    { value: 'footer_bottom', label: 'After Footer' },
    { value: 'article_top', label: 'Before Article Content' },
    { value: 'article_middle', label: 'Middle of Article Content' },
    { value: 'article_bottom', label: 'After Article Content' },
    { value: 'article_paragraph', label: 'After Paragraph' },
    { value: 'article_image', label: 'After Image' },
    { value: 'sidebar_top', label: 'Sidebar Top' },
    { value: 'sidebar_bottom', label: 'Sidebar Bottom' },
    { value: 'custom_hook', label: 'Custom Hook' }
  ];

  const deviceOptions = [
      { id: 'desktop', label: 'Desktop' },
      { id: 'tablet', label: 'Tablet' },
      { id: 'mobile', label: 'Mobile' }
  ];

  const pageTypeOptions = [
      { id: 'home', label: 'Homepage' },
      { id: 'post', label: 'Posts' },
      { id: 'page', label: 'Static Pages' },
      { id: 'category', label: 'Categories' },
      { id: 'tag', label: 'Tags' },
      { id: 'author', label: 'Author Pages' },
      { id: 'search', label: 'Search Results' }
  ];

  useEffect(() => {
    fetchAds();
    fetchAdsTxt();
    fetchHtmlInjections();
  }, []);

  const fetchAds = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${BASE}/api/ad-blocks`, {
          headers: { 'Authorization': `Bearer ${token}`, 'x-tenant-id': getTenantId() }
      });
      if (res.ok) {
        const data = await res.json();
        setAds(data);
      } else {
          // toast.error('Failed to load ad blocks');
          console.error('Failed to load ad blocks');
      }
    } catch (error) {
      console.error(error);
      // toast.error('Error connecting to server');
    } finally {
      setIsLoading(false);
    }
  };

  const fetchAdsTxt = async () => {
    try {
      const res = await fetch(`${BASE}/api/ads-txt`, {
        headers: { 'x-tenant-id': getTenantId() },
      });
      if (res.ok) {
        const data = await res.json();
        setAdsTxt(String(data?.adsTxt || ''));
      } else {
        console.error('Failed to load ads.txt');
      }
    } catch (error) {
      console.error(error);
    } finally {
      setIsAdsTxtLoading(false);
    }
  };

  const saveAdsTxt = async () => {
    try {
      setIsAdsTxtSaving(true);
      const token = localStorage.getItem('token');
      const res = await fetch(`${BASE}/api/ads-txt`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'x-tenant-id': getTenantId(),
        },
        body: JSON.stringify({ adsTxt }),
      });
      if (res.ok) {
        toast.success('ads.txt saved successfully');
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || 'Failed to save ads.txt');
      }
    } catch {
      toast.error('Failed to save ads.txt');
    } finally {
      setIsAdsTxtSaving(false);
    }
  };

  const fetchHtmlInjections = async () => {
    try {
      const res = await fetch(`${BASE}/api/html-injections`, {
        headers: { 'x-tenant-id': getTenantId() },
      });
      if (res.ok) {
        const data = await res.json();
        const inj = data?.htmlInjections || {};
        setHtmlInjections({
          head: String(inj.head || ''),
          headEnd: String(inj.headEnd || ''),
          bodyStart: String(inj.bodyStart || ''),
          bodyEnd: String(inj.bodyEnd || ''),
        });
      } else {
        console.error('Failed to load html injections');
      }
    } catch (error) {
      console.error(error);
    } finally {
      setIsHtmlInjectionsLoading(false);
    }
  };

  const saveHtmlInjections = async () => {
    try {
      setIsHtmlInjectionsSaving(true);
      const token = localStorage.getItem('token');
      const res = await fetch(`${BASE}/api/html-injections`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'x-tenant-id': getTenantId(),
        },
        body: JSON.stringify({ htmlInjections }),
      });
      if (res.ok) {
        toast.success('HTML injections saved successfully');
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || 'Failed to save HTML injections');
      }
    } catch {
      toast.error('Failed to save HTML injections');
    } finally {
      setIsHtmlInjectionsSaving(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const countries = countryCodes.split(',').map(country => country.trim().toUpperCase()).filter(Boolean);
    if (countries.some(country => !/^[A-Z]{2}$/.test(country))) {
      toast.error('Enter country codes as two-letter ISO codes, separated by commas');
      return;
    }
    const { minimumAge, maximumAge, startDate, endDate } = formData.displayConditions;
    if ((minimumAge !== '' && (!Number.isInteger(Number(minimumAge)) || Number(minimumAge) < 0 || Number(minimumAge) > 120)) ||
        (maximumAge !== '' && (!Number.isInteger(Number(maximumAge)) || Number(maximumAge) < 0 || Number(maximumAge) > 120))) {
      toast.error('Age limits must be whole numbers from 0 to 120');
      return;
    }
    if (minimumAge !== '' && maximumAge !== '' && Number(minimumAge) > Number(maximumAge)) {
      toast.error('Minimum age cannot be greater than maximum age');
      return;
    }
    if (startDate && endDate && startDate > endDate) {
      toast.error('The end date must be on or after the start date');
      return;
    }
    try {
      const token = localStorage.getItem('token');
      const url = editingAd 
        ? `${BASE}/api/ad-blocks/${editingAd._id}`
        : `${BASE}/api/ad-blocks`;
      
      const method = editingAd ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'x-tenant-id': getTenantId(),
        },
        body: JSON.stringify({
          ...formData,
          displayConditions: {
            ...formData.displayConditions,
            countries: [...new Set(countries)],
            minimumAge: minimumAge === '' ? undefined : Number(minimumAge),
            maximumAge: maximumAge === '' ? undefined : Number(maximumAge),
          },
        })
      });

      if (res.ok) {
        toast.success(`Ad block ${editingAd ? 'updated' : 'created'} successfully`);
        setIsModalOpen(false);
        setEditingAd(null);
        setFormData(createEmptyFormData());
        setCountryCodes('');
        fetchAds();
      } else {
        const err = await res.json();
        toast.error(err.error || 'Operation failed');
      }
    } catch (error) {
      toast.error('Error saving ad block');
    }
  };

  const handleEdit = (ad) => {
    setEditingAd(ad);
    setFormData({
      name: ad.name,
      code: ad.code,
      position: ad.position,
      isActive: ad.isActive,
      priority: ad.priority,
      displayConditions: {
          devices: ad.displayConditions?.devices || ['desktop', 'tablet', 'mobile'],
          pageTypes: ad.displayConditions?.pageTypes || ['home', 'post', 'page', 'category', 'tag', 'author', 'search'],
          insertionParameter: ad.displayConditions?.insertionParameter || 1,
          countryMode: ad.displayConditions?.countryMode || 'include',
          minimumAge: ad.displayConditions?.minimumAge ?? '',
          maximumAge: ad.displayConditions?.maximumAge ?? '',
          startDate: ad.displayConditions?.startDate || '',
          endDate: ad.displayConditions?.endDate || '',
      }
    });
    setCountryCodes((ad.displayConditions?.countries || []).join(', '));
    setPreviewCode('');
    setIsModalOpen(true);
  };

  const handleDeviceToggle = (deviceId) => {
    setFormData(prev => {
        const current = prev.displayConditions.devices;
        const updated = current.includes(deviceId) 
            ? current.filter(d => d !== deviceId)
            : [...current, deviceId];
        return {
            ...prev,
            displayConditions: {
                ...prev.displayConditions,
                devices: updated
            }
        };
    });
  };

  const handlePageTypeToggle = (typeId) => {
    setFormData(prev => {
        const current = prev.displayConditions.pageTypes;
        const updated = current.includes(typeId) 
            ? current.filter(t => t !== typeId)
            : [...current, typeId];
        return {
            ...prev,
            displayConditions: {
                ...prev.displayConditions,
                pageTypes: updated
            }
        };
    });
  };

  const handleDelete = async (id) => {
    if (!confirm('Are you sure you want to delete this ad block?')) return;
    try {
        const token = localStorage.getItem('token');
        const res = await fetch(`${BASE}/api/ad-blocks/${id}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}`, 'x-tenant-id': getTenantId() }
        });
        if (res.ok) {
            toast.success('Ad block deleted');
            fetchAds();
        } else {
            toast.error('Failed to delete');
        }
    } catch (error) {
        toast.error('Error deleting ad block');
    }
  };

  const toggleStatus = async (ad) => {
      try {
        const token = localStorage.getItem('token');
        const res = await fetch(`${BASE}/api/ad-blocks/${ad._id}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`,
                'x-tenant-id': getTenantId(),
            },
            body: JSON.stringify({ isActive: !ad.isActive })
        });
        if (res.ok) {
            fetchAds();
            toast.success('Status updated');
        }
      } catch (error) {
          toast.error('Failed to update status');
      }
  };

  // Styles
  const cardClass = `p-6 rounded-xl border ${isDark ? 'bg-gray-900 border-white/10' : 'bg-white border-gray-200'} shadow-sm`;
  const inputClass = `w-full px-3 py-2 rounded-lg border shadow-sm text-sm ${isDark ? 'bg-gray-800 border-white/10 text-white' : 'bg-white border-gray-300 text-gray-900'} focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 outline-none transition-colors`;
  const labelClass = `block text-sm font-medium mb-1 ${isDark ? 'text-gray-300' : 'text-gray-700'}`;
  const btnClass = "px-4 py-2 rounded-lg font-medium transition-colors flex items-center gap-2";

  return (
    <div className={`pt-2 pb-8 ${isDark ? 'text-white' : 'text-gray-900'}`}>
      <div className="max-w-6xl mx-auto">
        <div className={`${cardClass} mb-8`}>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-xl font-bold">ads.txt</h2>
              <p className={`mt-1 text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
                Served at /ads.txt on the frontend
              </p>
            </div>
            <button
              onClick={saveAdsTxt}
              disabled={isAdsTxtSaving || isAdsTxtLoading}
              className={`${btnClass} ${isAdsTxtSaving || isAdsTxtLoading ? 'bg-gray-400 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700'} text-white`}
            >
              <Save size={16} />
              {isAdsTxtSaving ? 'Saving...' : 'Save'}
            </button>
          </div>
          <textarea
            className={`w-full rounded-lg border font-mono text-sm p-4 h-64 ${isDark ? 'bg-gray-900 border-gray-700 text-gray-100' : 'bg-white border-gray-200 text-gray-900'}`}
            placeholder="google.com, pub-0000000000000000, DIRECT, f08c47fec0942fa0"
            value={adsTxt}
            onChange={(e) => setAdsTxt(e.target.value)}
            spellCheck={false}
          />
        </div>

        <div className={`${cardClass} mb-8`}>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-xl font-bold">HTML Injections</h2>
              <p className={`mt-1 text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
                Add scripts/meta tags in head or body (GTM, verification, preconnect, etc.)
              </p>
            </div>
            <button
              onClick={saveHtmlInjections}
              disabled={isHtmlInjectionsSaving || isHtmlInjectionsLoading}
              className={`${btnClass} ${isHtmlInjectionsSaving || isHtmlInjectionsLoading ? 'bg-gray-400 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700'} text-white`}
            >
              <Save size={16} />
              {isHtmlInjectionsSaving ? 'Saving...' : 'Save'}
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Head (top)</label>
              <textarea
                className={`w-full rounded-lg border font-mono text-sm p-3 h-40 ${isDark ? 'bg-gray-900 border-gray-700 text-gray-100' : 'bg-white border-gray-200 text-gray-900'}`}
                value={htmlInjections.head}
                onChange={(e) => setHtmlInjections(prev => ({ ...prev, head: e.target.value }))}
                spellCheck={false}
              />
            </div>
            <div>
              <label className={labelClass}>Head (end)</label>
              <textarea
                className={`w-full rounded-lg border font-mono text-sm p-3 h-40 ${isDark ? 'bg-gray-900 border-gray-700 text-gray-100' : 'bg-white border-gray-200 text-gray-900'}`}
                value={htmlInjections.headEnd}
                onChange={(e) => setHtmlInjections(prev => ({ ...prev, headEnd: e.target.value }))}
                spellCheck={false}
              />
            </div>
            <div>
              <label className={labelClass}>Body (start)</label>
              <textarea
                className={`w-full rounded-lg border font-mono text-sm p-3 h-40 ${isDark ? 'bg-gray-900 border-gray-700 text-gray-100' : 'bg-white border-gray-200 text-gray-900'}`}
                value={htmlInjections.bodyStart}
                onChange={(e) => setHtmlInjections(prev => ({ ...prev, bodyStart: e.target.value }))}
                spellCheck={false}
              />
            </div>
            <div>
              <label className={labelClass}>Body (end)</label>
              <textarea
                className={`w-full rounded-lg border font-mono text-sm p-3 h-40 ${isDark ? 'bg-gray-900 border-gray-700 text-gray-100' : 'bg-white border-gray-200 text-gray-900'}`}
                value={htmlInjections.bodyEnd}
                onChange={(e) => setHtmlInjections(prev => ({ ...prev, bodyEnd: e.target.value }))}
                spellCheck={false}
              />
            </div>
          </div>
        </div>

        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Ad Inserter</h1>
            <p className={`mt-2 ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
              Manage ad codes and injections across your website
            </p>
          </div>
          <button 
            onClick={() => {
                setEditingAd(null);
                setFormData(createEmptyFormData());
                setCountryCodes('');
                setPreviewCode('');
                setIsModalOpen(true);
            }}
            className={`${btnClass} bg-blue-600 text-white hover:bg-blue-700`}
          >
            <Plus size={20} />
            New Ad Block
          </button>
        </div>

        <div className={`${cardClass} mb-8`}>
          <h2 className="text-xl font-bold">Where ads can go</h2>
          <p className={`mt-1 mb-4 text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
            Every placement area on the website, drawn on a sample page. Pick one to see where it sits and what it is for.
          </p>
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-6">
            <AdPlacementPreview position={mapPosition} showAll isDark={isDark} />
            <ul className="space-y-1 max-h-[70vh] overflow-auto">
              {positions.map(p => {
                const meta = AD_POSITIONS[p.value] || {};
                const on = mapPosition === p.value;
                return (
                  <li key={p.value}>
                    <button type="button" onClick={() => setMapPosition(on ? '' : p.value)} className={`w-full text-left rounded-lg px-3 py-2 border transition-colors ${on ? 'border-blue-500 bg-blue-50 text-gray-900' : isDark ? 'border-gray-700 hover:bg-gray-700' : 'border-gray-200 hover:bg-gray-50'}`}>
                      <div className="text-sm font-semibold">{p.label}</div>
                      <div className={`text-xs mt-0.5 ${on ? 'text-gray-600' : 'text-gray-500'}`}>{meta.where}</div>
                      <div className={`text-[11px] mt-1 ${on ? 'text-gray-600' : 'text-gray-400'}`}>{meta.pages} · {meta.size}</div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        {isLoading ? (
            <div className="text-center py-10">Loading...</div>
        ) : (
            <div className="grid gap-4">
                {ads.map(ad => (
                    <div key={ad._id} className={cardClass + " flex items-center justify-between"}>
                        <div className="flex-1">
                            <div className="flex items-center gap-3 mb-1">
                                <h3 className="font-semibold text-lg">{ad.name}</h3>
                                <span className={`text-xs px-2 py-0.5 rounded-full border ${ad.isActive ? 'bg-green-100 text-green-700 border-green-200' : 'bg-gray-100 text-gray-600 border-gray-200'}`}>
                                    {ad.isActive ? 'Active' : 'Inactive'}
                                </span>
                            </div>
                            <div className="flex items-center gap-4 text-sm text-gray-500">
                                <span className="flex items-center gap-1"><Layout size={14} /> {positions.find(p => p.value === ad.position)?.label || ad.position}</span>
                                <span className="flex items-center gap-1"><Code size={14} /> Priority: {ad.priority}</span>
                            </div>
                            {AD_POSITIONS[ad.position] ? <p className="text-xs text-gray-400 mt-1">{AD_POSITIONS[ad.position].where}</p> : null}
                        </div>
                        <div className="flex items-center gap-2">
                            <button onClick={() => toggleStatus(ad)} className={`p-2 rounded-lg transition-colors ${isDark ? 'hover:bg-gray-700' : 'hover:bg-gray-100'}`} title="Toggle Status">
                                {ad.isActive ? <Check className="text-green-500" size={20} /> : <X className="text-gray-400" size={20} />}
                            </button>
                            <button onClick={() => handleEdit(ad)} className={`p-2 rounded-lg transition-colors ${isDark ? 'hover:bg-gray-700' : 'hover:bg-gray-100'}`} title="Edit">
                                <Edit2 size={20} className="text-blue-500" />
                            </button>
                            <button onClick={() => handleDelete(ad._id)} className={`p-2 rounded-lg transition-colors ${isDark ? 'hover:bg-gray-700' : 'hover:bg-gray-100'}`} title="Delete">
                                <Trash2 size={20} className="text-red-500" />
                            </button>
                        </div>
                    </div>
                ))}
                {ads.length === 0 && (
                    <div className="text-center py-12 text-gray-500">
                        No ad blocks found. Create one to get started.
                    </div>
                )}
            </div>
        )}

        {/* Modal */}
        {isModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
                <div className={`w-full max-w-4xl rounded-xl shadow-2xl ${isDark ? 'bg-gray-800' : 'bg-white'} max-h-[90vh] overflow-y-auto`}>
                    <div className={`p-6 border-b ${isDark ? 'border-gray-700' : 'border-gray-100'} flex justify-between items-center sticky top-0 ${isDark ? 'bg-gray-800' : 'bg-white'} z-10`}>
                        <h2 className="text-xl font-bold">{editingAd ? 'Edit Ad Block' : 'New Ad Block'}</h2>
                        <button onClick={() => setIsModalOpen(false)} className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-full">
                            <X size={20} />
                        </button>
                    </div>
                    
                    <form onSubmit={handleSubmit} className="p-6 space-y-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="space-y-4">
                                <div>
                                    <label className={labelClass}>Name</label>
                                    <input 
                                        type="text" 
                                        value={formData.name}
                                        onChange={e => setFormData({...formData, name: e.target.value})}
                                        className={inputClass}
                                        placeholder="e.g. Homepage Header"
                                        required
                                    />
                                </div>
                                
                                <div>
                                    <label className={labelClass}>Position</label>
                                    <select 
                                        value={formData.position}
                                        onChange={e => setFormData({...formData, position: e.target.value})}
                                        className={inputClass}
                                    >
                                        {positions.map(p => (
                                            <option key={p.value} value={p.value}>{p.label}</option>
                                        ))}
                                    </select>
                                    {AD_POSITIONS[formData.position] ? (
                                        <p className="text-xs text-gray-500 mt-1">
                                            {AD_POSITIONS[formData.position].where} Shown on: {AD_POSITIONS[formData.position].pages}. Best size: {AD_POSITIONS[formData.position].size}.
                                        </p>
                                    ) : null}
                                </div>

                                <div>
                                    <label className={labelClass}>Priority (Higher = Displayed First)</label>
                                    <input 
                                        type="number" 
                                        value={formData.priority}
                                        onChange={e => setFormData({...formData, priority: e.target.value})}
                                        className={inputClass}
                                        min="1"
                                    />
                                </div>
                            </div>

                            <div className="space-y-4">
                                <div>
                                    <label className={labelClass}>Ad Code (HTML/JS)</label>
                                    <textarea 
                                        value={formData.code}
                                        onChange={e => setFormData({...formData, code: e.target.value})}
                                        className={`${inputClass} font-mono text-sm`}
                                        rows={8}
                                        placeholder="<script>...</script>"
                                        required
                                    />
                                </div>
                            </div>
                        </div>

                        <div className={`p-4 rounded-xl border ${isDark ? 'border-gray-700 bg-gray-700/30' : 'border-gray-100 bg-gray-50'}`}>
                            <h3 className="font-semibold mb-3 text-sm uppercase tracking-wider text-gray-500">Display Conditions</h3>
                            
                            <div className="space-y-4">
                                <div>
                                    <label className="text-xs font-semibold mb-2 block">Devices</label>
                                    <div className="flex flex-wrap gap-2">
                                        {deviceOptions.map(device => (
                                            <button
                                                key={device.id}
                                                type="button"
                                                onClick={() => handleDeviceToggle(device.id)}
                                                className={`px-3 py-1.5 rounded-lg text-sm border transition-all ${
                                                    formData.displayConditions.devices.includes(device.id)
                                                        ? 'bg-blue-600 text-white border-blue-600'
                                                        : isDark ? 'bg-gray-800 border-gray-600 text-gray-300' : 'bg-white border-gray-300 text-gray-700'
                                                }`}
                                            >
                                                {device.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div>
                                    <label className="text-xs font-semibold mb-2 block">Page Types</label>
                                    <div className="flex flex-wrap gap-2">
                                        {pageTypeOptions.map(type => (
                                            <button
                                                key={type.id}
                                                type="button"
                                                onClick={() => handlePageTypeToggle(type.id)}
                                                className={`px-3 py-1.5 rounded-lg text-sm border transition-all ${
                                                    formData.displayConditions.pageTypes.includes(type.id)
                                                        ? 'bg-purple-600 text-white border-purple-600'
                                                        : isDark ? 'bg-gray-800 border-gray-600 text-gray-300' : 'bg-white border-gray-300 text-gray-700'
                                                }`}
                                            >
                                                {type.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className={labelClass}>Country targeting</label>
                                        <select
                                            value={formData.displayConditions.countryMode || 'include'}
                                            onChange={e => setFormData(prev => ({
                                                ...prev,
                                                displayConditions: { ...prev.displayConditions, countryMode: e.target.value }
                                            }))}
                                            className={inputClass}
                                        >
                                            <option value="include">Show only in these countries</option>
                                            <option value="exclude">Hide in these countries</option>
                                        </select>
                                        <input
                                            type="text"
                                            value={countryCodes}
                                            onChange={e => setCountryCodes(e.target.value)}
                                            className={`${inputClass} mt-2`}
                                            placeholder="US, GB, IN"
                                            aria-label="Two-letter country codes"
                                        />
                                        <p className="text-xs text-gray-500 mt-1">Comma-separated ISO country codes. Uses the edge location; unknown locations do not match an allow-list.</p>
                                    </div>
                                    <div>
                                        <label className={labelClass}>Age range</label>
                                        <div className="flex gap-2">
                                            <input
                                                type="number"
                                                min="0"
                                                max="120"
                                                value={formData.displayConditions.minimumAge}
                                                onChange={e => setFormData(prev => ({
                                                    ...prev,
                                                    displayConditions: { ...prev.displayConditions, minimumAge: e.target.value }
                                                }))}
                                                className={inputClass}
                                                placeholder="Min age"
                                                aria-label="Minimum age"
                                            />
                                            <input
                                                type="number"
                                                min="0"
                                                max="120"
                                                value={formData.displayConditions.maximumAge}
                                                onChange={e => setFormData(prev => ({
                                                    ...prev,
                                                    displayConditions: { ...prev.displayConditions, maximumAge: e.target.value }
                                                }))}
                                                className={inputClass}
                                                placeholder="Max age"
                                                aria-label="Maximum age"
                                            />
                                        </div>
                                        <p className="text-xs text-gray-500 mt-1">Requires your age-verification provider to set the first-party <code>pt-verified-age</code> cookie. Missing age hides this ad; this is not legal age verification.</p>
                                    </div>
                                </div>

                                <div>
                                    <label className={labelClass}>Schedule (UTC)</label>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <input
                                            type="date"
                                            value={formData.displayConditions.startDate}
                                            onChange={e => setFormData(prev => ({
                                                ...prev,
                                                displayConditions: { ...prev.displayConditions, startDate: e.target.value }
                                            }))}
                                            className={inputClass}
                                            aria-label="Ad start date in UTC"
                                        />
                                        <input
                                            type="date"
                                            value={formData.displayConditions.endDate}
                                            onChange={e => setFormData(prev => ({
                                                ...prev,
                                                displayConditions: { ...prev.displayConditions, endDate: e.target.value }
                                            }))}
                                            className={inputClass}
                                            aria-label="Ad end date in UTC"
                                        />
                                    </div>
                                    <p className="text-xs text-gray-500 mt-1">Start and end dates are inclusive. Leave blank for no schedule limit.</p>
                                </div>

                                {(formData.position === 'article_paragraph' || formData.position === 'article_image') && (
                                    <div>
                                        <label className={labelClass}>Insertion Parameter (Paragraph/Image Number)</label>
                                        <input 
                                            type="number" 
                                            value={formData.displayConditions.insertionParameter}
                                            onChange={e => setFormData({
                                                ...formData, 
                                                displayConditions: {
                                                    ...formData.displayConditions,
                                                    insertionParameter: e.target.value
                                                }
                                            })}
                                            className={inputClass}
                                            min="1"
                                        />
                                        <p className="text-xs text-gray-500 mt-1">
                                            Example: 1 = After 1st paragraph/image.
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className={`p-4 rounded-xl border ${isDark ? 'border-gray-700 bg-gray-700/30' : 'border-gray-100 bg-gray-50'}`}>
                            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                                <div>
                                    <h3 className="font-semibold text-sm uppercase tracking-wider text-gray-500">Preview</h3>
                                    <p className="text-xs text-gray-500 mt-1">See where this ad will appear and how it looks, before you save it or turn it on.</p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setPreviewCode(formData.code || ' ')}
                                    className={`${btnClass} text-sm bg-gray-900 text-white hover:bg-gray-700`}
                                >
                                    {previewCode ? 'Refresh preview' : 'Preview ad'}
                                </button>
                            </div>
                            <AdPlacementPreview
                                position={formData.position}
                                code={previewCode}
                                insertion={formData.displayConditions.insertionParameter}
                                isDark={isDark}
                            />
                        </div>

                        <div className="flex justify-end gap-3 pt-4 border-t border-gray-200 dark:border-gray-700">
                            <button 
                                type="button" 
                                onClick={() => setIsModalOpen(false)}
                                className={`px-5 py-2.5 rounded-lg font-medium ${isDark ? 'bg-gray-700 hover:bg-gray-600' : 'bg-gray-100 hover:bg-gray-200'} transition-colors`}
                            >
                                Cancel
                            </button>
                            <button 
                                type="submit" 
                                className="px-5 py-2.5 rounded-lg font-medium bg-blue-600 text-white hover:bg-blue-700 shadow-lg shadow-blue-600/20 transition-all flex items-center gap-2"
                            >
                                <Save size={18} />
                                Save Ad Block
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        )}
      </div>
    </div>
  );
}
